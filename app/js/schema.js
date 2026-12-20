/* Definizione dei dati: campi, etichette e voci delle sezioni del CRM.
   Le categorie dei soci sono modificabili dalle Impostazioni. */
(function () {
  "use strict";

  const opts = (arr) => arr.map((v) => ({ v: v, l: v }));

  const OPTIONS = {
    kind: opts(["Persona", "Organizzazione"]),
    certainty: opts(["Documentato", "Ricostruito", "Da verificare"]),
    memberStatus: opts(["Attivo", "Non rinnovato", "Cessato", "Da verificare"]),
    memberType: opts(["Socio ordinario", "Socio sostenitore", "Socio straordinario", "Socio onorario", "Organizzazione socia", "Altro"]),
    quoteType: opts(["Ordinaria", "Straordinaria", "Pluriennale"]),
    paymentStatus: opts(["Da verificare", "In attesa", "Parzialmente pagata", "Pagata", "Non dovuta"]),
    activityType: opts(["Incontro", "Riunione", "Telefonata", "Email", "Partecipazione a evento", "Decisione", "Attività svolta", "Follow-up"]),
    memberContributionType: opts(["Segnalazione di opportunità", "Presentazione di un contatto", "Proposta progettuale", "Messa in relazione tra soggetti", "Coinvolgimento di altri soci", "Altro"]),
    projectKind: opts(["Progetto", "Collaborazione"]),
    opportunityStatus: opts(["Nuova", "In valutazione", "In corso", "Trasformata in progetto", "Conclusa", "Archiviata"]),
    priority: opts(["Alta", "Media", "Bassa"]),
    callStatus: opts(["Da valutare", "Di interesse", "Candidatura in preparazione", "Presentata", "Finanziata", "Non finanziata", "Scaduta"]),
    projectStatus: opts(["In idea", "In avvio", "In corso", "Concluso", "Sospeso"]),
    eventType: opts(["Jazz'Inn", "Convegno", "Seminario", "Incontro", "Assemblea", "Altro"]),
    resultAttribution: opts(["Generato direttamente", "Facilitato dalla Fondazione", "Segnalato dai partecipanti"]),
    resultCategory: opts(["Economico", "Sociale", "Territoriale", "Istituzionale", "Relazionale", "Culturale"]),
    docType: opts(["Ricevuta", "Verbale", "Convenzione", "Presentazione", "Candidatura", "Rendicontazione", "Documentazione evento", "Report", "Altro"]),
    access: opts(["Tutti", "Segreteria", "Direzione"]),
    userRole: opts(["Direttore", "Segreteria", "Collaboratore"]),
    entityTypes: [
      { v: "contacts", l: "Anagrafica (persone e organizzazioni)" },
      { v: "members", l: "Soci" },
      { v: "payments", l: "Quote e pagamenti" },
      { v: "activities", l: "Interazioni e attività" },
      { v: "opportunities", l: "Sviluppi" },
      { v: "calls", l: "Bandi e finanziamenti" },
      { v: "projects", l: "Progetti e collaborazioni" },
      { v: "events", l: "Eventi e Jazz'Inn" },
      { v: "results", l: "Risultati e impatto" },
      { v: "documents", l: "Documenti" },
      { v: "affiliations", l: "Ruoli nel tempo" }
    ]
  };

  const f = (key, label, type, extra) => Object.assign({ key: key, label: label, type: type || "text" }, extra || {});

  const SCHEMA = {
    contacts: {
      title: "Contatto", plural: "Anagrafica", icon: "◎", group: "anagrafica",
      intro: "Persone e organizzazioni in un unico archivio. Una persona può avere più ruoli nel tempo: usa “Ruoli nel tempo” senza crearla due volte.",
      fields: [
        f("kind", "Tipo di contatto", "select", { options: "kind", required: true }),
        f("name", "Nome e cognome / Denominazione", "text", { required: true, full: true }),
        f("email", "Email", "email"),
        f("phone", "Telefono", "text"),
        f("address", "Indirizzo", "text"),
        f("website", "Sito web e altri riferimenti", "text"),
        f("role", "Ruolo professionale", "text"),
        f("tagsText", "Categorie e tag (separati da virgola)", "text"),
        f("description", "Informazioni descrittive", "textarea", { full: true }),
        f("notes", "Note e informazioni aggiuntive", "textarea", { full: true }),
        f("certainty", "Attendibilità dei dati", "select", { options: "certainty" })
      ],
      columns: ["name", "kind", "role", "email", "phone", "tagsText"]
    },
    affiliations: {
      title: "Ruolo nel tempo", plural: "Ruoli nel tempo", icon: "⇄", group: "anagrafica",
      intro: "Collega una persona a un'organizzazione e conserva i cambiamenti di ruolo, con date e grado di certezza.",
      fields: [
        f("personId", "Persona", "ref", { ref: "contacts", refFilter: "Persona", required: true }),
        f("orgId", "Organizzazione", "ref", { ref: "contacts", refFilter: "Organizzazione", required: true }),
        f("role", "Ruolo / incarico", "text"),
        f("startDate", "Dal", "date"),
        f("endDate", "Al", "date"),
        f("certainty", "Attendibilità", "select", { options: "certainty" }),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["personId", "orgId", "role", "startDate", "endDate", "certainty"]
    },
    members: {
      title: "Socio", plural: "Soci", icon: "♙", group: "soci",
      intro: "La posizione associativa (regolarità amministrativa) è distinta dalla partecipazione attiva: usa le attività e i risultati per documentare il contributo nel tempo.",
      fields: [
        f("contactId", "Contatto (persona o organizzazione)", "ref", { ref: "contacts", required: true }),
        f("memberType", "Tipologia di socio", "select", { options: "memberType", required: true }),
        f("joinDate", "Data di adesione", "date"),
        f("status", "Stato associativo", "select", { options: "memberStatus" }),
        f("internalRole", "Deleghe e incarichi", "text"),
        f("participation", "Partecipazione alla vita della Fondazione", "textarea", { full: true }),
        f("certainty", "Dati documentati o da verificare", "select", { options: "certainty" }),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["contactId", "memberType", "joinDate", "status", "internalRole"]
    },
    payments: {
      title: "Quota / pagamento", plural: "Quote e pagamenti", icon: "€", group: "soci",
      intro: "Registra quote ordinarie e straordinarie, scadenze e più versamenti parziali per la stessa quota (una riga per versamento).",
      fields: [
        f("memberId", "Socio", "ref", { ref: "members", required: true, sensitive: true }),
        f("year", "Anno di competenza", "number", { sensitive: true }),
        f("type", "Tipo di quota", "select", { options: "quoteType", sensitive: true }),
        f("paymentStatus", "Stato del pagamento", "select", { options: "paymentStatus", sensitive: true, required: true }),
        f("amountDue", "Importo dovuto (€)", "currency", { sensitive: true }),
        f("amountPaid", "Importo versato in questa riga (€)", "currency", { sensitive: true }),
        f("dueDate", "Scadenza", "date", { sensitive: true }),
        f("paidDate", "Data del versamento", "date", { sensitive: true }),
        f("receipt", "Ricevuta / riferimento", "text", { sensitive: true }),
        f("certainty", "Attendibilità", "select", { options: "certainty", sensitive: true }),
        f("notes", "Note", "textarea", { full: true, sensitive: true })
      ],
      columns: ["memberId", "year", "type", "paymentStatus", "amountDue", "amountPaid", "dueDate", "receipt"]
    },
    activities: {
      title: "Interazione / attività", plural: "Interazioni e attività", icon: "✎", group: "relazioni",
      intro: "Registra incontri, riunioni, telefonate, comunicazioni, partecipazioni e follow-up: ciò che accade nelle relazioni della Fondazione.",
      fields: [
        f("date", "Data", "date", { required: true }),
        f("type", "Tipo", "select", { options: "activityType" }),
        f("title", "Titolo", "text", { required: true, full: true }),
        f("description", "Descrizione", "textarea", { full: true }),
        f("people", "Persone coinvolte", "multi-ref", { ref: "contacts", refFilter: "Persona", full: true }),
        f("orgs", "Organizzazioni coinvolte", "multi-ref", { ref: "contacts", refFilter: "Organizzazione", full: true }),
        f("members", "Soci coinvolti (generico)", "multi-ref", { ref: "members", full: true }),
        f("participatingMembers", "Soci partecipanti", "multi-ref", { ref: "members", full: true }),
        f("contributingMembers", "Soci che hanno dato un contributo", "multi-ref", { ref: "members", full: true }),
        f("proposedByMemberId", "Socio proponente / segnalante", "ref", { ref: "members" }),
        f("contributionType", "Tipo di contributo", "select", { options: "memberContributionType" }),
        f("opportunityId", "Sviluppo o collaborazione collegato/a", "ref", { ref: "opportunities" }),
        f("callId", "Bando collegato", "ref", { ref: "calls" }),
        f("projectId", "Progetto collegato", "ref", { ref: "projects" }),
        f("eventId", "Evento collegato", "ref", { ref: "events" }),
        f("nextStep", "Prossimo passo", "text"),
        f("dueDate", "Scadenza del follow-up", "date"),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["date", "type", "title", "nextStep", "dueDate"]
    },
    opportunities: {
      title: "Sviluppo", plural: "Sviluppi", icon: "✦", group: "sviluppo",
      intro: "Proposte, idee progettuali, nuove iniziative e collaborazioni ancora da concretizzare.",
      fields: [
        f("title", "Titolo", "text", { required: true, full: true }),
        f("description", "Descrizione", "textarea", { full: true }),
        f("proposalDate", "Data della proposta", "date"),
        f("proponent", "Proponente", "text"),
        f("origin", "Origine (da dove è nata)", "text"),
        f("eventId", "Evento di origine", "ref", { ref: "events" }),
        f("people", "Persone coinvolte", "multi-ref", { ref: "contacts", refFilter: "Persona", full: true }),
        f("orgs", "Organizzazioni coinvolte", "multi-ref", { ref: "contacts", refFilter: "Organizzazione", full: true }),
        f("referent", "Referente interno", "text"),
        f("status", "Stato di avanzamento", "select", { options: "opportunityStatus" }),
        f("priority", "Priorità", "select", { options: "priority" }),
        f("dueDate", "Scadenza", "date"),
        f("nextStep", "Prossimo passo", "text"),
        f("nextStepDate", "Data del prossimo passo", "date"),
        f("outcome", "Esito finale", "textarea", { full: true }),
        f("projectId", "Progetto derivato", "ref", { ref: "projects" }),
        f("callId", "Bando collegato", "ref", { ref: "calls" }),
        f("certainty", "Attendibilità", "select", { options: "certainty" })
      ],
      columns: ["title", "proposalDate", "proponent", "origin", "status", "priority"]
    },
    calls: {
      title: "Bando / finanziamento", plural: "Bandi e finanziamenti", icon: "§", group: "sviluppo",
      intro: "Possibilità di collaborazione, proposte e sviluppi da seguire fino alla loro concretizzazione. Restano distinti da bandi e progetti, ma possono essere collegati.",
      fields: [
        f("title", "Titolo del bando", "text", { required: true, full: true }),
        f("promoter", "Ente promotore", "text"),
        f("description", "Descrizione", "textarea", { full: true }),
        f("beneficiaries", "Destinatari e beneficiari", "text", { full: true }),
        f("requirements", "Requisiti di partecipazione", "textarea", { full: true }),
        f("dueDate", "Scadenza", "date"),
        f("amount", "Finanziamento disponibile (€)", "currency"),
        f("link", "Link", "text"),
        f("status", "Stato", "select", { options: "callStatus" }),
        f("referent", "Referente interno", "text"),
        f("partners", "Partner coinvolti", "multi-ref", { ref: "contacts", refFilter: "Organizzazione", full: true }),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["title", "promoter", "dueDate", "amount", "status", "referent"]
    },
    projects: {
      title: "Progetto / collaborazione", plural: "Progetti e collaborazioni", icon: "◈", group: "sviluppo",
      intro: "Obiettivi, soggetti, responsabilità, avanzamento e risultati delle iniziative in corso o concluse.",
      fields: [
        f("kind", "Tipo di scheda", "select", { options: "projectKind" }),
        f("title", "Titolo", "text", { required: true, full: true }),
        f("description", "Descrizione", "textarea", { full: true }),
        f("proposalDate", "Data della proposta", "date"),
        f("proponent", "Proponente", "text"),
        f("objectives", "Obiettivi", "textarea", { full: true }),
        f("subjects", "Soggetti coinvolti", "multi-ref", { ref: "contacts", full: true }),
        f("participatingMembers", "Soci partecipanti al progetto", "multi-ref", { ref: "members", full: true }),
        f("contributingMembers", "Soci che contribuiscono al progetto", "multi-ref", { ref: "members", full: true }),
        f("activitiesText", "Attività previste e realizzate", "textarea", { full: true }),
        f("responsibilities", "Responsabilità", "textarea", { full: true }),
        f("progress", "Avanzamento (%)", "percent"),
        f("status", "Stato", "select", { options: "projectStatus" }),
        f("startDate", "Inizio", "date"),
        f("endDate", "Fine", "date"),
        f("resultsSummary", "Risultati ottenuti", "textarea", { full: true }),
        f("opportunityId", "Sviluppo o collaborazione di origine", "ref", { ref: "opportunities" }),
        f("callId", "Bando collegato", "ref", { ref: "calls" }),
        f("eventId", "Evento collegato", "ref", { ref: "events" }),
        f("referent", "Referente interno", "text"),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["kind", "title", "status", "progress", "startDate", "endDate", "referent"]
    },
    events: {
      title: "Evento", plural: "Eventi e Jazz'Inn", icon: "♪", group: "eventi",
      intro: "Non solo l'elenco dei partecipanti: qui si segue ciò che nasce dopo l'evento, con relazioni, proposte e sviluppi successivi.",
      fields: [
        f("title", "Nome dell'evento", "text", { required: true, full: true }),
        f("type", "Tipo", "select", { options: "eventType" }),
        f("edition", "Edizione", "text"),
        f("dateStart", "Data inizio", "date"),
        f("dateEnd", "Data fine", "date"),
        f("place", "Luogo", "text"),
        f("description", "Descrizione", "textarea", { full: true }),
        f("participants", "Partecipanti", "multi-ref", { ref: "contacts", refFilter: "Persona", full: true }),
        f("orgs", "Organizzazioni presenti", "multi-ref", { ref: "contacts", refFilter: "Organizzazione", full: true }),
        f("members", "Soci coinvolti (generico)", "multi-ref", { ref: "members", full: true }),
        f("participatingMembers", "Soci partecipanti", "multi-ref", { ref: "members", full: true }),
        f("contributingMembers", "Soci che hanno contribuito all'organizzazione o allo svolgimento", "multi-ref", { ref: "members", full: true }),
        f("partners", "Partner", "multi-ref", { ref: "contacts", refFilter: "Organizzazione", full: true }),
        f("caseGivers", "Case giver", "multi-ref", { ref: "contacts", refFilter: "Persona", full: true }),
        f("facilitators", "Facilitatori", "multi-ref", { ref: "contacts", refFilter: "Persona", full: true }),
        f("tablesText", "Tavoli di lavoro e attività", "textarea", { full: true }),
        f("relationshipsText", "Incontri e relazioni sviluppate", "textarea", { full: true }),
        f("proposalsText", "Proposte e collaborazioni nate", "textarea", { full: true }),
        f("outcomesText", "Risultati e sviluppi successivi", "textarea", { full: true }),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["title", "type", "edition", "dateStart", "place"]
    },
    results: {
      title: "Risultato / impatto", plural: "Risultati e impatto", icon: "◉", group: "impatto",
      intro: "Distingui ciò che la Fondazione ha generato direttamente, ciò che ha facilitato e ciò che è stato segnalato dai partecipanti.",
      fields: [
        f("title", "Titolo del risultato", "text", { required: true, full: true }),
        f("description", "Descrizione", "textarea", { full: true }),
        f("attribution", "Tipo di contributo", "select", { options: "resultAttribution" }),
        f("category", "Ambito", "select", { options: "resultCategory" }),
        f("periodStart", "Periodo da", "date"),
        f("periodEnd", "Periodo a", "date"),
        f("beneficiariesText", "Beneficiari coinvolti", "text", { full: true }),
        f("collaborationsText", "Collaborazioni attivate", "textarea", { full: true }),
        f("newRelationshipsText", "Nuove relazioni sviluppate", "textarea", { full: true }),
        f("opportunitiesText", "Sviluppi generati", "textarea", { full: true }),
        f("projectsText", "Progetti avviati", "textarea", { full: true }),
        f("economicImpact", "Ricaduta economica (€)", "currency", { sensitive: true }),
        f("evidence", "Evidenze documentali", "multi-ref", { ref: "documents", full: true }),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["title", "attribution", "category", "periodStart", "periodEnd", "economicImpact"]
    },
    documents: {
      title: "Documento", plural: "Archivio documentale", icon: "▤", group: "archivio",
      intro: "Ricevute, verbali, accordi, candidature e report. Ogni documento può essere collegato a una scheda e avere accessi diversi.",
      fields: [
        f("name", "Nome del documento", "text", { required: true, full: true }),
        f("type", "Tipo", "select", { options: "docType" }),
        f("linkedType", "Collegato a (sezione)", "select", { options: "entityTypes" }),
        f("linkedId", "Collegato a (scheda)", "ref-dynamic", { full: true }),
        f("access", "Accesso", "select", { options: "access" }),
        f("uploadDate", "Data", "date"),
        f("fileName", "File allegato", "file"),
        f("notes", "Note", "textarea", { full: true })
      ],
      columns: ["name", "type", "linkedType", "linkedId", "access", "uploadDate"]
    },
    links: {
      title: "Collegamento", plural: "Collegamenti", icon: "⤳", group: "archivio",
      intro: "Collega due schede già presenti nel CRM, per documentare una relazione o uno sviluppo tra persone, attività, eventi, progetti e risultati.",
      fields: [
        f("fromType", "Scheda di partenza (sezione)", "select", { options: "entityTypes", required: true }),
        f("fromId", "Scheda di partenza", "ref-dynamic", { required: true }),
        f("toType", "Collega a (sezione)", "select", { options: "entityTypes", required: true }),
        f("toId", "Collega a (scheda)", "ref-dynamic", { required: true }),
        f("note", "Perché queste due schede sono collegate?", "text", { full: true })
      ],
      columns: ["fromType", "fromId", "toType", "toId", "note"]
    },
    users: {
      title: "Utente", plural: "Utenti e accessi", icon: "⚙", group: "gestione",
      intro: "Ogni persona ha un account proprio. La Direzione vede tutto; la Segreteria gestisce quote e dati; i collaboratori leggono le sezioni utili.",
      fields: [
        f("name", "Nome e cognome", "text", { required: true }),
        f("email", "Email", "email"),
        f("role", "Ruolo", "select", { options: "userRole", required: true }),
        f("active", "Account attivo", "checkbox"),
        f("password", "Nuova password (lascia vuoto per non cambiarla)", "password", { full: true }),
        f("passwordHash", "", "hidden")
      ],
      columns: ["name", "email", "role", "active"]
    }
  };

  window.OPTIONS = OPTIONS;
  window.SCHEMA = SCHEMA;

  window.navGroups = [
    { label: "Panoramica", items: [{ type: "dashboard", label: "Cruscotto", icon: "▦", href: "#/" }] },
    { label: "Persone e organizzazioni", items: [
      { type: "contacts", label: "Anagrafica", icon: "◎", href: "#/list/contacts" },
      { type: "affiliations", label: "Ruoli nel tempo", icon: "⇄", href: "#/list/affiliations" }
    ] },
    { label: "Vita associativa", items: [
      { type: "members", label: "Soci", icon: "♙", href: "#/list/members" },
      { type: "payments", label: "Quote e pagamenti", icon: "€", href: "#/list/payments" }
    ] },
    { label: "Relazioni", items: [
      { type: "activities", label: "Interazioni e attività", icon: "✎", href: "#/list/activities" }
    ] },
    { label: "Sviluppo", items: [
      { type: "opportunities", label: "Sviluppi", icon: "✦", href: "#/list/opportunities" },
      { type: "calls", label: "Bandi e finanziamenti", icon: "§", href: "#/list/calls" },
      { type: "projects", label: "Progetti e collaborazioni", icon: "◈", href: "#/list/projects" }
    ] },
    { label: "Eventi e impatto", items: [
      { type: "events", label: "Eventi e Jazz'Inn", icon: "♪", href: "#/list/events" },
      { type: "results", label: "Risultati e impatto", icon: "◉", href: "#/list/results" }
    ] },
    { label: "Archivio e gestione", items: [
      { type: "documents", label: "Documenti", icon: "▤", href: "#/list/documents" },
      { type: "links", label: "Collegamenti", icon: "⤳", href: "#/list/links" },
      { type: "reports", label: "Report", icon: "▧", href: "#/reports" },
      { type: "users", label: "Utenti", icon: "⚙", href: "#/users", admin: true },
      { type: "audit", label: "Registro attività", icon: "◷", href: "#/audit", admin: true },
      { type: "settings", label: "Impostazioni", icon: "⋯", href: "#/settings", admin: true }
    ] }
  ];
})();
