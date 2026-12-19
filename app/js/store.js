/* Memoria dell'app: salvataggio nel browser, creazione/modifica/cancellazione,
   permessi, registro delle operazioni e funzioni di calcolo. */
(function () {
  "use strict";

  const KEY = "ampioraggio_crm_v1";
  const TYPES = ["contacts", "affiliations", "members", "payments", "activities", "opportunities", "calls", "projects", "events", "results", "documents", "links", "users"];

  function uid() {
    return "id" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function hashPassword(s) {
    let h = 2166136261 >>> 0;
    const str = "crm-ampioraggio::" + String(s);
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return "h" + h.toString(16);
  }
  function now() { return new Date().toISOString(); }

  function seed() {
    const e = {}; TYPES.forEach((t) => { e[t] = []; });
    const put = (t, arr) => arr.forEach((o) => e[t].push(Object.assign({ id: o.id || uid(), createdAt: now(), createdBy: "Dati di esempio" }, o)));
    const who = (n) => ({ name: n, createdBy: "Dati di esempio" });

    e.users.push(Object.assign({ id: "u1", name: "Direzione (esempio)", email: "direzione@esempio.it", role: "Direttore", active: true, passwordHash: hashPassword("admin") }, who("Direzione")));
    put("contacts", [
      { id: "c1", kind: "Organizzazione", name: "Cooperativa Terra (esempio)", email: "info@coopterra.esempio.it", phone: "051 000 0001", address: "Bologna", website: "www.esempio.it", role: "Partner di progetto", tagsText: "partner, territorio", description: "Organizzazione che collabora ai laboratori.", certainty: "Documentato" },
      { id: "c2", kind: "Organizzazione", name: "Università degli Studi (esempio)", email: "sede@universita.esempio.it", phone: "051 000 0002", address: "Bologna", role: "Istituzione", tagsText: "istituzionale, ricerca", certainty: "Documentato" },
      { id: "c3", kind: "Persona", name: "Giulia Rossi (esempio)", email: "giulia.rossi@esempio.it", phone: "333 000 0001", address: "Bologna", role: "Responsabile progetti", tagsText: "socio, consiglio", description: "Referente per i progetti giovanili.", certainty: "Documentato" },
      { id: "c4", kind: "Persona", name: "Marco Bianchi (esempio)", email: "marco.bianchi@esempio.it", phone: "333 000 0002", address: "Modena", role: "Imprenditore", tagsText: "socio da verificare", certainty: "Da verificare" },
      { id: "c5", kind: "Persona", name: "Sara Conti (esempio)", email: "sara.conti@esempio.it", phone: "333 000 0003", address: "Bologna", role: "Facilitatrice", tagsText: "case giver", certainty: "Ricostruito" },
      { id: "c6", kind: "Organizzazione", name: "Camera di Commercio (esempio)", role: "Ente pubblico", tagsText: "istituzionale", certainty: "Da verificare" }
    ]);
    put("affiliations", [
      { id: "af1", personId: "c3", orgId: "c1", role: "Responsabile progetti", startDate: "2023-04-01", endDate: "", certainty: "Documentato", notes: "Ruolo attuale." },
      { id: "af2", personId: "c3", orgId: "c2", role: "Docente e ricercatrice", startDate: "2021-09-01", endDate: "2023-06-30", certainty: "Ricostruito", notes: "Passaggio conservato nello storico, senza duplicare la persona." }
    ]);
    put("members", [
      { id: "m1", contactId: "c3", memberType: "Socio ordinario", joinDate: "2022-03-15", status: "Attivo", internalRole: "Consigliere", participation: "Presente ai tavoli di Jazz'Inn e al progetto giovani.", certainty: "Documentato", notes: "" },
      { id: "m2", contactId: "c1", memberType: "Organizzazione socia", joinDate: "2024-01-10", status: "Attivo", internalRole: "", participation: "Partner nei laboratori.", certainty: "Documentato", notes: "" },
      { id: "m3", contactId: "c4", memberType: "Socio ordinario", joinDate: "2020-05-20", status: "Non rinnovato", internalRole: "", participation: "Partecipazione da verificare.", certainty: "Da verificare", notes: "Posizione da ricontrollare." }
    ]);
    put("payments", [
      { id: "p1", memberId: "m1", year: 2026, type: "Ordinaria", amountDue: 100, amountPaid: 60, dueDate: "2026-06-30", paidDate: "2026-05-10", receipt: "R-101/2026", certainty: "Documentato", notes: "Versamento parziale: restano 40 €." },
      { id: "p2", memberId: "m1", year: 2025, type: "Ordinaria", amountDue: 100, amountPaid: 100, dueDate: "2025-06-30", paidDate: "2025-05-04", receipt: "R-077/2025", certainty: "Documentato", notes: "" },
      { id: "p3", memberId: "m2", year: 2026, type: "Straordinaria", amountDue: 500, amountPaid: 500, dueDate: "2026-09-30", paidDate: "2026-09-01", receipt: "R-140/2026", certainty: "Documentato", notes: "" },
      { id: "p4", memberId: "m3", year: 2026, type: "Ordinaria", amountDue: 100, amountPaid: 0, dueDate: "2026-06-30", paidDate: "", receipt: "", certainty: "Da verificare", notes: "Quota non risultata pagata." }
    ]);
    put("activities", [
      { id: "ac1", date: "2026-11-12", type: "Incontro", title: "Riunione di avvio del progetto giovani", description: "Definiti compiti e calendario.", people: ["c3", "c5"], orgs: ["c1"], members: ["m1", "m2"], projectId: "pr1", nextStep: "Inviare il piano operativo", dueDate: "2026-12-20", notes: "" },
      { id: "ac2", date: "2026-12-02", type: "Email", title: "Scambio con l'Università sulla collaborazione", description: "Proposta di un laboratorio congiunto.", people: ["c3"], orgs: ["c2"], opportunityId: "o1", nextStep: "Preparare una bozza di convenzione", dueDate: "2026-12-28", notes: "" },
      { id: "ac3", date: "2026-12-10", type: "Telefonata", title: "Richiamo per il rinnovo associativo", description: "Contattato per verificare la posizione di socio.", people: ["c4"], members: ["m3"], nextStep: "Chiedere conferma dell'adesione", dueDate: "2026-12-22", notes: "" },
      { id: "ac4", date: "2026-10-05", type: "Partecipazione a evento", title: "Tavolo imprese a Jazz'Inn 2026", description: "Emersa una possibile collaborazione.", people: ["c3", "c5"], orgs: ["c1", "c6"], eventId: "e1", opportunityId: "o2", nextStep: "", dueDate: "", notes: "" }
    ]);
    put("opportunities", [
      { id: "o1", title: "Laboratorio congiunto con l'Università", description: "Possibile collaborazione su ricerca e formazione giovanile.", origin: "Contatto istituzionale", eventId: "", people: ["c3"], orgs: ["c2"], referent: "Direzione", status: "In corso", priority: "Alta", dueDate: "2026-12-28", nextStep: "Bozza di convenzione", nextStepDate: "2026-12-28", outcome: "", projectId: "pr1", callId: "", certainty: "Documentato" },
      { id: "o2", title: "Collaborazione nata al tavolo imprese", description: "Proposta raccolta durante Jazz'Inn 2026.", origin: "Jazz'Inn 2026 – tavolo imprese", eventId: "e1", people: ["c3", "c5"], orgs: ["c1", "c6"], referent: "Direzione", status: "Nuova", priority: "Media", dueDate: "2027-01-15", nextStep: "Verificare l'interesse dei partner", nextStepDate: "2027-01-10", outcome: "", projectId: "pr2", callId: "", certainty: "Ricostruito" }
    ]);
    put("calls", [
      { id: "b1", title: "Bando Cultura e Comunità 2026", promoter: "Regione (esempio)", description: "Finanziamento per iniziative culturali e di comunità.", beneficiaries: "Enti del Terzo Settore", requirements: "Progetto di almeno 12 mesi, budget rendicontabile.", dueDate: "2026-12-30", amount: 50000, link: "www.esempio.it/bando", status: "Candidatura in preparazione", referent: "Direzione", partners: ["c1"], notes: "" },
      { id: "b2", title: "Bando Imprese Sociali 2027", promoter: "Fondazione (esempio)", description: "Bando per collaborazioni con imprese sociali.", beneficiaries: "Associazioni e cooperative", requirements: "", dueDate: "2027-01-31", amount: 30000, link: "", status: "Di interesse", referent: "Segreteria", partners: [], notes: "" }
    ]);
    put("projects", [
      { id: "pr1", title: "Giovani e Territorio", description: "Percorso di formazione e orientamento.", objectives: "Coinvolgere 40 giovani e 5 organizzazioni.", subjects: ["c1", "c2"], activitiesText: "Laboratori, Tutoraggio, Evento finale.", responsibilities: "Direzione: coordinamento; Cooperativa Terra: ospitalità.", progress: 60, status: "In corso", startDate: "2026-02-01", endDate: "2026-12-31", resultsSummary: "Attivati 3 laboratori.", opportunityId: "o1", callId: "b1", eventId: "", referent: "Direzione", notes: "" },
      { id: "pr2", title: "Laboratori Jazz'Inn", description: "Attività di facilitazione nate durante l'evento.", objectives: "Sostenere le relazioni nate durante Jazz'Inn.", subjects: ["c1"], activitiesText: "Tavoli di lavoro e incontri di follow-up.", responsibilities: "Facilitatori e case giver.", progress: 35, status: "In corso", startDate: "2026-10-06", endDate: "2027-03-31", resultsSummary: "", opportunityId: "o2", callId: "", eventId: "e1", referent: "Segreteria", notes: "" }
    ]);
    put("events", [
      { id: "e1", title: "Jazz'Inn 2026", type: "Jazz'Inn", edition: "III edizione", dateStart: "2026-10-03", dateEnd: "2026-10-05", place: "Bologna (esempio)", description: "Incontri e tavoli di lavoro tra persone, organizzazioni e soci.", participants: ["c3", "c4", "c5"], orgs: ["c1", "c2", "c6"], members: ["m1", "m2"], partners: ["c1"], caseGivers: ["c5"], facilitators: ["c3"], tablesText: "Tavolo giovani; Tavolo imprese; Tavolo cultura.", relationshipsText: "Nuovo contatto con la Camera di Commercio; consolidato il rapporto con Giulia Rossi.", proposalsText: "Collaborazione con l'Università; laboratori Jazz'Inn.", outcomesText: "Due opportunità registrate e un progetto avviato.", notes: "" },
      { id: "e2", title: "Assemblea annuale 2026", type: "Assemblea", edition: "", dateStart: "2026-06-18", dateEnd: "2026-06-18", place: "Bologna (esempio)", description: "Riunione dei soci e presentazione dei risultati.", participants: ["c3", "c4"], orgs: ["c1"], members: ["m1", "m2", "m3"], partners: [], caseGivers: [], facilitators: [], tablesText: "", relationshipsText: "", proposalsText: "", outcomesText: "Approvato il rendiconto.", notes: "" }
    ]);
    put("results", [
      { id: "r1", title: "Nuova collaborazione avviata dopo Jazz'Inn", description: "La relazione nata durante l'evento si è trasformata in un progetto.", attribution: "Facilitato dalla Fondazione", category: "Relazionale", periodStart: "2026-10-03", periodEnd: "2026-12-01", beneficiariesText: "Giovani e organizzazioni del territorio", collaborationsText: "Cooperativa Terra – Università", newRelationshipsText: "Camera di Commercio", opportunitiesText: "Collaborazione nata al tavolo imprese", projectsText: "Laboratori Jazz'Inn", economicImpact: 0, evidence: ["d2"], notes: "" },
      { id: "r2", title: "Ricaduta economica sul territorio", description: "Attività generate dal progetto Giovanni e Territorio.", attribution: "Generato direttamente", category: "Economico", periodStart: "2026-02-01", periodEnd: "2026-11-30", beneficiariesText: "40 giovani, 5 organizzazioni", collaborationsText: "Cooperativa Terra", newRelationshipsText: "", opportunitiesText: "", projectsText: "Giovani e Territorio", economicImpact: 12000, evidence: ["d2"], notes: "" }
    ]);
    put("documents", [
      { id: "d1", name: "Ricevuta quota 2025 – Giulia Rossi", type: "Ricevuta", linkedType: "members", linkedId: "m1", access: "Direzione", uploadDate: "2025-05-04", fileName: "", fileData: "", notes: "Documento di esempio, senza file allegato." },
      { id: "d2", name: "Verbale assemblea 2026", type: "Verbale", linkedType: "events", linkedId: "e2", access: "Tutti", uploadDate: "2026-06-18", fileName: "", fileData: "", notes: "" },
      { id: "d3", name: "Presentazione Jazz'Inn 2026", type: "Presentazione", linkedType: "events", linkedId: "e1", access: "Tutti", uploadDate: "2026-09-28", fileName: "", fileData: "", notes: "" }
    ]);
    put("links", [
      { id: "l1", fromType: "events", fromId: "e1", toType: "opportunities", toId: "o2", note: "Opportunità nata durante l'evento" },
      { id: "l2", fromType: "opportunities", fromId: "o2", toType: "projects", toId: "pr2", note: "Trasformata in progetto" },
      { id: "l3", fromType: "events", fromId: "e1", toType: "results", toId: "r1", note: "Risultato sviluppato dopo l'evento" },
      { id: "l4", fromType: "projects", fromId: "pr1", toType: "results", toId: "r2", note: "Impatto del progetto" }
    ]);
    return {
      version: 1, currentUserId: null,
      settings: { options: { memberType: ["Socio ordinario", "Socio sostenitore", "Socio straordinario", "Socio onorario", "Organizzazione socia", "Altro"] }, demo: true },
      users: e.users, entities: e,
      audit: [
        { id: uid(), ts: now(), user: "Dati di esempio", action: "creazione", type: "events", target: "Jazz'Inn 2026", summary: "Dati dimostrativi iniziali" },
        { id: uid(), ts: now(), user: "Dati di esempio", action: "creazione", type: "projects", target: "Laboratori Jazz'Inn", summary: "Dati dimostrativi iniziali" }
      ]
    };
  }

  let state = load();
  let lastSaveError = "";

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.version === 1 && s.entities) {
          TYPES.forEach((t) => { if (!s.entities[t]) s.entities[t] = []; });
          if (!s.users) s.users = [];
          if (!s.audit) s.audit = [];
          if (!s.settings) s.settings = { options: {} };
          if (!s.settings.options) s.settings.options = {};
          return s;
        }
      }
    } catch (err) { console.warn("Lettura dati non riuscita", err); }
    return seed();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); lastSaveError = ""; return true; }
    catch (err) { lastSaveError = "Spazio nel browser esaurito: esporta una copia dei dati dalle Impostazioni."; console.warn(err); return false; }
  }

  function list(type) { return state.entities[type] || []; }
  function find(type, id) { return list(type).find((x) => x.id === id) || null; }
  function labelFor(type, id) {
    if (!id) return "—";
    const e = find(type, id);
    if (!e) return String(id);
    // Una scheda socio non ha un nome proprio: mostra il nominativo
    // della persona/organizzazione collegata, non il suo ID tecnico.
    if (type === "members" && e.contactId) {
      const contact = find("contacts", e.contactId);
      if (contact) return contact.name || contact.organizationName || String(contact.id);
    }
    return e.name || e.title || String(e.id);
  }
  function currentUser() { return state.users.find((u) => u.id === state.currentUserId && u.active !== false) || null; }
  function role() { const u = currentUser(); return u ? u.role : null; }
  function canFinance() { return role() === "Direttore" || role() === "Segreteria"; }
  function canEdit() { return role() === "Direttore" || role() === "Segreteria"; }
  function canAdmin() { return role() === "Direttore"; }
  function canSee(type) {
    if (type === "users" || type === "audit" || type === "settings") return canAdmin();
    return !!currentUser();
  }
  function canViewField(field) {
    return !(field.sensitive && !canFinance()) && !(field.key === "passwordHash");
  }
  function visibleFields(type) {
    const s = window.SCHEMA[type];
    return s ? s.fields.filter(canViewField) : [];
  }

  function audit(action, type, target, summary) {
    state.audit.unshift({ id: uid(), ts: now(), user: currentUser() ? currentUser().name : "Sistema", action: action, type: type, target: target || "", summary: summary || "" });
    if (state.audit.length > 600) state.audit.length = 600;
  }
  function stamp(rec) {
    const u = currentUser();
    rec.createdAt = rec.createdAt || now();
    rec.createdBy = rec.createdBy || (u ? u.name : "Sistema");
    rec.updatedAt = now();
    rec.updatedBy = u ? u.name : "Sistema";
    return rec;
  }
  function create(type, data) {
    const rec = stamp(Object.assign({ id: uid() }, data));
    list(type).unshift(rec);
    audit("creazione", type, labelFor(type, rec.id), "");
    save();
    return rec;
  }
  function update(type, id, data) {
    const rec = find(type, id);
    if (!rec) return null;
    Object.assign(rec, data);
    stamp(rec);
    audit("modifica", type, labelFor(type, id), "");
    save();
    return rec;
  }
  function remove(type, id) {
    if (!find(type, id)) return false;
    const lbl = labelFor(type, id);
    state.entities[type] = list(type).filter((x) => x.id !== id);
    state.entities.links = list("links").filter((l) => !((l.fromType === type && l.fromId === id) || (l.toType === type && l.toId === id)));
    state.entities.documents.forEach((d) => { if (d.linkedType === type && d.linkedId === id) { d.linkedType = ""; d.linkedId = ""; } });
    audit("cancellazione", type, lbl, "");
    save();
    return true;
  }

  function login(userId, password) {
    const u = state.users.find((x) => x.id === userId);
    if (!u || u.active === false || u.passwordHash !== hashPassword(password || "")) return false;
    state.currentUserId = u.id; save(); return true;
  }
  function createFirstUser(name, email, password) {
    const u = { id: uid(), name: name, email: email, role: "Direttore", active: true, passwordHash: hashPassword(password), createdAt: now(), createdBy: "Prima configurazione" };
    state.users.push(u); state.currentUserId = u.id; state.settings.demo = false; save(); return u;
  }
  function logout() { state.currentUserId = null; save(); }
  function setCurrent(id) { state.currentUserId = id; save(); }

  function parseDate(s) {
    if (!s) return null;
    const p = String(s).split("-");
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function today() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysUntil(s) { const d = parseDate(s); if (!d) return null; return Math.round((d - today()) / 86400000); }
  function fmtDate(s) { const d = parseDate(s); if (!d) return "—"; return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); }
  function fmtMoney(n) { const v = Number(n) || 0; return v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }
  function fmtNum(n) { const v = Number(n) || 0; return v.toLocaleString("it-IT", { maximumFractionDigits: 2 }); }

  function quoteStatus(memberId) {
    const rows = list("payments").filter((p) => p.memberId === memberId);
    const due = rows.reduce((a, p) => a + (Number(p.amountDue) || 0), 0);
    const paid = rows.reduce((a, p) => a + (Number(p.amountPaid) || 0), 0);
    const open = rows.filter((p) => (Number(p.amountDue) || 0) - (Number(p.amountPaid) || 0) > 0.001);
    const overdue = open.filter((p) => { const d = daysUntil(p.dueDate); return d !== null && d < 0; });
    const soon = open.filter((p) => { const d = daysUntil(p.dueDate); return d !== null && d >= 0 && d <= 30; });
    return { rows: rows, due: due, paid: paid, balance: due - paid, open: open, overdue: overdue, soon: soon };
  }

  function refOptions(type, filter) {
    let rows = list(type);
    if (filter && type === "contacts") rows = rows.filter((c) => c.kind === filter);
    return rows.map((r) => ({ v: r.id, l: labelFor(type, r.id) }));
  }
  function getOptions(key) {
    const custom = state.settings.options[key];
    if (custom && custom.length) return custom.map((v) => ({ v: v, l: v }));
    const base = window.OPTIONS[key] || [];
    return base.map((o) => (typeof o === "string" ? { v: o, l: o } : o));
  }
  function setOptions(key, arr) { state.settings.options[key] = arr.filter(Boolean); save(); }

  function related(type, id) {
    const out = [];
    const seen = {};
    const push = (t, rid, via) => {
      if (!rid || t === type && rid === id) return;
      const k = t + ":" + rid;
      if (seen[k]) { if (via && !seen[k].via) seen[k].via = via; return; }
      const item = { type: t, id: rid, label: labelFor(t, rid), via: via || "collegato" };
      out.push(item); seen[k] = item;
    };
    Object.keys(window.SCHEMA).forEach((t) => {
      const s = window.SCHEMA[t];
      list(t).forEach((rec) => {
        s.fields.forEach((fld) => {
          if ((fld.type === "ref" || fld.type === "multi-ref") && fld.ref === type) {
            const v = rec[fld.key];
            if (Array.isArray(v) ? v.indexOf(id) >= 0 : v === id) push(t, rec.id, fld.label);
          }
        });
      });
    });
    list("documents").forEach((d) => { if (d.linkedType === type && d.linkedId === id) push("documents", d.id, "documento collegato"); });
    list("links").forEach((l) => {
      if (l.fromType === type && l.fromId === id) push(l.toType, l.toId, l.note || "collegamento");
      if (l.toType === type && l.toId === id) push(l.fromType, l.fromId, l.note || "collegamento");
    });
    return out;
  }
  function activitiesFor(type, id) {
    return list("activities")
      .filter((a) => related("activities", a.id).some((r) => r.type === type && r.id === id))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }
  // Engagement annuale: pesi trasparenti e separati per partecipazione e contributo.
  // Target iniziale: 50 punti per ciascuna componente = 100% della componente.
  function engagementRecords(memberId, year) {
    const member = find("members", memberId);
    if (!member) return { member: null, year: year, eligibleFrom: null, participation: [], contributions: [], unclassified: [], participationPoints: 0, contributionPoints: 0, participationScore: 0, contributionScore: 0, totalScore: 0 };
    const from = String(year) + "-01-01";
    const to = String(year) + "-12-31";
    const eligibleFrom = member.joinDate && member.joinDate > from ? member.joinDate : from;
    const within = (date) => !!date && String(date).slice(0, 10) >= eligibleFrom && String(date).slice(0, 10) <= to;
    const participation = [];
    const contributions = [];
    const unclassified = [];
    const addUnique = (arr, row) => { if (!arr.some((x) => x.type === row.type && x.id === row.id)) arr.push(row); };
    const activityContributionPoints = {
      "Segnalazione di opportunità": 10,
      "Presentazione di un contatto": 10,
      "Proposta progettuale": 15,
      "Messa in relazione tra soggetti": 15,
      "Coinvolgimento di altri soci": 10,
      "Altro": 5
    };
    list("activities").filter((a) => within(a.date)).forEach((a) => {
      if ((a.participatingMembers || []).includes(memberId)) addUnique(participation, { type: "activities", id: a.id, date: a.date, title: a.title, points: a.type === "Partecipazione a evento" ? 10 : 5, reason: a.type || "Attività" });
      const contributed = (a.contributingMembers || []).includes(memberId) || a.proposedByMemberId === memberId;
      if (contributed) addUnique(contributions, { type: "activities", id: a.id, date: a.date, title: a.title, points: activityContributionPoints[a.contributionType] || 5, reason: a.contributionType || "Contributo registrato" });
      if ((a.members || []).includes(memberId) && !(a.participatingMembers || []).includes(memberId) && !contributed) unclassified.push({ type: "activities", id: a.id, date: a.date, title: a.title });
    });
    list("events").filter((e) => within(e.dateStart)).forEach((e) => {
      if ((e.participatingMembers || []).includes(memberId)) addUnique(participation, { type: "events", id: e.id, date: e.dateStart, title: e.title, points: 10, reason: "Partecipazione a evento" });
      if ((e.contributingMembers || []).includes(memberId)) addUnique(contributions, { type: "events", id: e.id, date: e.dateStart, title: e.title, points: 15, reason: "Contributo all'organizzazione/svolgimento" });
      if ((e.members || []).includes(memberId) && !(e.participatingMembers || []).includes(memberId) && !(e.contributingMembers || []).includes(memberId)) unclassified.push({ type: "events", id: e.id, date: e.dateStart, title: e.title });
    });
    list("projects").filter((p) => within(p.startDate || p.proposalDate)).forEach((p) => {
      if ((p.participatingMembers || []).includes(memberId)) addUnique(participation, { type: "projects", id: p.id, date: p.startDate || p.proposalDate, title: p.title, points: 10, reason: "Partecipazione a progetto" });
      if ((p.contributingMembers || []).includes(memberId)) addUnique(contributions, { type: "projects", id: p.id, date: p.startDate || p.proposalDate, title: p.title, points: 20, reason: "Contributo a progetto/collaborazione" });
    });
    const participationPoints = participation.reduce((n, x) => n + x.points, 0);
    const contributionPoints = contributions.reduce((n, x) => n + x.points, 0);
    const participationScore = Math.min(100, Math.round(participationPoints / 50 * 100));
    const contributionScore = Math.min(100, Math.round(contributionPoints / 50 * 100));
    return { member: member, year: year, eligibleFrom: eligibleFrom, participation: participation, contributions: contributions, unclassified: unclassified, participationPoints: participationPoints, contributionPoints: contributionPoints, participationScore: participationScore, contributionScore: contributionScore, totalScore: Math.round((participationScore + contributionScore) / 2) };
  }

  function searchAll(term) {
    const q = String(term || "").trim().toLowerCase();
    if (!q) return [];
    const out = [];
    Object.keys(window.SCHEMA).forEach((t) => {
      if (!canSee(t)) return;
      const hits = list(t).filter((r) => {
        if (r.fileData) return false;
        return JSON.stringify(r).toLowerCase().indexOf(q) >= 0;
      });
      if (hits.length) out.push({ type: t, rows: hits });
    });
    return out;
  }

  function exportAll() { return JSON.stringify(state, null, 2); }
  function importData(text) {
    const s = JSON.parse(text);
    if (!s || s.version !== 1 || !s.entities) throw new Error("Formato del file non riconosciuto.");
    TYPES.forEach((t) => { if (!s.entities[t]) s.entities[t] = []; });
    s.users = s.users || []; s.audit = s.audit || [];
    s.settings = s.settings || { options: {} }; s.settings.options = s.settings.options || {};
    s.currentUserId = null; state = s; save(); return true;
  }
  function resetAll() { state = seed(); state.settings.demo = false; save(); }
  function clearDemoRecords() {
    TYPES.forEach((t) => { if (t !== "users") state.entities[t] = []; });
    state.audit = []; state.settings.demo = false; save();
  }
  function isDemo() { return !!state.settings.demo; }

  window.Store = {
    uid: uid, hashPassword: hashPassword, seed: seed, save: save, load: load,
    get state() { return state; }, get lastSaveError() { return lastSaveError; },
    list: list, find: find, labelFor: labelFor, create: create, update: update, remove: remove,
    currentUser: currentUser, role: role, canFinance: canFinance, canEdit: canEdit, canAdmin: canAdmin,
    canSee: canSee, canViewField: canViewField, visibleFields: visibleFields,
    login: login, createFirstUser: createFirstUser, logout: logout, setCurrent: setCurrent,
    parseDate: parseDate, today: today, daysUntil: daysUntil, fmtDate: fmtDate, fmtMoney: fmtMoney, fmtNum: fmtNum,
    quoteStatus: quoteStatus, refOptions: refOptions, getOptions: getOptions, setOptions: setOptions,
    related: related, activitiesFor: activitiesFor, engagementRecords: engagementRecords, searchAll: searchAll,
    exportAll: exportAll, importData: importData, resetAll: resetAll, clearDemoRecords: clearDemoRecords, isDemo: isDemo,
    TYPES: TYPES
  };
})();
