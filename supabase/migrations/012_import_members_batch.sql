-- Importazione atomica di soci e quote dal prospetto CSV.
-- I record preesistenti non vengono aggiornati: i duplicati sono restituiti come ignorati.
ALTER TABLE public.payments
  ALTER COLUMN amount_due DROP NOT NULL;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'Da verificare';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payments_payment_status_check'
      AND conrelid = 'public.payments'::regclass
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_payment_status_check
      CHECK (payment_status IN ('Da verificare', 'In attesa', 'Parzialmente pagata', 'Pagata', 'Non dovuta'));
  END IF;
END $$;

ALTER TYPE public.quote_type ADD VALUE IF NOT EXISTS 'Pluriennale';

CREATE OR REPLACE FUNCTION public.import_members_batch(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_row jsonb;
  v_name text;
  v_email text;
  v_kind text;
  v_member_type text;
  v_member_status text;
  v_certainty text;
  v_payment_type text;
  v_payment_status text;
  v_contact_id uuid;
  v_member_id uuid;
  v_existing_name text;
  v_existing_kind public.contact_kind;
  v_amount_due numeric;
  v_amount_paid numeric;
  v_year integer;
  v_source_row integer;
  v_member_notes text;
  v_payment_notes text;
  v_contacts_created integer := 0;
  v_members_created integer := 0;
  v_payments_created integer := 0;
  v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticazione richiesta per importare soci e quote.';
  END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Il contenuto da importare deve essere un array JSON.';
  END IF;
  IF jsonb_array_length(p_rows) = 0 OR jsonb_array_length(p_rows) > 200 THEN
    RAISE EXCEPTION 'Il lotto deve contenere da 1 a 200 righe.';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    v_name := nullif(btrim(v_row->>'name'), '');
    v_email := nullif(lower(btrim(v_row->>'email')), '');
    v_kind := coalesce(nullif(btrim(v_row->>'contact_kind'), ''), 'Persona');
    v_member_type := coalesce(nullif(btrim(v_row->>'member_type'), ''), 'Socio ordinario');
    v_member_status := coalesce(nullif(btrim(v_row->>'member_status'), ''), 'Attivo');
    v_certainty := coalesce(nullif(btrim(v_row->>'certainty'), ''), 'Da verificare');
    v_payment_type := coalesce(nullif(btrim(v_row->>'payment_type'), ''), 'Ordinaria');
    v_payment_status := coalesce(nullif(btrim(v_row->>'payment_status'), ''), 'Da verificare');
    v_source_row := nullif(v_row->>'source_row', '')::integer;
    v_member_notes := nullif(btrim(v_row->>'member_notes'), '');
    v_payment_notes := nullif(btrim(v_row->>'payment_notes'), '');
    v_amount_due := nullif(v_row->>'amount_due', '')::numeric;
    v_amount_paid := coalesce(nullif(v_row->>'amount_paid', '')::numeric, 0);
    v_year := nullif(v_row->>'year', '')::integer;

    IF v_name IS NULL THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', '', 'reason', 'Denominazione mancante'));
      CONTINUE;
    END IF;
    IF v_kind NOT IN ('Persona', 'Organizzazione') THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Tipo contatto non valido'));
      CONTINUE;
    END IF;
    IF v_member_type NOT IN ('Socio ordinario', 'Socio sostenitore', 'Socio straordinario', 'Socio onorario', 'Organizzazione socia', 'Altro')
      OR v_member_status NOT IN ('Attivo', 'Non rinnovato', 'Cessato', 'Da verificare')
      OR v_certainty NOT IN ('Documentato', 'Ricostruito', 'Da verificare')
      OR v_payment_type NOT IN ('Ordinaria', 'Straordinaria', 'Pluriennale')
      OR v_payment_status NOT IN ('Da verificare', 'In attesa', 'Parzialmente pagata', 'Pagata', 'Non dovuta') THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Uno o più valori di classificazione non sono validi'));
      CONTINUE;
    END IF;
    IF v_amount_due < 0 OR v_amount_paid < 0 OR (v_amount_due IS NOT NULL AND v_amount_paid > v_amount_due) THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Importi non coerenti'));
      CONTINUE;
    END IF;
    IF v_payment_status = 'Pagata' AND (v_amount_due IS NULL OR v_amount_paid <> v_amount_due) THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Per una quota pagata, importo dovuto e versato devono coincidere'));
      CONTINUE;
    END IF;

    v_contact_id := NULL;
    v_existing_name := NULL;
    v_existing_kind := NULL;

    SELECT c.id INTO v_contact_id
    FROM public.contacts AS c
    WHERE lower(btrim(c.name)) = lower(v_name)
      AND c.kind = v_kind::public.contact_kind
    ORDER BY c.created_at
    LIMIT 1;

    IF v_contact_id IS NULL AND v_email IS NOT NULL THEN
      SELECT c.id, c.name, c.kind
      INTO v_contact_id, v_existing_name, v_existing_kind
      FROM public.contacts AS c
      WHERE lower(c.email::text) = v_email
      ORDER BY c.created_at
      LIMIT 1;

      IF v_contact_id IS NOT NULL
        AND (lower(btrim(v_existing_name)) <> lower(v_name) OR v_existing_kind <> v_kind::public.contact_kind) THEN
        v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Email già associata a un contatto con denominazione o tipo diverso'));
        CONTINUE;
      END IF;
    END IF;

    IF v_contact_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.members AS m WHERE m.contact_id = v_contact_id
    ) THEN
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('source_row', v_source_row, 'name', v_name, 'reason', 'Socio già presente nel CRM'));
      CONTINUE;
    END IF;

    IF v_contact_id IS NULL THEN
      INSERT INTO public.contacts (kind, name, email, certainty, created_by)
      VALUES (v_kind::public.contact_kind, v_name, v_email, v_certainty::public.certainty_level, auth.uid())
      RETURNING id INTO v_contact_id;
      v_contacts_created := v_contacts_created + 1;
    END IF;

    INSERT INTO public.members (contact_id, member_type, join_date, status, certainty, notes, created_by)
    VALUES (
      v_contact_id,
      v_member_type::public.member_type,
      nullif(v_row->>'join_date', '')::date,
      v_member_status::public.member_status,
      v_certainty::public.certainty_level,
      v_member_notes,
      auth.uid()
    )
    RETURNING id INTO v_member_id;
    v_members_created := v_members_created + 1;

    INSERT INTO public.payments (
      member_id, year, type, payment_status, amount_due, amount_paid,
      due_date, paid_date, receipt, certainty, notes, created_by
    )
    VALUES (
      v_member_id,
      v_year,
      v_payment_type::public.quote_type,
      v_payment_status,
      v_amount_due,
      v_amount_paid,
      nullif(v_row->>'due_date', '')::date,
      nullif(v_row->>'paid_date', '')::date,
      nullif(btrim(v_row->>'receipt'), ''),
      CASE WHEN v_payment_status = 'Pagata' THEN 'Documentato'::public.certainty_level ELSE 'Da verificare'::public.certainty_level END,
      concat_ws(E'\n', v_payment_notes, CASE WHEN v_source_row IS NOT NULL THEN 'Riga origine prospetto: ' || v_source_row::text ELSE NULL END),
      auth.uid()
    );
    v_payments_created := v_payments_created + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'contacts_created', v_contacts_created,
    'members_created', v_members_created,
    'payments_created', v_payments_created,
    'skipped', v_skipped
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.import_members_batch(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_members_batch(jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.import_members_batch(jsonb) TO authenticated;
