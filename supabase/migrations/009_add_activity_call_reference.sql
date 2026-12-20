-- CRM FAR: completa il collegamento attività-bando previsto dalla scheda.
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS call_id uuid REFERENCES public.calls(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_activities_call_id ON public.activities(call_id);
NOTIFY pgrst, 'reload schema';
