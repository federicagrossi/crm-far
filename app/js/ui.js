/* Interfaccia dell'app: navigazione, tabelle, schede, modali, report e stampa. */
(function () {
  "use strict";

  const S = window.SCHEMA;
  let route = { view: "dashboard" };
  let globalTerm = "";
  let pendingConfirm = null;
  const quickCreateStack = [];
  const routeModalStack = [];
  const UI_KEY = "ampioraggio_crm_ui_v1";
  let sidebarCollapsed = false;
  let sidebarScrollTop = 0;
  try {
    const savedUI = JSON.parse(localStorage.getItem(UI_KEY) || "null");
    if (savedUI && typeof savedUI === "object") {
      sidebarCollapsed = savedUI.collapsed === true;
      sidebarScrollTop = Number(savedUI.scrollTop) || 0;
    }
  } catch (_) {}
  function saveSidebarState() {
    try { localStorage.setItem(UI_KEY, JSON.stringify({ collapsed: sidebarCollapsed, scrollTop: sidebarScrollTop })); } catch (_) {}
  }

  function esc(v) {
    if (v === null || v === undefined) return "";
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  const ORIGINAL_LABELS = {};
  (window.navGroups || []).forEach((group, gi) => { ORIGINAL_LABELS["nav.group." + gi] = group.label; (group.items || []).forEach(item => ORIGINAL_LABELS["nav.item." + item.type] = item.label); });
  Object.keys(S).forEach(type => { const entity = S[type]; ORIGINAL_LABELS["entity." + type + ".title"] = entity.title; ORIGINAL_LABELS["entity." + type + ".plural"] = entity.plural; (entity.fields || []).forEach(field => { if (field.label) ORIGINAL_LABELS["field." + type + "." + field.key] = field.label; }); });
  function applyCustomLabels() { const labels = Store.getSharedLabels ? Store.getSharedLabels() : {}; (window.navGroups || []).forEach((group, gi) => { group.label = labels["nav.group." + gi] || ORIGINAL_LABELS["nav.group." + gi]; (group.items || []).forEach(item => { item.label = labels["nav.item." + item.type] || ORIGINAL_LABELS["nav.item." + item.type]; }); }); Object.keys(S).forEach(type => { const entity = S[type]; entity.title = labels["entity." + type + ".title"] || ORIGINAL_LABELS["entity." + type + ".title"]; entity.plural = labels["entity." + type + ".plural"] || ORIGINAL_LABELS["entity." + type + ".plural"]; }); }
  function hashPart(href) { return esc(href); }
  function itemHref(type, id) { return "#/item/" + type + "/" + encodeURIComponent(id); }
  function listHref(type) { return "#/list/" + type; }

  function parseHash() {
    const h = (location.hash || "#/").replace(/^#\/?/, "");
    const p = h.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
    if (!p.length) return { view: "dashboard" };
    if (p[0] === "list" && p[1]) return { view: "list", type: p[1] };
    if (p[0] === "item" && p[1] && p[2]) return { view: "item", type: p[1], id: p[2] };
    if (p[0] === "reports") return { view: "reports", id: p[1] || null };
    if (p[0] === "users") return { view: "users" };
    if (p[0] === "audit") return { view: "audit" };
    if (p[0] === "settings") return { view: "settings" };
    if (p[0] === "search") return { view: "search" };
    return { view: "dashboard" };
  }
  function go(href) { location.hash = href; if (parseHash().view === route.view) render(); }

  function statusBadge(v) {
    if (!v) return '<span class="muted">—</span>';
    const s = String(v);
    let cls = "grey";
    if (/Attivo|Finanziata|In corso|Concluso|Conclusa|Presentata|Documentato|Sì|Pagata/.test(s)) cls = "ok";
    else if (/Non rinnovato|Cessato|Scaduta|Da verificare|Sospeso|Archiviata/.test(s)) cls = "bad";
    else if (/valutazione|preparazione|Ricostruito|Nuova|Di interesse|In avvio|In attesa|Parzialmente pagata/.test(s)) cls = "warn";
    return '<span class="badge ' + cls + '">' + esc(s) + "</span>";
  }
  function badgeCount(n, alert) { return n ? '<span class="badge ' + (alert ? "bad" : "") + '">' + n + "</span>" : ""; }

  function toast(msg, kind) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = "toast " + (kind || "");
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
  }

  /* ---------------- Login ---------------- */
  function renderPasswordRecovery() {
    const root = document.getElementById("root");
    root.innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
        '<div class="login-brand"><div class="login-mark">A</div><div><h1>Nuova password</h1>' +
        '<div class="muted small">CRM · Fondazione Ampioraggio</div></div></div>' +
        '<p class="sub">Scegli una nuova password personale (almeno 8 caratteri).</p>' +
        '<form id="recovery-form" class="form-grid">' +
          '<div class="field full"><label>Nuova password</label><input name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
          '<div class="field full"><label>Conferma password</label><input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></div>' +
          '<div class="field full"><button class="btn btn-primary" type="submit">Salva nuova password</button></div>' +
        '</form><div class="login-note">Dopo il salvataggio potrai accedere con la nuova password.</div>' +
      '</div></div>';
    document.getElementById("modal-root").innerHTML = "";
  }

  function renderLogin() {
    const root = document.getElementById("root");
    root.innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
        '<div class="login-brand"><div class="login-mark">A</div><div><h1>Fondazione Ampioraggio</h1>' +
        '<div class="muted small">CRM · memoria organizzativa e relazionale</div></div></div>' +
        '<p class="sub">Accedi con l’indirizzo email del tuo account e la password personale.</p>' +
        '<form id="login-form" class="form-grid">' +
          '<div class="field full"><label>Email</label><input name="email" type="email" autocomplete="username" required></div>' +
          '<div class="field full"><label>Password</label><input name="password" type="password" autocomplete="current-password" required></div>' +
          '<div class="field full"><button class="btn btn-primary" type="submit">Accedi</button></div>' +
        '</form>' +
        '<form id="reset-form" class="form-grid" style="margin-top:14px">' +
          '<div class="field full"><label>Email per recuperare la password</label><input name="email" type="email" autocomplete="email" required></div>' +
          '<div class="field full"><button class="btn btn-secondary" type="submit">Invia link per reimpostare la password</button></div>' +
        '</form>' +
        '<div class="login-note">Gli account sono creati dalla Fondazione. Il link di recupero viene inviato all’indirizzo associato all’account.</div>' +
      "</div></div>";
    document.getElementById("modal-root").innerHTML = "";
  }
  /* ---------------- Struttura ---------------- */
  function renderShell() {
    const u = Store.currentUser();
    const nav = window.navGroups.map((g) => {
      const items = g.items.filter((it) => (!it.admin || Store.canAdmin()) && !(it.type === "payments" && !Store.canFinance()));
      if (!items.length) return "";
      return '<div class="nav-group">' + esc(g.label) + "</div>" + items.map((it) => {
        const active = (it.type === route.view || (route.view === "list" && it.type === route.type) ||
          (route.view === "item" && it.type === route.type) || (route.view === "users" && it.type === "users") ||
          (route.view === "audit" && it.type === "audit") || (route.view === "settings" && it.type === "settings"));
        const count = S[it.type] && Store.canSee(it.type) ? Store.list(it.type).length : "";
        return '<button class="nav-item ' + (active ? "active" : "") + '" data-action="nav" data-href="' + hashPart(it.href) + '">' +
          '<span class="ico">' + it.icon + "</span><span>" + esc(it.label) + "</span>" +
          (count !== "" ? '<span class="count">' + count + "</span>" : "") + "</button>";
      }).join("");
    }).join("");

    const rootEl = document.getElementById("root");
    const oldSidebar = rootEl.querySelector(".sidebar");
    if (oldSidebar) sidebarScrollTop = oldSidebar.scrollTop;
    const menuLabel = sidebarCollapsed ? "Mostra il menu" : "Nascondi il menu";

    rootEl.innerHTML =
      '<div class="app-shell' + (sidebarCollapsed ? " sidebar-collapsed" : "") + '"><aside class="sidebar">' +
        '<div class="brand"><div class="brand-mark">A</div><div class="brand-name">Fondazione Ampioraggio<small>CRM · memoria e relazioni</small></div></div>' +
        "<nav>" + nav + "</nav></aside>" +
        '<div class="main-wrap"><header class="topbar">' +
          '<button class="btn btn-small menu-toggle" data-action="toggle-sidebar" aria-label="' + menuLabel + '" aria-expanded="' +
            (sidebarCollapsed ? "false" : "true") + '" title="' + menuLabel + '">☰</button>' +
          '<div class="search"><span aria-hidden="true">⌕</span><input id="global-search" type="search" placeholder="Cerca in tutte le schede…" value="' + esc(globalTerm) + '">' +
          '<button class="btn btn-small" data-action="search">Cerca</button></div><div class="spacer"></div>' +
          '<div class="user-chip"><div class="avatar">' + esc((u.name || "?").charAt(0).toUpperCase()) + "</div><div>" + esc(u.name) +
          '<div class="small muted">' + esc(u.role) + "</div></div></div>" +
          '<button class="btn btn-small" data-action="logout" title="Esci">Esci</button>' +
        "</header><main id=\"view\"></main></div></div>";
    const sidebar = rootEl.querySelector(".sidebar");
    if (sidebar) sidebar.scrollTop = sidebarScrollTop;
  }

  function rememberSidebarScroll(e) {
    const t = e.target;
    if (t && t.classList && t.classList.contains("sidebar") && t.scrollTop !== sidebarScrollTop) {
      sidebarScrollTop = t.scrollTop;
      saveSidebarState();
    }
  }

  let appReady = false;

  function render() {
    if (!appReady) return;
    applyCustomLabels();
    route = parseHash();
    if (window.Api && Api.isPasswordRecovery()) { renderPasswordRecovery(); return; }
    const u = Store.currentUser();
    if (!u) { renderLogin(); return; }
    if ((route.view === "list" || route.view === "item") && !Store.canSee(route.type)) { location.hash = "#/"; return; }
    if ((route.view === "users" || route.view === "audit" || route.view === "settings") && !Store.canAdmin()) { location.hash = "#/"; return; }
    renderShell();
    const v = document.getElementById("view");
    if (!v) return;
    switch (route.view) {
      case "list": renderList(route.type); break;
      case "item": renderDetail(route.type, route.id); break;
      case "reports": renderReports(route.id); break;
      case "users": renderList("users"); break;
      case "audit": renderAudit(); break;
      case "settings": renderSettings(); break;
      case "search": renderSearch(); break;
      default: renderDashboard();
    }
    applyFilter();
  }
  function setView(html) { document.getElementById("view").innerHTML = html; }
  function pageHead(title, intro, actions, back) {
    return '<div class="page-head"><div>' + (back ? '<div class="small" style="margin-bottom:6px">' + back + "</div>" : "") +
      "<h1>" + esc(title) + "</h1>" + (intro ? "<p>" + esc(intro) + "</p>" : "") + "</div>" +
      '<div class="head-actions">' + (actions || "") + "</div></div>";
  }
  function applyFilter() {
    const el = document.getElementById("global-search");
    const q = (el ? el.value : globalTerm || "").toLowerCase().trim();
    globalTerm = q;
    document.querySelectorAll(".filter-row").forEach(function (tr) {
      tr.style.display = (!q || (tr.dataset.search || "").indexOf(q) >= 0) ? "" : "none";
    });
    const c = document.getElementById("filter-count");
    if (c) c.textContent = q ? "Risultati filtrati dalla ricerca in alto" : "";
  }

  /* ---------------- Cruscotto ---------------- */
  function deadlineRows() {
    const rows = [];
    (Store.canFinance() ? Store.list("payments") : []).forEach((p) => {
      const d = Store.daysUntil(p.dueDate);
      const bal = (Number(p.amountDue) || 0) - (Number(p.amountPaid) || 0);
      if (["In attesa", "Parzialmente pagata"].includes(p.paymentStatus) && d !== null && bal > 0.001) rows.push({
        date: p.dueDate, days: d, kind: "Quota",
        label: Store.labelFor("members", p.memberId) + " — " + String(p.year || "") + " " + (p.type || ""),
        detail: "Da versare " + Store.fmtMoney(bal), href: itemHref("payments", p.id)
      });
    });
    Store.list("calls").forEach((c) => {
      const d = Store.daysUntil(c.dueDate);
      if (d !== null && !/Finanziata|Non finanziata|Scaduta/.test(c.status || "")) rows.push({
        date: c.dueDate, days: d, kind: "Bando", label: c.title,
        detail: c.status || "", href: itemHref("calls", c.id)
      });
    });
    Store.list("opportunities").forEach((o) => {
      const d = Store.daysUntil(o.nextStepDate || o.dueDate);
      if (d !== null && !/Conclusa|Archiviata/.test(o.status || "")) rows.push({
        date: o.nextStepDate || o.dueDate, days: d, kind: "Sviluppi", label: o.title,
        detail: o.nextStep || o.status || "", href: itemHref("opportunities", o.id)
      });
    });
    Store.list("activities").forEach((a) => {
      const d = Store.daysUntil(a.dueDate);
      if (d !== null) rows.push({
        date: a.dueDate, days: d, kind: "Follow-up", label: a.nextStep || a.title,
        detail: a.type || "", href: itemHref("activities", a.id)
      });
    });
    return rows.sort((a, b) => (a.days - b.days));
  }

  function openCount(type) {
    return Store.list(type).filter(r => type === "opportunities" ? !/Conclusa|Archiviata|Trasformata in progetto/.test(r.status || "") : !/Finanziata|Non finanziata|Scaduta/.test(r.status || "")).length;
  }
  function dashboardAlertStore() {
    const settings = Store.state.settings || (Store.state.settings = { options: {} });
    if (!settings.dashboardAlerts || typeof settings.dashboardAlerts !== "object") settings.dashboardAlerts = {};
    return settings.dashboardAlerts;
  }
  function dashboardAlertKey(a) { return a.type + ":" + a.id + ":" + a.reasonKey + ":" + (a.date || ""); }
  function dashboardLastUpdate(rec) { return (rec.updatedAt || rec.createdAt || rec.date || rec.proposalDate || "").slice(0, 10); }
  function dashboardBuildAlerts() {
    const today = Store.today();
    const iso = (d) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
    const nowISO = iso(today);
    const alerts = [];
    const add = (type, rec, reasonKey, title, reason, next, level, date) => alerts.push({
      key: dashboardAlertKey({type, id:rec.id, reasonKey, date:date || ""}), type, id:rec.id,
      title, reason, next, level, date:date || "", status:"Aperto"
    });
    // Scadenze e follow-up: una sola segnalazione per scheda.
    deadlineRows().filter(r => r.days <= 7).forEach(r => {
      const m = r.href.match(/^#\/item\/([^/]+)\/([^/]+)$/);
      if (!m) return;
      const rec = Store.find(m[1], decodeURIComponent(m[2])); if (!rec) return;
      add(m[1], rec, "deadline", r.label, r.days < 0 ? "Scadenza superata" : (r.days === 0 ? "Scade oggi" : "Scade tra " + r.days + " giorni"), r.detail || "Verificare e definire il seguito", r.days < 0 ? 0 : 1, r.date);
    });
    // Relazioni con follow-up scaduto.
    Store.list("activities").forEach(a => {
      if (!a.dueDate || !a.nextStep) return;
      const days = Store.daysUntil(a.dueDate);
      if (days !== null && days < 0) add("activities", a, "followup", a.nextStep || a.title, "Follow-up non effettuato entro la data prevista", a.title || "Aggiornare l'esito del contatto", 0, a.dueDate);
    });
    // Opportunità aperte senza prossimo passo o con seguito scaduto.
    Store.list("opportunities").filter(o => !/Conclusa|Archiviata|Trasformata in progetto/.test(o.status || "")).forEach(o => {
      if (!o.nextStep || !o.nextStepDate) add("opportunities", o, "nextstep", o.title, "Manca il prossimo passo o la relativa data", o.nextStep || "Definire l'azione successiva", o.priority === "Alta" ? 0 : 1, o.nextStepDate || o.dueDate);
      else if (Store.daysUntil(o.nextStepDate) < 0) add("opportunities", o, "nextstep-overdue", o.title, "Prossimo passo oltre la data prevista", o.nextStep, 0, o.nextStepDate);
      const last = dashboardLastUpdate(o);
      if (last && Math.floor((today - new Date(last + "T00:00:00"))/86400000) > 15) add("opportunities", o, "stale", o.title, "Opportunità senza aggiornamenti da oltre 15 giorni", "Verificare se e come proseguire", 2, last);
    });
    // Bandi aperti in scadenza entro 7 giorni.
    Store.list("calls").filter(c => !/Finanziata|Non finanziata|Scaduta/.test(c.status || "")).forEach(c => {
      const days = Store.daysUntil(c.dueDate);
      if (days !== null && days <= 7) add("calls", c, "call-deadline", c.title, days < 0 ? "Scadenza del bando superata: verificare lo stato" : "Scadenza del bando imminente", c.status || "Verificare candidatura e seguito", days < 0 ? 0 : 1, c.dueDate);
      const last = dashboardLastUpdate(c);
      if (last && Math.floor((today - new Date(last + "T00:00:00"))/86400000) > 15) add("calls", c, "stale", c.title, "Bando aperto senza aggiornamenti da oltre 15 giorni", "Verificare se l'opportunità è ancora attuale", 2, last);
    });
    // Progetti e collaborazioni in corso senza aggiornamenti da 30 giorni.
    Store.list("projects").filter(p => ["In idea", "In avvio", "In corso", "Sospeso"].includes(p.status)).forEach(p => {
      const last = dashboardLastUpdate(p);
      if (last && Math.floor((today - new Date(last + "T00:00:00"))/86400000) > 30) add("projects", p, "stale", p.title, "Progetto senza aggiornamenti da oltre 30 giorni", "Registrare un aggiornamento o verificare lo stato", 2, last);
    });
    // Una stessa scheda può produrre più motivi: conserva quello più urgente.
    const unique = new Map();
    alerts.forEach(a => {
      const prior = unique.get(a.type + ":" + a.id);
      if (!prior || a.level < prior.level) unique.set(a.type + ":" + a.id, a);
    });
    const states = dashboardAlertStore();
    return Array.from(unique.values()).map(a => Object.assign(a, states[a.key] || {}))
      .filter(a => a.status !== "Completato")
      .sort((a,b) => a.level-b.level || String(a.date || "9999").localeCompare(String(b.date || "9999")));
  }
  function dashboardCompletedAlerts() {
    const states = dashboardAlertStore();
    return Object.keys(states).map(key => Object.assign({key}, states[key] || {}))
      .filter(a => a.status === "Completato")
      .sort((a,b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }
  function dashboardAlertModal(key) {
    const a = dashboardBuildAlerts().find(x => x.key === key);
    if (!a) { toast("Questa segnalazione non è più attiva."); renderDashboard(); return; }
    const state = dashboardAlertStore()[key] || {};
    const root = document.getElementById("modal-root");
    if (root.innerHTML) routeModalStack.push(root.innerHTML);
    root.innerHTML = '<div class="modal-backdrop" data-action="close-modal"><div class="modal slim" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>' + esc(a.title) + '</h2><button class="x" data-action="close-modal" aria-label="Chiudi">×</button></div>' +
      '<div class="modal-body"><p><span class="badge ' + (a.level===0?'bad':a.level===1?'warn':'grey') + '">' + (a.level===0?'Urgente':a.level===1?'Da fare a breve':'Da monitorare') + '</span></p>' +
      '<p><strong>' + esc(a.reason) + '</strong></p><p>' + esc(a.next) + '</p>' + (a.date ? '<p class="small muted">Data di riferimento: ' + Store.fmtDate(a.date) + '</p>' : '') +
      '<div class="field"><label for="dashboard-alert-status">Stato</label><select id="dashboard-alert-status"><option' + ((state.status||'Aperto')==='Aperto'?' selected':'') + '>Aperto</option><option' + (state.status==='In lavorazione'?' selected':'') + '>In lavorazione</option><option' + (state.status==='Completato'?' selected':'') + '>Completato</option></select></div>' +
      '<div class="field"><label for="dashboard-alert-note">Nota sull’azione</label><textarea id="dashboard-alert-note" rows="3" placeholder="Annota cosa è stato fatto o cosa resta da fare">' + esc(state.note || '') + '</textarea></div></div>' +
      '<div class="modal-foot"><button class="btn" data-action="dashboard-open-record" data-href="' + hashPart(itemHref(a.type,a.id)) + '">Apri scheda</button><button class="btn btn-primary" data-action="dashboard-save-alert" data-key="' + esc(key) + '">Salva</button></div></div></div>';
  }
  function renderDashboard() {
    const contacts = Store.list("contacts");
    const members = Store.list("members");
    const opportunities = Store.list("opportunities");
    const calls = Store.list("calls");
    const projects = Store.list("projects");
    const events = Store.list("events");
    const results = Store.list("results");
    const activeMembers = members.filter(m => m.status === "Attivo").length;
    const uncertainMembers = members.filter(m => m.status === "Da verificare").length;
    const missingMemberStatus = members.filter(m => !m.status).length;
    const openOpp = opportunities.filter(o => !/Conclusa|Archiviata|Trasformata in progetto/.test(o.status || ""));
    const openCalls = calls.filter(c => !/Finanziata|Non finanziata|Scaduta/.test(c.status || ""));
    const runningProjects = projects.filter(p => ["In avvio","In corso"].includes(p.status));
    const todayISO = [Store.today().getFullYear(),String(Store.today().getMonth()+1).padStart(2,"0"),String(Store.today().getDate()).padStart(2,"0")].join("-");
    const futureEvents = events.filter(e => { const d=Store.daysUntil(e.dateStart); return (d!==null && d>=0) || (!!e.dateEnd && e.dateEnd>=todayISO && !!e.dateStart && e.dateStart<todayISO); });
    const alerts = dashboardBuildAlerts();
    const completedAlerts = dashboardCompletedAlerts();
    const topAlerts = alerts.slice(0,5);
    const alertRow = a => '<div class="dashboard-alert-row"><div class="dashboard-alert-priority"><span class="badge ' + (a.level===0?'bad':a.level===1?'warn':'grey') + '">' + (a.level===0?'Urgente':a.level===1?'A breve':'Da monitorare') + '</span></div><div class="dashboard-alert-main"><strong>' + esc(a.title) + '</strong><div class="small muted">' + esc(a.reason) + (a.date?' · '+Store.fmtDate(a.date):'') + '</div><div class="small">' + esc(a.next) + '</div></div><div class="dashboard-alert-actions"><span class="badge grey">' + esc(a.status || 'Aperto') + '</span><button class="btn btn-small" data-action="dashboard-alert" data-key="' + esc(a.key) + '">Gestisci</button></div></div>';
    const metric = (title, main, sub, href) => '<div class="dashboard-metric"><div class="dashboard-metric-title">' + esc(title) + '</div><div class="dashboard-metric-value">' + esc(main) + '</div><div class="dashboard-metric-sub">' + esc(sub) + '</div><a class="btn btn-small dashboard-metric-action" href="' + hashPart(href) + '">Apri dettagli →</a></div>';
    const today = Store.today();
    const dateISO = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
    const recentCut = new Date(today); recentCut.setDate(recentCut.getDate()-30);
    const recent = [
      ...Store.list("activities").filter(a => (a.date||a.createdAt||"").slice(0,10) >= dateISO(recentCut)).map(a=>({type:"activities",id:a.id,date:a.date||a.createdAt,title:a.title,kind:a.type||"Attività"})),
      ...opportunities.filter(o => (o.updatedAt||o.createdAt||o.proposalDate||"").slice(0,10) >= dateISO(recentCut)).map(o=>({type:"opportunities",id:o.id,date:o.updatedAt||o.createdAt||o.proposalDate,title:o.title,kind:"Sviluppo"})),
      ...projects.filter(p => (p.updatedAt||p.createdAt||p.proposalDate||"").slice(0,10) >= dateISO(recentCut)).map(p=>({type:"projects",id:p.id,date:p.updatedAt||p.createdAt||p.proposalDate,title:p.title,kind:"Progetto"})),
      ...calls.filter(c => (c.updatedAt||c.createdAt||"").slice(0,10) >= dateISO(recentCut)).map(c=>({type:"calls",id:c.id,date:c.updatedAt||c.createdAt,title:c.title,kind:"Bando"})),
      ...events.filter(e => (e.updatedAt||e.createdAt||"").slice(0,10) >= dateISO(recentCut)).map(e=>({type:"events",id:e.id,date:e.updatedAt||e.createdAt,title:e.title,kind:"Evento"})),
      ...results.filter(r => (r.updatedAt||r.createdAt||"").slice(0,10) >= dateISO(recentCut)).map(r=>({type:"results",id:r.id,date:r.updatedAt||r.createdAt,title:r.title,kind:"Risultato"}))
    ].sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
    const upcoming = [
      ...Store.list("activities").filter(a=>a.dueDate && Store.daysUntil(a.dueDate)!==null && Store.daysUntil(a.dueDate)>=0 && Store.daysUntil(a.dueDate)<=30).map(a=>({type:"activities",id:a.id,date:a.dueDate,title:a.nextStep||a.title,kind:"Follow-up"})),
      ...opportunities.filter(o=>o.nextStepDate && Store.daysUntil(o.nextStepDate)!==null && Store.daysUntil(o.nextStepDate)>=0 && Store.daysUntil(o.nextStepDate)<=30).map(o=>({type:"opportunities",id:o.id,date:o.nextStepDate,title:o.nextStep||o.title,kind:"Prossimo passo"})),
      ...calls.filter(c=>c.dueDate && Store.daysUntil(c.dueDate)!==null && Store.daysUntil(c.dueDate)>=0 && Store.daysUntil(c.dueDate)<=30).map(c=>({type:"calls",id:c.id,date:c.dueDate,title:c.title,kind:"Scadenza bando"})),
      ...events.filter(e=>e.dateStart && Store.daysUntil(e.dateStart)!==null && Store.daysUntil(e.dateStart)>=0 && Store.daysUntil(e.dateStart)<=30).map(e=>({type:"events",id:e.id,date:e.dateStart,title:e.title,kind:"Evento"}))
    ].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    const recentHTML = recent.length ? '<div class="timeline">' + recent.slice(0,12).map(a=>'<div class="timeline-item"><div class="t-date">' + Store.fmtDate(a.date) + ' · ' + esc(a.kind) + '</div><div class="t-title"><a href="' + hashPart(itemHref(a.type,a.id)) + '">' + esc(a.title||"Elemento senza titolo") + '</a></div></div>').join("") + '</div>' : '<div class="empty">Nessuna attività o aggiornamento registrato negli ultimi 30 giorni.</div>';
    const upcomingHTML = upcoming.length ? '<div class="timeline">' + upcoming.slice(0,12).map(a=>'<div class="timeline-item"><div class="t-date">' + Store.fmtDate(a.date) + ' · ' + esc(a.kind) + '</div><div class="t-title"><a href="' + hashPart(itemHref(a.type,a.id)) + '">' + esc(a.title) + '</a></div></div>').join("") + '</div>' : '<div class="empty">Nessun appuntamento o follow-up registrato nei prossimi 30 giorni.</div>';
    const updated = new Date().toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"});
    setView(
      pageHead("Situazione attuale", "Cosa richiede attenzione, come sta andando la Fondazione e quali sono i prossimi passi.",
        '<button class="btn" data-action="dashboard-refresh">↻ Aggiorna</button>') +
      '<div class="dashboard-updated">Ultimo aggiornamento: <strong>' + esc(updated) + '</strong></div>' +
      '<section class="panel dashboard-action-panel"><div class="panel-head"><div><h2>Cosa richiede attenzione</h2><p class="small muted">Le prime cinque situazioni da affrontare, ordinate per urgenza.</p></div><span class="badge ' + (alerts.length?'warn':'ok') + '">' + alerts.length + ' situazioni aperte</span></div>' +
      (topAlerts.length ? topAlerts.map(alertRow).join("") : '<div class="empty"><strong>Nessuna situazione da segnalare</strong>Non risultano, nei dati registrati, scadenze o follow-up che richiedano attenzione immediata.</div>') +
      ((alerts.length>5 || completedAlerts.length) ? '<div class="panel-foot dashboard-alert-foot">' + (alerts.length>5 ? '<button class="btn" data-action="dashboard-all-alerts">Mostra tutte (' + alerts.length + ')</button>' : '') + (completedAlerts.length ? '<button class="btn btn-ghost" data-action="dashboard-open-completed">Storico completate (' + completedAlerts.length + ')</button>' : '') + '</div>' : '') + '</section>' +
      '<div class="section-heading"><h2>A che punto siamo</h2><p>Indicatori della situazione attuale. I conteggi si basano sulle schede presenti nel CRM.</p></div>' +
      '<div class="dashboard-metrics-grid">' +
      metric("Soci", activeMembers, uncertainMembers + ' posizioni da verificare · ' + members.length + ' registrate', listHref("members")) +
      metric("Relazioni", contacts.length, contacts.filter(c=>c.kind==="Persona").length + ' persone · ' + contacts.filter(c=>c.kind==="Organizzazione").length + ' organizzazioni · ' + contacts.filter(c=>(c.createdAt||"").slice(0,10)>=dateISO(recentCut)).length + ' nuovi contatti negli ultimi 30 giorni', listHref("contacts")) +
      '<div class="dashboard-metric"><div class="dashboard-metric-title">Opportunità e bandi</div><div class="dashboard-metric-value">' + (openOpp.length + openCalls.length) + '</div><div class="dashboard-metric-sub">' + openOpp.length + ' sviluppi aperti · ' + openCalls.length + ' bandi aperti</div><button class="btn btn-small dashboard-metric-action" data-action="dashboard-open-combined">Apri dettagli →</button></div>' +
      metric("Progetti e collaborazioni", runningProjects.length, projects.filter(p=>p.status==="In avvio").length + ' in avvio · ' + projects.filter(p=>p.status==="Concluso").length + ' conclusi', listHref("projects")) +
      metric("Eventi", futureEvents.length, 'futuri · ' + events.length + ' complessivi registrati', listHref("events")) +
      metric("Risultati", results.length, results.filter(r=>r.attribution==="Generato direttamente").length + ' generati · ' + results.filter(r=>r.attribution==="Facilitato dalla Fondazione").length + ' facilitati · ' + results.filter(r=>r.attribution==="Segnalato dai partecipanti").length + ' segnalati', listHref("results")) +
      '</div>' +
      '<section class="panel dashboard-recent-panel"><div class="panel-head"><div><h2>Attività e sviluppi recenti</h2><p class="small muted">Apri i menu per consultare i movimenti registrati.</p></div></div><div class="panel-body dashboard-dropdowns">' +
      '<details><summary>Ultimi 30 giorni <span class="badge grey">' + recent.length + '</span></summary><div class="dashboard-dropdown-content">' + recentHTML + '</div></details>' +
      '<details><summary>Prossimi 30 giorni <span class="badge grey">' + upcoming.length + '</span></summary><div class="dashboard-dropdown-content">' + upcomingHTML + '</div></details>' +
      '</div></section>'
    );
  }

  /* ---------------- Tabelle ---------------- */
  function cellHTML(field, rec, isFirst) {
    const v = rec[field.key];
    let out;
    if (field.type === "ref") {
      out = v ? '<a href="' + hashPart(itemHref(field.ref, v)) + '">' + esc(Store.labelFor(field.ref, v)) + "</a>" : '<span class="muted">—</span>';
    } else if (field.type === "multi-ref") {
      out = (Array.isArray(v) && v.length)
        ? v.map((id) => '<a class="chip" href="' + hashPart(itemHref(field.ref, id)) + '">' + esc(Store.labelFor(field.ref, id)) + "</a>").join("")
        : '<span class="muted">—</span>';
    } else if (field.type === "checkbox") {
      out = v ? "Sì" : "No";
    } else if (field.type === "currency") {
      out = '<span class="mono">' + Store.fmtMoney(v) + "</span>";
    } else if (field.type === "percent" || field.type === "number") {
      out = '<span class="mono">' + Store.fmtNum(v) + (field.type === "percent" ? " %" : "") + "</span>";
    } else if (field.type === "date") {
      out = Store.fmtDate(v);
    } else if (field.type === "select") {
      out = statusBadge(v);
    } else {
      const txt = String(v === null || v === undefined ? "" : v);
      out = esc(txt.length > 95 ? txt.slice(0, 95) + "…" : txt);
    }
    if (isFirst && v) {
      let txt;
      if (field.type === "ref") txt = Store.labelFor(field.ref, v);
      else if (field.type === "date") txt = Store.fmtDate(v);
      else if (field.type === "currency") txt = Store.fmtMoney(v);
      else if (field.type === "select") txt = String(v);
      else txt = String(v);
      if (txt.length > 60) txt = txt.slice(0, 60) + "…";
      out = '<a href="' + hashPart(itemHref(rec.__type, rec.id)) + '">' + esc(txt) + "</a>";
    }
    return out;
  }


  // Importazione guidata dell'anagrafica da CSV compatibile con Excel.
  let pendingContactImport = null;
  const CONTACT_IMPORT_HEADERS = ["tipo","nome","email","telefono","indirizzo","sito_web","ruolo","categorie","descrizione","note","attendibilita"];
  function contactImportTemplate() {
    const rows = [
      CONTACT_IMPORT_HEADERS,
      ["Persona","Mario Rossi","mario.rossi@example.it","+39 333 1234567","Via Roma 1, Napoli","https://esempio.it","Responsabile innovazione","Pubblica amministrazione, Innovazione","Breve descrizione","Nota interna","Da verificare"],
      ["Organizzazione","Comune di Esempio","","081 123456","Piazza Municipio 1, Napoli","https://comune.esempio.it","Ente pubblico","PA, Territorio","Descrizione organizzazione","","Documentato"]
    ];
    const csv = "\uFEFF" + rows.map(row => row.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(";")).join("\r\n");
    downloadText("modello_importazione_contatti.csv", csv, "text/csv;charset=utf-8");
  }
  function parseContactCSV(text) {
    const sample = String(text).replace(/^\uFEFF/,"").split(/\r?\n/).find(x => x.trim()) || "";
    const delimiter = (sample.match(/;/g)||[]).length >= (sample.match(/,/g)||[]).length ? ";" : ",";
    const out=[]; let row=[], cell="", quoted=false;
    const src=String(text).replace(/^\uFEFF/,"");
    for(let i=0;i<src.length;i++){
      const ch=src[i];
      if(ch === '"'){ if(quoted && src[i+1] === '"'){cell+='"';i++;} else quoted=!quoted; }
      else if(ch===delimiter && !quoted){row.push(cell.trim());cell="";}
      else if((ch==="\n" || ch==="\r") && !quoted){ if(ch==="\r" && src[i+1]==="\n")i++;row.push(cell.trim());if(row.some(x=>x!==""))out.push(row);row=[];cell=""; }
      else cell+=ch;
    }
    row.push(cell.trim()); if(row.some(x=>x!==""))out.push(row);
    if(out.length<2) throw new Error("Il file deve contenere intestazioni e almeno una riga di dati.");
    const norm=s=>String(s||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\s-]+/g,"_");
    const aliases={tipo:"kind",type:"kind",kind:"kind",nome:"name",nominativo:"name",denominazione:"name",nome_e_cognome:"name",name:"name",email:"email",e_mail:"email",telefono:"phone",tel:"phone",phone:"phone",indirizzo:"address",address:"address",sito_web:"website",website:"website",ruolo:"role",qualifica:"role",role:"role",categorie:"tagsText",tag:"tagsText",tags:"tagsText",descrizione:"description",description:"description",note:"notes",attendibilita:"certainty",certainty:"certainty"};
    const header=out[0].map(h=>aliases[norm(h)]||null);
    if(!header.includes("name") || !header.includes("kind")) throw new Error("Mancano le colonne obbligatorie 'tipo' e 'nome'. Scarica il modello e mantieni queste intestazioni.");
    return out.slice(1).map((cells,i)=>{const r={_row:i+2};header.forEach((key,j)=>{if(key)r[key]=cells[j]||"";});return r;});
  }
  function normalizeContactKind(v){
    const x=String(v||"").trim().toLowerCase();
    if(["persona","person","p"].includes(x))return "Persona";
    if(["organizzazione","organizzazione","ente","azienda","organization","organisation","org"].includes(x))return "Organizzazione";
    return "";
  }
  function prepareContactImport(rows){
    const existing=Store.list("contacts");
    const seen=new Set();
    return rows.map(r=>{
      const kind=normalizeContactKind(r.kind), name=String(r.name||"").trim(), email=String(r.email||"").trim().toLowerCase();
      const errors=[];
      if(!kind)errors.push("Tipo non valido (Persona oppure Organizzazione)");
      if(!name)errors.push("Nome/denominazione obbligatorio");
      if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))errors.push("Email non valida");
      const keyEmail=email ? kind+"|"+email : "";
      const keyName=kind+"|"+name.toLocaleLowerCase("it");
      const duplicate=existing.some(x=>(email && String(x.email||"").trim().toLowerCase()===email) || (x.kind===kind && String(x.name||"").trim().toLocaleLowerCase("it")===name.toLocaleLowerCase("it"))) || seen.has(keyEmail||keyName) || seen.has(keyName);
      if(duplicate)errors.push("Possibile duplicato: già presente o ripetuto nel file");
      if(kind && name && !duplicate)seen.add(keyEmail||keyName),seen.add(keyName);
      return {row:r._row,kind,name,email,phone:r.phone||"",address:r.address||"",website:r.website||"",role:r.role||"",tagsText:r.tagsText||"",description:r.description||"",notes:r.notes||"",certainty:r.certainty||"Da verificare",errors};
    });
  }
  function showContactImportPreview(items){
    pendingContactImport=items;
    const valid=items.filter(x=>!x.errors.length), invalid=items.length-valid.length;
    const body=items.slice(0,12).map(x=>'<tr><td>'+x.row+'</td><td>'+esc(x.kind||"—")+'</td><td>'+esc(x.name||"—")+'</td><td>'+esc(x.email||"—")+'</td><td>'+(x.errors.length?'<span class="badge bad">'+esc(x.errors.join("; "))+'</span>':'<span class="badge ok">Pronto</span>')+'</td></tr>').join("");
    document.getElementById("modal-root").innerHTML='<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>Controllo importazione contatti</h2><button class="x" data-action="close-modal">×</button></div><div class="modal-body"><p>Righe lette: <strong>'+items.length+'</strong> · Importabili: <strong>'+valid.length+'</strong> · Da correggere o ignorare: <strong>'+invalid+'</strong>.</p><p class="small muted">I possibili duplicati non verranno importati. Anteprima delle prime 12 righe.</p><div class="table-wrap"><table class="table"><thead><tr><th>Riga</th><th>Tipo</th><th>Nome</th><th>Email</th><th>Esito</th></tr></thead><tbody>'+body+'</tbody></table></div>'+(items.length>12?'<p class="small muted">Altre '+(items.length-12)+' righe non mostrate nell’anteprima.</p>':'')+'<p class="small">L’importazione crea solo contatti: non crea soci, quote, pagamenti o ricevute.</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">Annulla</button><button class="btn btn-primary" data-action="confirm-contact-import" '+(!valid.length?'disabled':'')+'>Importa '+valid.length+' contatti</button></div></div></div>';
  }


  // Importazione soci e quote da CSV: crea contatto, posizione associativa e quota in un'unica operazione server-side.
  let pendingMemberImport = null;
  const MEMBER_IMPORT_HEADERS = ["denominazione","email","tipo_contatto","tipologia_socio","data_adesione","stato_associativo","anno_competenza","tipo_quota","importo_dovuto","importo_versato","scadenza","data_versamento","stato_pagamento","ricevuta","attendibilita","note_socio","note_quota","riga_origine"];
  function memberImportTemplate() {
    const rows = [
      MEMBER_IMPORT_HEADERS,
      ["Esempio Organizzazione","segreteria@example.it","Organizzazione","Organizzazione socia","","Attivo","2026","Ordinaria","500","500","","","Pagata","Ricevuta inviata","Ricostruito","Esempio: adesione da completare","","2"],
      ["Esempio Persona","","Persona","Socio ordinario","","Attivo","","Ordinaria","250","0","","","In attesa","","Da verificare","Data di adesione da verificare","Scadenza e anno non disponibili","3"]
    ];
    const csv = "\uFEFF" + rows.map(row => row.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(";")).join("\r\n");
    downloadText("modello_importazione_soci_quote.csv", csv, "text/csv;charset=utf-8");
  }
  function parseMemberCSV(text) {
    const src=String(text).replace(/^\uFEFF/,"");
    const sample=src.split(/\r?\n/).find(x=>x.trim())||"";
    const delimiter=(sample.match(/;/g)||[]).length >= (sample.match(/,/g)||[]).length ? ";" : ",";
    const out=[]; let row=[],cell="",quoted=false;
    for(let i=0;i<src.length;i++){
      const ch=src[i];
      if(ch==='"'){if(quoted&&src[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
      else if(ch===delimiter&&!quoted){row.push(cell.trim());cell="";}
      else if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&src[i+1]==="\n")i++;row.push(cell.trim());if(row.some(x=>x!==""))out.push(row);row=[];cell="";}
      else cell+=ch;
    }
    row.push(cell.trim());if(row.some(x=>x!==""))out.push(row);
    if(out.length<2)throw new Error("Il file deve contenere intestazioni e almeno una riga di dati.");
    const norm=s=>String(s||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\s-]+/g,"_");
    const aliases={
      denominazione:"name",nome:"name",nominativo:"name",socio:"name",name:"name",
      email:"email",e_mail:"email",tipo_contatto:"kind",kind:"kind",tipo:"kind",
      tipologia_socio:"memberType",member_type:"memberType",membertype:"memberType",
      data_adesione:"joinDate",join_date:"joinDate",stato_associativo:"memberStatus",member_status:"memberStatus",status:"memberStatus",
      anno_competenza:"year",anno:"year",year:"year",tipo_quota:"paymentType",quote_type:"paymentType",payment_type:"paymentType",
      importo_dovuto:"amountDue",amount_due:"amountDue",importo_versato:"amountPaid",amount_paid:"amountPaid",
      scadenza:"dueDate",due_date:"dueDate",data_versamento:"paidDate",paid_date:"paidDate",
      stato_pagamento:"paymentStatus",payment_status:"paymentStatus",ricevuta:"receipt",
      attendibilita:"certainty",certainty:"certainty",note_socio:"memberNotes",member_notes:"memberNotes",
      note_quota:"paymentNotes",payment_notes:"paymentNotes",riga_origine:"sourceRow",source_row:"sourceRow"
    };
    const header=out[0].map(h=>aliases[norm(h)]||null);
    if(!header.includes("name")||!header.includes("kind"))throw new Error("Mancano le colonne obbligatorie 'denominazione' e 'tipo_contatto'. Scarica il modello e mantieni queste intestazioni.");
    return out.slice(1).map((cells,i)=>{const r={_row:i+2};header.forEach((key,j)=>{if(key)r[key]=cells[j]||"";});return r;});
  }
  function parseImportDate(value) {
    const s=String(value??"").trim();
    if(!s)return "";
    const validISO=(y,mo,d)=>{
      const year=Number(y), month=Number(mo), day=Number(d);
      if(!Number.isInteger(year)||year<1900||year>2200||month<1||month>12||day<1||day>31)return null;
      const dt=new Date(Date.UTC(year,month-1,day));
      if(dt.getUTCFullYear()!==year||dt.getUTCMonth()!==month-1||dt.getUTCDate()!==day)return null;
      return year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
    };
    let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if(m)return validISO(m[1],m[2],m[3]);
    m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);
    if(m){
      let year=Number(m[3]);
      if(m[3].length===2)year+=year>=70?1900:2000;
      return validISO(year,m[2],m[1]);
    }
    // Excel serial date (1900 date system), accepted only as a whole day.
    if(/^\d{5}(?:\.0+)?$/.test(s)){
      const serial=Math.floor(Number(s));
      if(serial>=1&&serial<=109574){
        const dt=new Date(Date.UTC(1899,11,30)+serial*86400000);
        return validISO(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
      }
    }
    return null;
  }
  function parseImportMoney(value) {
    const s=String(value===undefined||value===null?"":value).trim().replace(/[€\s]/g,"");
    if(!s)return null;
    let n=s;
    if(n.includes(",")&&n.includes("."))n=n.replace(/\./g,"").replace(",",".");
    else if(n.includes(","))n=n.replace(",",".");
    const parsed=Number(n);
    return Number.isFinite(parsed)&&parsed>=0?Math.round(parsed*100)/100:null;
  }
  function prepareMemberImport(rows) {
    const contacts=Store.list("contacts"), members=Store.list("members"), seen=new Set();
    const memberTypes=["Socio ordinario","Socio sostenitore","Socio straordinario","Socio onorario","Organizzazione socia","Altro"];
    const memberStatuses=["Attivo","Non rinnovato","Cessato","Da verificare"];
    const paymentTypes=["Ordinaria","Straordinaria","Pluriennale"];
    const paymentStatuses=["Da verificare","In attesa","Parzialmente pagata","Pagata","Non dovuta"];
    const certainties=["Documentato","Ricostruito","Da verificare"];
    return rows.map(r=>{
      const kind=normalizeContactKind(r.kind), name=String(r.name||"").trim(), email=String(r.email||"").trim().toLowerCase();
      const memberType=String(r.memberType||"Socio ordinario").trim();
      const paymentType=String(r.paymentType||"Ordinaria").trim(), paymentStatus=String(r.paymentStatus||"Da verificare").trim();
      // Lo stato associativo segue la situazione amministrativa della quota corrente.
      const memberStatus=paymentStatus==="Da verificare"?"Non rinnovato":paymentStatus==="In attesa"?"Da verificare":String(r.memberStatus||"Attivo").trim();
      const certainty=String(r.certainty||"Da verificare").trim();
      const joinDate=parseImportDate(r.joinDate), dueDate=parseImportDate(r.dueDate), paidDate=parseImportDate(r.paidDate);
      const amountDue=parseImportMoney(r.amountDue), amountPaid=parseImportMoney(r.amountPaid);
      const errors=[];
      if(!kind)errors.push("Tipo contatto non valido");
      if(!name)errors.push("Denominazione obbligatoria");
      if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))errors.push("Email non valida");
      if(r.joinDate&&!joinDate)errors.push("Data adesione non valida");
      if(r.dueDate&&!dueDate)errors.push("Scadenza non valida");
      if(r.paidDate&&!paidDate)errors.push("Data versamento non valida");
      if(r.amountDue&&!String(r.amountDue).trim().match(/^\s*[-\d.,\s€]+\s*$/))errors.push("Importo dovuto non valido");
      if(r.amountDue&&amountDue===null)errors.push("Importo dovuto non valido o negativo");
      if(r.amountPaid&&amountPaid===null)errors.push("Importo versato non valido o negativo");
      if(!memberTypes.includes(memberType))errors.push("Tipologia socio non riconosciuta");
      if(!memberStatuses.includes(memberStatus))errors.push("Stato associativo non riconosciuto");
      if(!paymentTypes.includes(paymentType))errors.push("Tipo quota non riconosciuto");
      if(!paymentStatuses.includes(paymentStatus))errors.push("Stato pagamento non riconosciuto");
      if(!certainties.includes(certainty))errors.push("Attendibilità non riconosciuta");
      let year=null;
      if(String(r.year||"").trim()){
        const n=Number(String(r.year).trim());
        if(!Number.isInteger(n)||n<1900||n>2200)errors.push("Anno di competenza non valido");else year=n;
      } else if(dueDate) year=Number(dueDate.slice(0,4));
      if(amountPaid!==null&&amountDue!==null&&amountPaid>amountDue)errors.push("Versato superiore al dovuto");
      if(paymentStatus==="Pagata"&&amountDue===null)errors.push("Per una quota pagata occorre indicare l'importo dovuto");
      if(paymentStatus==="Pagata"&&amountDue!==null&&amountPaid===null)errors.push("Per una quota pagata occorre indicare l'importo versato");
      // L'email può essere condivisa da soci distinti (es. associazioni o referenti).
      // L'identità del contatto si determina per denominazione + tipo, mai per email da sola.
      const contactByName=contacts.find(c=>c.kind===kind&&String(c.name||"").trim().toLocaleLowerCase("it")===name.toLocaleLowerCase("it"));
      const matched=contactByName;
      if(matched&&members.some(m=>m.contactId===matched.id))errors.push("Socio già presente nel CRM");
      const key=kind+"|"+name.toLocaleLowerCase("it");
      if(seen.has(key))errors.push("Nominativo ripetuto nel file");
      if(kind&&name)seen.add(key);
      const sourceRow=Number(r.sourceRow)||Number(r._row);
      return {
        row:r._row,sourceRow,kind,name,email,memberType,joinDate:joinDate||null,memberStatus,
        certainty,memberNotes:String(r.memberNotes||"").trim()||null,
        year,paymentType,amountDue,amountPaid:amountPaid===null?0:amountPaid,dueDate:dueDate||null,paidDate:paidDate||null,
        paymentStatus,receipt:String(r.receipt||"").trim()||null,paymentNotes:String(r.paymentNotes||"").trim()||null,
        errors
      };
    });
  }
  function showMemberImportPreview(items) {
    pendingMemberImport=items;
    const valid=items.filter(x=>!x.errors.length), invalid=items.length-valid.length;
    const body=items.slice(0,15).map(x=>'<tr><td>'+x.row+'</td><td>'+esc(x.kind||"—")+'</td><td>'+esc(x.name||"—")+'</td><td>'+esc(x.amountDue===null?"Da verificare":Store.fmtMoney(x.amountDue))+'</td><td>'+esc(x.paymentStatus)+'</td><td>'+(x.errors.length?'<span class="badge bad">'+esc(x.errors.join("; "))+'</span>':'<span class="badge ok">Pronto</span>')+'</td></tr>').join("");
    document.getElementById("modal-root").innerHTML='<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>Controllo importazione soci e quote</h2><button class="x" data-action="close-modal">×</button></div><div class="modal-body"><p>Righe lette: <strong>'+items.length+'</strong> · Soci importabili: <strong>'+valid.length+'</strong> · Da correggere o ignorare: <strong>'+invalid+'</strong>.</p><p class="small muted">Anteprima delle prime 15 righe. Le schede già presenti e i duplicati non vengono sovrascritti.</p><div class="table-wrap"><table class="table"><thead><tr><th>Riga</th><th>Tipo</th><th>Socio</th><th>Dovuto</th><th>Stato pagamento</th><th>Esito</th></tr></thead><tbody>'+body+'</tbody></table></div>'+(items.length>15?'<p class="small muted">Altre '+(items.length-15)+' righe controllate ma non mostrate.</p>':'')+'<p class="small">L’importazione crea, per ogni riga valida, il contatto se manca, la scheda socio e una registrazione quota. Le date o gli importi mancanti restano vuoti; lo stato “Da verificare” non viene trattato come mancato pagamento. I record esistenti non vengono modificati.</p><p class="small">Conferma unica: il database salva tutto il lotto oppure non salva nulla in caso di errore.</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">Annulla</button><button class="btn btn-primary" data-action="confirm-member-import" '+(!valid.length?'disabled':'')+'>Importa '+valid.length+' soci e quote</button></div></div></div>';
  }

  function listControlsHTML(type, fields, rows) {
    const dateFields = fields.filter(f => f.type === "date");
    const sortOptions = ['<option value="name:asc">Nome / titolo · A–Z</option>','<option value="name:desc">Nome / titolo · Z–A</option>'];
    dateFields.forEach(f => {
      sortOptions.push('<option value="' + esc(f.key) + ':asc">Data · ' + esc(f.label) + ' · crescente</option>');
      sortOptions.push('<option value="' + esc(f.key) + ':desc">Data · ' + esc(f.label) + ' · decrescente</option>');
    });
    const filterFields = fields.filter(f => f.type === "select" || f.type === "ref");
    const filters = filterFields.map(f => {
      let values = [];
      if (f.type === "select") {
        const opts = window.OPTIONS && window.OPTIONS[f.options];
        values = Array.isArray(opts) ? opts.map(o => ({value:o.v,label:o.l})) : [];
      } else {
        const unique = new Map();
        rows.forEach(r => { const raw=r[f.key]; if(raw!==null&&raw!==undefined&&raw!=="") unique.set(String(raw),Store.labelFor(f.ref,raw)); });
        values = Array.from(unique, ([value,label]) => ({value,label})).sort((a,b)=>a.label.localeCompare(b.label,"it"));
      }
      if (!values.length) return "";
      return '<label class="small list-filter-label">' + esc(f.label) + '<select class="input list-filter" data-filter-key="' + esc(f.key) + '"><option value="">Tutti</option>' +
        values.map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join("") + '</select></label>';
    }).join("");
    return '<div class="list-controls"><label class="small list-sort-label">Ordina per<select class="input" id="list-sort">' + sortOptions.join("") + '</select></label>' + filters + '<button type="button" class="btn btn-small" data-action="list-reset">Azzera filtri</button></div>';
  }
  function applyListControls() {
    const wrap=document.querySelector(".entity-list-table"); if(!wrap) return;
    const body=wrap.querySelector("tbody"); if(!body) return;
    const sort=document.getElementById("list-sort");
    const filters=Array.from(document.querySelectorAll(".list-filter")).filter(f=>f.value!=="");
    const rows=Array.from(body.querySelectorAll("tr"));
    rows.forEach(tr=>{let data={};try{data=JSON.parse(tr.dataset.filters||"{}");}catch(_){} tr.hidden=filters.some(f=>String(data[f.dataset.filterKey]??"")!==f.value);});
    if(sort){const [key,direction]=sort.value.split(":");rows.sort((a,b)=>{const av=key==="name"?(a.dataset.sortName||""):(a.dataset["sort"+key.charAt(0).toUpperCase()+key.slice(1)]||"");const bv=key==="name"?(b.dataset.sortName||""):(b.dataset["sort"+key.charAt(0).toUpperCase()+key.slice(1)]||"");let cmp=0;if(key==="name"){cmp=av.localeCompare(bv,"it",{sensitivity:"base",numeric:true});}else{const at=av?Date.parse(av):NaN,bt=bv?Date.parse(bv):NaN;const aValid=Number.isFinite(at),bValid=Number.isFinite(bt);if(aValid!==bValid)return aValid?-1:1;if(aValid&&bValid)cmp=at-bt;else cmp=av.localeCompare(bv,"it",{numeric:true});}return direction==="desc"?-cmp:cmp;});rows.forEach(tr=>body.appendChild(tr));}
    const count=document.getElementById("filter-count");if(count)count.textContent=rows.filter(tr=>!tr.hidden).length+" di "+rows.length+" elementi";
  }

  function renderList(type) {
    const s = S[type];
    if (!s) { setView(pageHead("Sezione non trovata")); return; }
    const fields = Store.visibleFields(type);
    const cols = (s.columns || []).map((k) => fields.find((f) => f.key === k)).filter(Boolean);
    const rows = Store.list(type);
    const canNew = type === "users" ? Store.canAdmin() : Store.canEdit();
    const actions = (canNew ? '<button class="btn btn-primary" data-action="new" data-type="' + esc(type) + '">+ Nuovo/a</button>' : "") +
      (type === "contacts" && canNew ? '<button class="btn" data-action="contact-import-template">Scarica modello CSV per Excel</button><button class="btn" data-action="contact-import-open">Importa contatti</button><input id="contact-import-file" type="file" accept=".csv,text/csv" hidden>' : "") +
      (type === "members" && canNew && Store.canFinance() ? '<button class="btn" data-action="member-import-template">Scarica modello soci e quote</button><button class="btn" data-action="member-import-open">Importa soci e quote</button><input id="member-import-file" type="file" accept=".csv,text/csv" hidden>' : "") +
      '<button class="btn" data-action="export-type" data-type="' + esc(type) + '">Esporta Excel (CSV)</button>';

    let table;
    if (!rows.length) {
      table = '<div class="empty"><strong>Nessun elemento registrato</strong>' + (canNew ? 'Usa il pulsante “Nuovo/a” per iniziare.' : "") + "</div>";
    } else {
      table = '<div class="table-wrap"><table class="table"><thead><tr>' +
        cols.map((f) => "<th>" + esc(f.label) + "</th>").join("") +
        (canNew || Store.canEdit() ? "<th></th>" : "") + "</tr></thead><tbody>" +
        rows.map((rec) => {
          const search = fields.map((f) => {
            const v = rec[f.key];
            return f.type === "ref" ? Store.labelFor(f.ref, v) : Array.isArray(v) ? v.map((x) => Store.labelFor(f.ref, x)).join(" ") : String(v || "");
          }).join(" ").toLowerCase();
          rec.__type = type;
          const filterData = {};
          fields.forEach(f => { const value=rec[f.key]; filterData[f.key]=f.type==="ref"?(value?Store.labelFor(f.ref,value):""):String(value===null||value===undefined?"":value); });
          const nameField = fields.find(f => f.key === "name" || f.key === "title");
          const nameValue = nameField ? rec[nameField.key] : (type === "members" ? Store.labelFor("contacts", rec.contactId) : (cols[0] ? (cols[0].type === "ref" ? Store.labelFor(cols[0].ref, rec[cols[0].key]) : rec[cols[0].key]) : ""));
          const dateData=fields.filter(f=>f.type==="date").map(f=>' data-sort-'+esc(f.key.replace(/[A-Z]/g,m=>"-"+m.toLowerCase()))+'="'+esc(rec[f.key]||"")+'"').join("");
          return '<tr class="filter-row" data-search="' + esc(search) + '" data-filters="' + esc(JSON.stringify(filterData)) + '" data-sort-name="' + esc(String(nameValue).toLocaleLowerCase("it")) + '"' + dateData + '>' +
            cols.map((f, i) => "<td>" + cellHTML(f, rec, i === 0) + "</td>").join("") +
            (canNew || Store.canEdit() ? '<td class="row-actions">' +
              '<button class="btn btn-small" data-action="edit" data-type="' + esc(type) + '" data-id="' + esc(rec.id) + '">Modifica</button>' +
              (type === "documents"
                ? (Store.canAdmin() ? '<button class="btn btn-small btn-danger document-trash-btn" data-action="del" data-type="documents" data-id="' + esc(rec.id) + '" aria-label="Elimina documento ' + esc(rec.name || rec.fileName || "") + '" title="Elimina documento"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></button>' : '')
                : '<button class="btn btn-small btn-danger" data-action="del" data-type="' + esc(type) + '" data-id="' + esc(rec.id) + '">Elimina</button>') +
              '</td>' : "") +
            "</tr>";
        }).join("") + "</tbody></table></div>";
    }
    const controls = rows.length ? listControlsHTML(type, fields, rows) : "";
    setView(pageHead(s.plural, s.intro, actions) +
      '<div class="panel"><div class="panel-head"><h2>' + esc(s.plural) + '</h2><div class="head-actions"><span class="small muted" id="filter-count">' + rows.length + ' elementi</span></div></div>' +
      controls + (table.startsWith('<div class="table-wrap">') ? table.replace('<div class="table-wrap">','<div class="table-wrap entity-list-table">') : table) + "</div>");
    applyListControls();
  }

  /* ---------------- Dettaglio ---------------- */
  function valueHTML(field, rec) {
    const v = rec[field.key];
    if (v === "" || v === null || v === undefined || (Array.isArray(v) && !v.length)) return '<span class="muted">—</span>';
    if (field.type === "ref") return '<a href="' + hashPart(itemHref(field.ref, v)) + '">' + esc(Store.labelFor(field.ref, v)) + "</a>";
    if (field.type === "multi-ref") return v.map((id) => '<a class="chip" href="' + hashPart(itemHref(field.ref, id)) + '">' + esc(Store.labelFor(field.ref, id)) + "</a>").join("");
    if (field.type === "checkbox") return v ? "Sì" : "No";
    if (field.type === "currency") return Store.fmtMoney(v);
    if (field.type === "percent") return Store.fmtNum(v) + " %";
    if (field.type === "date") return Store.fmtDate(v);
    if (field.type === "select") return esc(String(v));
    if (field.type === "file") return rec.storagePath ? '<button class="btn btn-small" data-action="download-document" data-path="' + esc(rec.storagePath) + '">' + esc(rec.fileName || "Scarica il file") + '</button>' : '<span class="muted">Nessun file allegato</span>';
    return esc(String(v)).replace(/\n/g, "<br>");
  }

  function renderDetail(type, id) {
    const s = S[type];
    const rec = Store.find(type, id);
    if (!s || !rec) { setView(pageHead("Scheda non trovata", "", "", '<a href="#/">Torna al cruscotto</a>')); return; }
    const fields = Store.visibleFields(type).filter((f) => f.type !== "hidden");
    const back = '<a href="' + hashPart(listHref(type)) + '">← Torna a ' + esc(s.plural) + "</a>";
    const actions = (Store.canEdit() ?
      (type === "opportunities" && !rec.projectId && rec.status !== "Trasformata in progetto" && rec.status !== "Trasformata" ? '<button class="btn btn-primary" data-action="transform-development" data-id="' + esc(id) + '">Trasforma in progetto / collaborazione</button>' : '') +
      '<button class="btn" data-action="edit" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Modifica</button>' +
      '<button class="btn" data-action="addlink" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Collega a…</button>' +
      '<button class="btn" data-action="adddoc" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Aggiungi documento</button>' +
      (Store.canAdmin() ? '<button class="btn btn-danger" data-action="del" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Elimina</button>' : '') : "");

    const detail = '<section class="panel"><div class="panel-head"><h2>Dati della scheda</h2></div><div class="panel-body"><div class="detail-grid">' +
      fields.map((f) => '<div class="detail-field ' + (f.full ? "full" : "") + '" style="' + (f.full ? "grid-column:1/-1" : "") + '"><div class="k">' + esc(f.label) + '</div><div class="v">' + valueHTML(f, rec) + "</div></div>").join("") +
      "</div></div></section>";

    let extra = "";
    if (type === "members" && Store.canFinance()) {
      const q = Store.quoteStatus(id);
      extra += '<section class="panel"><div class="panel-head"><h2>Regolarità amministrativa</h2><div class="head-actions">' +
        '<button class="btn btn-small" data-action="quote-new" data-id="' + esc(id) + '">+ Registra versamento</button></div></div>' +
        (q.rows.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Anno</th><th>Tipo</th><th>Stato</th><th>Dovuto</th><th>Versato</th><th>Scadenza</th><th>Ricevuta</th></tr></thead><tbody>' +
          q.rows.map((p) => '<tr><td>' + esc(p.year || "—") + '</td><td>' + esc(p.type || "") + '</td><td>' + statusBadge(p.paymentStatus || "Da verificare") + '</td><td class="mono">' + (p.amountDue===null||p.amountDue===undefined?"Da verificare":Store.fmtMoney(p.amountDue)) + '</td><td class="mono">' + Store.fmtMoney(p.amountPaid) +
            '</td><td>' + Store.fmtDate(p.dueDate) + " " + (["In attesa","Parzialmente pagata"].includes(p.paymentStatus) && Store.daysUntil(p.dueDate) !== null && Store.daysUntil(p.dueDate) < 0 && p.amountPaid < p.amountDue ? '<span class="badge bad">in ritardo</span>' : "") +
            '</td><td><a href="' + hashPart(itemHref("payments", p.id)) + '">' + esc(p.receipt || "dettaglio") + "</a></td></tr>").join("") +
          '</tbody></table></div><div class="panel-body small">Saldo verificato: <strong>' + Store.fmtMoney(q.balance) + "</strong> · da verificare: " + Store.fmtMoney(q.unknown) + " · rate aperte: " + q.open.length + "</div>"
          : '<div class="empty small">Nessuna quota registrata per questo socio.</div>') + "</section>";
    }

    // Quadro sintetico del coinvolgimento del socio: usa esclusivamente
    // collegamenti espliciti già presenti nei dati, senza dedurre partecipazioni.
    if (type === "members") {
      const engagementYear = new Date().getFullYear();
      const engagement = memberEngagementSummary(id, engagementYear);
      const contactId = rec.contactId;
      const events = Store.list("events").filter((e) =>
        (Array.isArray(e.members) && e.members.includes(id)) ||
        (contactId && Array.isArray(e.participants) && e.participants.includes(contactId))
      ).sort((a, b) => String(b.dateStart || "").localeCompare(String(a.dateStart || "")));
      const activities = Store.activitiesFor("members", id);
      const sharedActivities = Store.list("activities").filter((a) => a.proposedByMemberId === id)
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      const linked = Store.related("members", id);
      const opportunities = linked.filter((r) => r.type === "opportunities");
      const projects = linked.filter((r) => r.type === "projects");
      const results = linked.filter((r) => r.type === "results");
      const linkedRows = (items) => items.length
        ? '<ul class="member-linked-list">' + items.map((r) => '<li><a href="' + hashPart(itemHref(r.type, r.id)) + '">' + esc(r.label) + '</a></li>').join("") + '</ul>'
        : '<span class="muted">Nessun collegamento registrato</span>';
      extra += '<section class="panel"><div class="panel-head"><h2>Engagement · ' + engagementYear + '</h2><span class="badge">' + engagement.records.length + ' attività collegate</span></div><div class="panel-body">' +
        '<div class="cards">' +
        '<div class="card"><div class="label">Partecipazioni esplicite</div><div class="value">' + engagement.participation.length + '</div></div>' +
        '<div class="card"><div class="label">Contributi espliciti</div><div class="value">' + engagement.contributions.length + '</div></div>' +
        '</div><p class="small muted">Riepilogo basato sui collegamenti espliciti registrati. Non viene attribuito un punteggio percentuale perché non è ancora definita una regola di calcolo condivisa. I collegamenti generici sono mostrati separatamente.</p>' +
        '<div class="cards">' +
        '<div class="card"><div class="label">Eventi collegati</div><div class="value">' + events.length + '</div></div>' +
        '<div class="card"><div class="label">Attività registrate</div><div class="value">' + activities.length + '</div></div>' +
        '<div class="card"><div class="label">Sviluppi collegati</div><div class="value">' + opportunities.length + '</div></div>' +
        '<div class="card"><div class="label">Progetti collegati</div><div class="value">' + projects.length + '</div></div>' +
        '</div>' +
        '<div class="detail-grid member-contribution-grid">' +
        '<div class="detail-field full"><div class="k">Eventi e partecipazioni</div><div class="v">' + (events.length ? events.map((e) => '<a class="chip" href="' + hashPart(itemHref("events", e.id)) + '">' + esc(e.title) + (e.dateStart ? ' · ' + Store.fmtDate(e.dateStart) : '') + '</a>').join("") : '<span class="muted">Nessuna partecipazione esplicitamente collegata</span>') + '</div></div>' +
        '<div class="detail-field full"><div class="k">Interazioni e attività</div><div class="v">' + (activities.length ? '<div class="timeline">' + activities.map((a) => '<div class="timeline-item"><div class="t-date">' + Store.fmtDate(a.date) + ' · ' + esc(a.type || '') + '</div><div class="t-title"><a href="' + hashPart(itemHref("activities", a.id)) + '">' + esc(a.title) + '</a></div>' + (a.description ? '<div class="small">' + esc(a.description.slice(0, 180)) + '</div>' : '') + '</div>').join("") + '</div>' : '<span class="muted">Nessuna attività collegata</span>') + '</div></div>' +
        '<div class="detail-field"><div class="k">Sviluppi</div><div class="v">' + linkedRows(opportunities) + '</div></div>' +
        '<div class="detail-field"><div class="k">Progetti e collaborazioni</div><div class="v">' + linkedRows(projects) + '</div></div>' +
        '<div class="detail-field full"><div class="k">Risultati collegati esplicitamente</div><div class="v">' + linkedRows(results) + '</div></div>' +
        '<div class="detail-field full"><div class="k">Contributi e opportunità condivise dal socio</div><div class="v">' +
        (sharedActivities.length ? '<div class="timeline">' + sharedActivities.map((a) => '<div class="timeline-item"><div class="t-date">' + Store.fmtDate(a.date) + ' · ' + esc(a.contributionType || "Contributo segnalato") + '</div><div class="t-title"><a href="' + hashPart(itemHref("activities", a.id)) + '">' + esc(a.title) + '</a></div>' + (a.description ? '<div class="small">' + esc(a.description.slice(0, 180)) + '</div>' : '') + '<div class="small muted">Persone: ' + esc((a.people || []).map((x) => Store.labelFor("contacts", x)).join(", ") || "—") + ' · Organizzazioni: ' + esc((a.orgs || []).map((x) => Store.labelFor("contacts", x)).join(", ") || "—") + '</div></div>').join("") + '</div>' : '<span class="muted">Nessun contributo o opportunità condivisa registrato/a da questo socio.</span>') +
        '</div></div>' +
        '<div class="detail-grid member-contribution-grid"><div class="detail-field"><div class="k">Attività conteggiate nella partecipazione</div><div class="v">' + (engagement.participation.length ? '<ul class="member-linked-list">' + engagement.participation.map((x) => '<li>' + esc(Store.fmtDate(x.date)) + ' · ' + esc(x.title) + ' — ' + x.points + ' pt</li>').join('') + '</ul>' : '<span class="muted">Nessuna attività classificata</span>') + '</div></div><div class="detail-field"><div class="k">Contributi conteggiati</div><div class="v">' + (engagement.contributions.length ? '<ul class="member-linked-list">' + engagement.contributions.map((x) => '<li>' + esc(Store.fmtDate(x.date)) + ' · ' + esc(x.title) + ' — ' + x.points + ' pt (' + esc(x.reason) + ')</li>').join('') + '</ul>' : '<span class="muted">Nessun contributo classificato</span>') + '</div></div>' +
        (engagement.unclassified.length ? '<div class="detail-field full"><div class="k">Collegamenti generici non classificati</div><div class="v">' + engagement.unclassified.map((x) => '<span class="chip">' + esc(Store.fmtDate(x.date)) + ' · ' + esc(x.title) + '</span>').join(' ') + '</div></div>' : '') + '</div>' +
        '</div><p class="small muted">I conteggi includono soltanto partecipazioni e contributi esplicitamente classificati. I contributi condivisi sono distinti dalla semplice partecipazione e richiedono l’indicazione esplicita del socio.</p>' +
        '</div></section>';
    }

    const rel = Store.related(type, id);
    extra += '<section class="panel"><div class="panel-head"><h2>Schede collegate</h2>' +
      (Store.canEdit() ? '<div class="head-actions"><button class="btn btn-small" data-action="addlink" data-type="' + esc(type) + '" data-id="' + esc(id) + '">+ Nuovo collegamento</button></div>' : "") +
      "</div>" + (rel.length ? '<div class="panel-body">' + rel.map((r) => '<a class="chip" href="' + hashPart(itemHref(r.type, r.id)) + '">' +
        esc(S[r.type] ? S[r.type].title : r.type) + ": " + esc(r.label) + (r.via ? ' <span class="muted small"> · ' + esc(r.via) + "</span>" : "") + "</a>").join("") + "</div>"
        : '<div class="empty small">Nessun collegamento. Usa “Collega a…” per unire questa scheda a sviluppi, progetti, eventi o risultati.</div>') + "</section>";

    const docs = Store.list("documents").filter((d) => (d.linkedType === type && d.linkedId === id) || rel.some((r) => r.type === "documents" && r.id === d.id));
    extra += '<section class="panel"><div class="panel-head"><h2>Documenti</h2></div>' + (docs.length ?
      '<div class="table-wrap"><table class="table"><thead><tr><th>Documento</th><th>Tipo</th><th>Data</th><th>Accesso</th>' + (Store.canAdmin() ? '<th></th>' : '') + '</tr></thead><tbody>' +
      docs.map((d) => '<tr><td><a href="' + hashPart(itemHref("documents", d.id)) + '">' + esc(d.name || d.fileName || "Documento") + "</a></td><td>" + esc(d.type || "") +
        '</td><td>' + Store.fmtDate(d.uploadDate) + "</td><td>" + esc(d.access || "") + (Store.canAdmin() ? '</td><td class="row-actions"><button class="btn btn-small btn-danger document-trash-btn" data-action="del" data-type="documents" data-id="' + esc(d.id) + '" aria-label="Elimina documento ' + esc(d.name || d.fileName || "") + '" title="Elimina documento"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></button></td>' : '</td>') + "</tr>").join("") + "</tbody></table></div>"
      : '<div class="empty small">Nessun documento associato a questa scheda.</div>') + "</section>";

    const acts = Store.activitiesFor(type, id);
    extra += '<section class="panel"><div class="panel-head"><h2>Storico delle relazioni e delle attività</h2></div><div class="panel-body">' +
      (acts.length ? '<div class="timeline">' + acts.map((a) => '<div class="timeline-item"><div class="t-date">' + Store.fmtDate(a.date) + " · " + esc(a.type || "") +
        '</div><div class="t-title"><a href="' + hashPart(itemHref("activities", a.id)) + '">' + esc(a.title) + "</a></div>" +
        '<div class="small">' + esc((a.description || "").slice(0, 240)) + "</div>" +
        (a.nextStep ? '<div class="small"><strong>Prossimo passo:</strong> ' + esc(a.nextStep) + " " + (a.dueDate ? "(" + Store.fmtDate(a.dueDate) + ")" : "") + "</div>" : "") +
        "</div>").join("") + "</div>" : '<div class="empty small">Ancora nessuna attività collegata a questa scheda.</div>') + "</div></section>";

    setView(pageHead(String(rec.name || rec.title || s.title), s.title + " · scheda completa", actions, back) + detail + extra);
  }

  /* ---------------- Ricerca ---------------- */
  function renderSearch() {
    const groups = Store.searchAll(globalTerm);
    const total = groups.reduce((a, g) => a + g.rows.length, 0);
    const body = !globalTerm
      ? '<div class="empty"><strong>Scrivi qualcosa nella ricerca in alto</strong>Cerca nomi, email, titoli, note: troverai tutte le schede collegate.</div>'
      : !total
        ? '<div class="empty"><strong>Nessun risultato</strong>Prova con un’altra parola.</div>'
        : groups.map((g) => '<section class="panel"><div class="panel-head"><h2>' + esc(S[g.type] ? S[g.type].plural : g.type) + " (" + g.rows.length + ")</h2></div>" +
          '<div class="table-wrap"><table class="table"><tbody>' + g.rows.map((r) => '<tr><td><a href="' + hashPart(itemHref(g.type, r.id)) + '">' +
            esc(r.name || r.title || r.id) + "</a></td><td class=\"small muted\">" + esc((r.description || r.notes || "").slice(0, 110)) + "</td></tr>").join("") +
          "</tbody></table></div></section>").join("");
    setView(pageHead("Ricerca", globalTerm ? total + " risultati per “" + globalTerm + "”" : "Cerca in tutte le schede", "") + body);
  }

  /* ---------------- Form ---------------- */
  function captureFormData(form) {
    const data = {};
    if (!form) return data;
    Store.visibleFields(form.dataset.type).forEach(function (f) {
      if (f.type === "checkbox") { const el = form.querySelector('[name="' + f.key + '"]'); data[f.key] = !!(el && el.checked); return; }
      if (f.type === "multi-ref") { data[f.key] = Array.prototype.map.call(form.querySelectorAll('[data-multi="' + f.key + '"]:checked'), (x) => x.value); return; }
      const el = form.querySelector('[name="' + f.key + '"]');
      if (!el) return;
      data[f.key] = (f.type === "number" || f.type === "currency" || f.type === "percent") ? (el.value === "" ? 0 : Number(el.value)) : el.value;
    });
    return data;
  }
  function quickCreateButton(field, mode) {
    if (!Store.canEdit() || !field.ref) return "";
    return '<button type="button" class="btn btn-small" data-action="quick-create-ref" data-ref="' + esc(field.ref) + '" data-field="' + esc(field.key) + '" data-mode="' + mode + '" data-filter="' + esc(field.refFilter || '') + '">+ Crea nuova scheda</button>';
  }
  function quickCreateDynamicButton(field, sourceKey) {
    if (!Store.canEdit()) return "";
    return '<button type="button" class="btn btn-small" data-action="quick-create-ref" data-ref="__dynamic__" data-source="' + esc(sourceKey) + '" data-field="' + esc(field.key) + '" data-mode="single">+ Crea nuova scheda</button>';
  }
  function multiHTML(field, value) {
    const opts = Store.refOptions(field.ref, field.refFilter);
    const arr = Array.isArray(value) ? value : [];
    const selected = opts.filter((o) => arr.indexOf(o.v) >= 0);
    const chips = selected.map((o) =>
      '<span class="multi-chip" data-chip="' + esc(field.key) + '">' + esc(o.l) +
      '<button type="button" class="multi-chip-remove" data-action="multi-remove" data-field="' + esc(field.key) +
      '" data-value="' + esc(o.v) + '" aria-label="Rimuovi ' + esc(o.l) + '">×</button></span>').join("");
    const options = opts.map((o) =>
      '<label class="multi-option" data-multi-option="' + esc(field.key) + '" data-search="' + esc(o.l.toLocaleLowerCase("it")) + '">' +
      '<input type="checkbox" data-multi="' + esc(field.key) + '" value="' + esc(o.v) + '"' +
      (arr.indexOf(o.v) >= 0 ? " checked" : "") + '> <span>' + esc(o.l) + '</span></label>').join("");
    return '<div class="multi-select" data-multi-select="' + esc(field.key) + '">' +
      '<div class="multi-selected" data-multi-selected="' + esc(field.key) + '">' +
      (chips || '<span class="muted small">Nessuna selezione</span>') + '</div>' +
      '<input class="multi-search" type="search" data-multi-search="' + esc(field.key) +
      '" placeholder="Cerca e seleziona…" aria-label="Cerca tra le opzioni">' +
      '<div class="multi-options" data-multi-options="' + esc(field.key) + '">' +
      (options || '<span class="muted small">Nessun elemento disponibile.</span>') + '</div>' +
      '<div class="multi-count" data-multi-count="' + esc(field.key) + '">' + selected.length + ' selezionati su ' + opts.length + '</div>' +
      '</div><div class="field-actions">' + quickCreateButton(field, "multi") + '</div>';
  }
  function selectHTML(field, value, source) {
    let opts;
    if (field.ref) opts = Store.refOptions(field.ref, field.refFilter);
    else opts = Array.isArray(field.options) ? field.options.map(v=>({v,l:v})) : Store.getOptions(field.options);
    return '<select name="' + esc(field.key) + '"' + (source ? ' data-ref-source="' + esc(source) + '"' : "") + ">" +
      '<option value="">—</option>' + opts.map((o) => '<option value="' + esc(o.v) + '"' + (String(value || "") === String(o.v) ? " selected" : "") + ">" + esc(o.l) + "</option>").join("") + "</select>";
  }
  function startQuickCreate(refType, fieldKey, mode, filter, sourceKey) {
    const parent = document.getElementById("entity-form");
    if (!parent) return;
    if (refType === "__dynamic__") {
      const sourceSelect = sourceKey ? parent.querySelector('[name="' + sourceKey + '"]') : null;
      refType = sourceSelect ? sourceSelect.value : "";
      if (!refType || !S[refType]) { toast("Seleziona prima la sezione da collegare.", "err"); return; }
    }
    const parentType = parent.dataset.type;
    const parentId = parent.dataset.id || "";
    const parentData = captureFormData(parent);
    const prefill = {};
    if (refType === "contacts" && filter) prefill.kind = filter;
    quickCreateStack.push({ parentType: parentType, parentId: parentId, parentData: parentData, fieldKey: fieldKey, mode: mode, refType: refType });
    openForm(refType, null, prefill);
  }
  function showTransformDialog(id) {
    const rec = Store.find("opportunities", id);
    if (!rec) return;
    document.getElementById("modal-root").innerHTML =
      '<div class="modal-backdrop" data-action="close-modal"><div class="modal slim" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>Trasforma sviluppo</h2><button class="x" data-action="close-modal" aria-label="Chiudi">×</button></div>' +
      '<div class="modal-body"><p>Lo sviluppo diventerà una nuova scheda in “Progetti e collaborazioni”. I dati già disponibili saranno trasferiti e lo sviluppo resterà nello storico.</p>' +
      '<div class="field"><label for="transform-kind">Cosa vuoi creare?</label><select id="transform-kind"><option value="Progetto">Progetto</option><option value="Collaborazione">Collaborazione</option></select></div></div>' +
      '<div class="modal-foot"><button class="btn" data-action="close-modal">Annulla</button><button class="btn btn-primary" data-action="confirm-transform" data-id="' + esc(id) + '">Crea scheda</button></div></div></div>';
  }
  function transformDevelopment(id, kind) {
    const source = Store.find("opportunities", id);
    if (!source || source.projectId) return;
    const project = Store.create("projects", {
      kind: kind || "Progetto", title: source.title || "", description: source.description || "",
      proposalDate: source.proposalDate || "", proponent: source.proponent || "",
      objectives: source.outcome || "", subjects: [].concat(source.people || [], source.orgs || []).filter(Boolean),
      status: "In avvio", progress: 0, opportunityId: source.id, startDate: "", endDate: "",
      activitiesText: "", responsibilities: source.referent || "", referent: source.referent || "",
      callId: source.callId || "", eventId: source.eventId || "", notes: [source.origin ? "Origine: " + source.origin : "", source.notes || ""].filter(Boolean).join("\n")
    });
    Store.update("opportunities", id, { status: "Trasformata", projectId: project.id });
    Store.save();
    closeModal(); location.hash = itemHref("projects", project.id); render();
    toast("Scheda creata. Lo sviluppo originario è conservato e collegato.", "ok");
  }


  function fieldHTML(field, rec, type) {
    const v = rec[field.key];
    const id = "f_" + field.key;
    let control;
    switch (field.type) {
      case "fixed-ref": {
        const sourceType = rec.fromType || "";
        const sourceLabel = S[sourceType] ? S[sourceType].title : sourceType;
        const recordLabel = sourceType && v ? Store.labelFor(sourceType, v) : "";
        control = '<input type="hidden" name="' + esc(field.key) + '" value="' + esc(v || "") + '"><div class="fixed-ref-value"><strong>' + esc(sourceLabel) + '</strong><span>' + esc(recordLabel || "Scheda non disponibile") + '</span></div>';
        break;
      }
      case "hidden": control = '<input type="hidden" name="' + esc(field.key) + '" value="' + esc(v || "") + '">'; break;
      case "file": control = '<input type="file" data-file-input="1" aria-label="' + esc(field.label) + '"' + (field.key === "fileName" && type === "documents" && !rec.id ? " multiple" : "") + '>' +
        '<input type="text" name="fileName" value="' + esc(rec.fileName || "") + '" placeholder="Nome del documento (facoltativo)">' +
        (type === "documents" ? '<div class="small muted">Puoi selezionare più file. Massimo 10 MB per ciascun documento.</div>' : ""); break;
      case "ref-dynamic": {
        const src = { linkedId: "linkedType", fromId: "fromType", toId: "toType" }[field.key] || "";
        control = '<div class="ref-control">' + selectHTML(Object.assign({}, field, { ref: rec[src] || "" }), v, src) + quickCreateDynamicButton(field, src) + '</div>';
        break;
      }
      case "ref": control = '<div class="ref-control">' + selectHTML(field, v) + quickCreateButton(field, "single") + '</div>'; break;
      case "select": control = selectHTML(field, v); break;
      case "multi-ref": control = multiHTML(field, v); break;
      case "checkbox": control = '<label class="check-line"><input type="checkbox" name="' + esc(field.key) + '"' + (v ? " checked" : "") + "> Sì</label>"; break;
      case "textarea": control = '<textarea name="' + esc(field.key) + '" rows="3">' + esc(v || "") + "</textarea>"; break;
      case "date": control = '<input type="date" name="' + esc(field.key) + '" value="' + esc(v || "") + '">'; break;
      case "currency": case "number": case "percent": control = '<input type="number" step="any" name="' + esc(field.key) + '" value="' + esc(v === undefined || v === null ? "" : v) + '">'; break;
      case "email": control = '<input type="email" name="' + esc(field.key) + '" value="' + esc(v || "") + '">'; break;
      case "password": control = '<input type="password" name="' + esc(field.key) + '" autocomplete="new-password">'; break;
      default: control = '<input type="text" name="' + esc(field.key) + '" value="' + esc(v || "") + '">';
    }
    if (field.type === "hidden") return control;
    return '<div class="field ' + (field.full ? "full" : "") + '"><label for="' + id + '">' + esc(field.label) +
      (field.required ? ' <span class="req">*</span>' : "") + "</label>" + control + "</div>";
  }
  function refreshDynamicSelects() {
    const form = document.getElementById("entity-form");
    if (!form) return;
    form.querySelectorAll("select[data-ref-source]").forEach(function (sel) {
      const src = form.querySelector('[name="' + sel.dataset.refSource + '"]');
      const current = sel.value;
      const type = src ? src.value : "";
      const opts = type ? Store.refOptions(type) : [];
      sel.innerHTML = '<option value="">—</option>' + opts.map((o) =>
        '<option value="' + esc(o.v) + '"' + (current === o.v ? " selected" : "") + ">" + esc(o.l) + "</option>").join("");
    });
  }
  function openForm(type, id, prefill) {
    const s = S[type];
    if (!s) return;
    if (type === "users" ? !Store.canAdmin() : !Store.canEdit()) { toast("Non hai il permesso per modificare i dati.", "err"); return; }
    const rec = id ? Object.assign({}, Store.find(type, id) || {}, prefill || {}) : Object.assign({}, prefill || {});
    const sourceLocked = type === "links" && !id && !!(prefill && prefill.fromType && prefill.fromId);
    const fields = Store.visibleFields(type).map((f) => {
      if (sourceLocked && f.key === "fromType") return Object.assign({}, f, { type: "hidden" });
      if (sourceLocked && f.key === "fromId") return Object.assign({}, f, { label: "Scheda di partenza", type: "fixed-ref", full: true });
      return f;
    });
    const title = (id ? "Modifica " : "Nuovo/a ") + s.title;
    document.getElementById("modal-root").innerHTML =
      '<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true">' +
        '<div class="modal-head"><h2>' + esc(title) + "</h2><button class=\"x\" data-action=\"close-modal\" aria-label=\"Chiudi\">×</button></div>" +
        '<form id="entity-form" data-type="' + esc(type) + '" data-id="' + esc(id || "") + '">' +
          '<div class="modal-body"><p id="form-error" class="form-error" style="display:none"></p>' +
            (sourceLocked ? '<p class="small muted">La scheda di partenza è già selezionata. Scegli soltanto la scheda da collegare.</p>' : '') +
            '<div class="form-grid">' + fields.map((f) => fieldHTML(f, rec, type)).join("") + "</div></div>" +
          '<div class="modal-foot"><button type="button" class="btn" data-action="close-modal">Annulla</button>' +
            '<button type="submit" class="btn btn-primary">Salva</button></div>' +
        "</form></div></div>";
    refreshDynamicSelects();
    const first = document.querySelector("#entity-form input:not([type=hidden]):not([type=file]), #entity-form select, #entity-form textarea");
    if (first) first.focus();
  }
  function routeFromHref(href) {
    if (!href || href.charAt(0) !== "#") return null;
    const h = href.replace(/^#\/?/, "");
    const p = h.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
    if (!p.length) return { view: "dashboard" };
    if (p[0] === "list" && p[1]) return { view: "list", type: p[1] };
    if (p[0] === "item" && p[1] && p[2]) return { view: "item", type: p[1], id: p.slice(2).join("/") };
    if (p[0] === "reports") return { view: "reports", id: p[1] || null };
    if (p[0] === "users") return { view: "users" };
    if (p[0] === "audit") return { view: "audit" };
    if (p[0] === "settings") return { view: "settings" };
    if (p[0] === "search") return { view: "search" };
    return null;
  }
  function renderRouteIntoView(target) {
    switch (target.view) {
      case "list": if (!Store.canSee(target.type)) return false; renderList(target.type); break;
      case "item": if (!Store.canSee(target.type)) return false; renderDetail(target.type, target.id); break;
      case "reports": renderReports(target.id); break;
      case "users": if (!Store.canAdmin()) return false; renderList("users"); break;
      case "audit": if (!Store.canAdmin()) return false; renderAudit(); break;
      case "settings": if (!Store.canAdmin()) return false; renderSettings(); break;
      case "search": renderSearch(); break;
      default: renderDashboard();
    }
    return true;
  }
  function openRouteModal(href) {
    const target = routeFromHref(href);
    const view = document.getElementById("view");
    const root = document.getElementById("modal-root");
    if (!target || !view || !root) return false;
    const currentView = view.innerHTML;
    const currentModal = root.innerHTML;
    try {
      if (!renderRouteIntoView(target)) { view.innerHTML = currentView; return false; }
      const rendered = view.innerHTML;
      view.innerHTML = currentView;
      const parsed = document.createElement("div");
      parsed.innerHTML = rendered;
      const heading = parsed.querySelector(".page-head h1");
      const title = heading ? heading.textContent : (target.view === "item" && S[target.type] ? S[target.type].title : target.view === "list" && S[target.type] ? S[target.type].plural : "Approfondimento");
      const content = parsed.querySelector("#view") || parsed;
      const body = content.innerHTML;
      if (currentModal) routeModalStack.push(currentModal);
      root.innerHTML = '<div class="modal-backdrop report-detail-backdrop" data-action="close-modal"><div class="modal report-detail-modal route-detail-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="x" data-action="close-modal" aria-label="Chiudi">×</button></div>' +
        '<div class="modal-body report-detail-body route-detail-body">' + body + '</div></div></div>';
      const modal = root.querySelector(".report-detail-body");
      if (modal) modal.scrollTop = 0;
      return true;
    } catch (err) {
      view.innerHTML = currentView;
      root.innerHTML = currentModal;
      toast("Non è stato possibile aprire la sezione richiesta.", "err");
      return false;
    }
  }
  function openReportDetailModal(type, id) { return openRouteModal(itemHref(type, id)); }
  function closeModal() {
    const root = document.getElementById("modal-root");
    if (routeModalStack.length) root.innerHTML = routeModalStack.pop();
    else { root.innerHTML = ""; routeModalStack.length = 0; }
    pendingConfirm = null;
  }
  async function saveForm() {
    const form = document.getElementById("entity-form");
    if (!form) return;
    const type = form.dataset.type, id = form.dataset.id;
    const data = {};
    data.customFields = {};
    Store.visibleFields(type).forEach(function (f) {
      let value;
      if (f.type === "checkbox") { const el = form.querySelector('[name="' + f.key + '"]'); value = !!(el && el.checked); }
      else if (f.type === "multi-ref") value = Array.prototype.map.call(form.querySelectorAll('[data-multi="' + f.key + '"]:checked'), (x) => x.value);
      else {
        const el = form.querySelector('[name="' + f.key + '"]');
        if (!el) return;
        if (f.type === "file") { const fn = form.querySelector('[name="fileName"]'); if (fn) data.fileName = fn.value; return; }
        if (f.type === "number" || f.type === "currency" || f.type === "percent") value = el.value === "" ? null : Number(el.value);
        else if (f.type === "select") value = el.value === "" ? null : el.value;
        else value = el.value;
      }
      data[f.key] = value;
      if (f.custom) data.customFields[f.key] = value;
    });
    if (!Object.keys(data.customFields).length) delete data.customFields;
    if (type === "users") {
      // Le password non si gestiscono dal CRM: gli utenti si gestiscono con inviti dal pannello Supabase
      delete data.password;
      delete data.passwordHash;
    }
    const missing = Store.visibleFields(type).filter((f) => f.required && !data[f.key]);
    if (missing.length) {
      const err = document.getElementById("form-error");
      err.style.display = "block";
      err.textContent = "Compila i campi obbligatori: " + missing.map((f) => f.label).join(", ");
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = "Salvataggio…"; }
    let uploadedStoragePath = null;
    try {
      // Archivio documentale: ogni file selezionato diventa una scheda documento autonoma.
      const fileInput = form.querySelector('[data-file-input]');
      const selectedFiles = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
      if (type === "documents" && selectedFiles.length && !id) {
        const maxFileSize = 10 * 1024 * 1024;
        const tooLarge = selectedFiles.find(file => file.size > maxFileSize);
        if (tooLarge) throw new Error("Il file " + tooLarge.name + " supera il limite di 10 MB.");
        const uploadedFiles = [];
        const createdRecords = [];
        try {
          for (const file of selectedFiles) {
            const uploaded = await Api.uploadFile(file, {
              linkedType: data.linkedType || null,
              linkedId: data.linkedId || null
            });
            uploadedFiles.push(uploaded);
          }
          for (const uploaded of uploadedFiles) {
            const documentData = Object.assign({}, data, {
              name: selectedFiles.length === 1 && data.name ? data.name : uploaded.file_name,
              fileName: uploaded.file_name,
              fileSize: uploaded.file_size,
              fileType: uploaded.file_type,
              storagePath: uploaded.storage_path,
              storageBucket: uploaded.storage_bucket
            });
            delete documentData.customFields;
            const savedDocument = await Store.create("documents", documentData);
            createdRecords.push(savedDocument);
          }
        } catch (uploadError) {
          for (const record of createdRecords) {
            try { await Store.remove("documents", record.id); } catch (_) {}
          }
          for (const uploaded of uploadedFiles) {
            try { await Api.deleteFile(uploaded.storage_path); } catch (_) {}
          }
          throw uploadError;
        }
        closeModal();
        render();
        toast(selectedFiles.length + (selectedFiles.length === 1 ? " documento caricato." : " documenti caricati."), "ok");
        return;
      }
      // In modifica è possibile sostituire l'allegato singolo senza perdere la scheda.
      if (type === "documents" && id && selectedFiles.length) {
        const file = selectedFiles[0];
        if (file.size > 10 * 1024 * 1024) throw new Error("Il file supera il limite di 10 MB.");
        const uploaded = await Api.uploadFile(file, { linkedType: data.linkedType || null, linkedId: data.linkedId || null });
        uploadedStoragePath = uploaded.storage_path;
        data.fileName = uploaded.file_name;
        data.fileSize = uploaded.file_size;
        data.fileType = uploaded.file_type;
        data.storagePath = uploaded.storage_path;
        data.storageBucket = uploaded.storage_bucket;
      }
      // Scrittura ASINCRONA: Store.create/update aggiornano la cache
      const saved = id ? await Store.update(type, id, data) : await Store.create(type, data);
      if (!Store.save() && Store.lastSaveError) toast(Store.lastSaveError, "err");
      const pendingQuickCreate = quickCreateStack.length ? quickCreateStack[quickCreateStack.length - 1] : null;
      const returnTo = pendingQuickCreate && pendingQuickCreate.refType === type ? quickCreateStack.pop() : null;
      closeModal();
      if (returnTo && saved) {
        const parentData = returnTo.parentData || {};
        if (returnTo.mode === "multi") {
          const values = Array.isArray(parentData[returnTo.fieldKey]) ? parentData[returnTo.fieldKey].slice() : [];
          if (!values.includes(saved.id)) values.push(saved.id);
          parentData[returnTo.fieldKey] = values;
        } else parentData[returnTo.fieldKey] = saved.id;
        openForm(returnTo.parentType, returnTo.parentId || null, parentData);
        toast("Nuova scheda creata e selezionata.", "ok");
      } else { render(); toast("Salvato correttamente.", "ok"); }
    } catch (err) {
      if (uploadedStoragePath) Api.deleteFile(uploadedStoragePath).catch(() => {});
      toast("Errore salvataggio: " + (err && err.message ? err.message : err), "err");
      if (btn) { btn.disabled = false; btn.textContent = "Salva"; }
      if (document.getElementById("form-error")) {
        const err = document.getElementById("form-error");
        err.style.display = "block";
        err.textContent = "Errore salvataggio: " + (err && err.message ? err.message : err);
      }
    }
  }
  function confirmBox(msg, cb) {
    pendingConfirm = cb;
    document.getElementById("modal-root").innerHTML =
      '<div class="modal-backdrop" data-action="close-modal"><div class="modal slim" role="dialog">' +
        '<div class="modal-head"><h2>Conferma</h2><button class="x" data-action="close-modal">×</button></div>' +
        '<div class="modal-body">' + esc(msg) + "</div>" +
        '<div class="modal-foot"><button class="btn" data-action="close-modal">Annulla</button>' +
        '<button class="btn btn-danger" data-action="confirm-yes">Conferma</button></div></div></div>';
  }

  /* ---------------- Report ---------------- */
  const reportPeriod = { mode: "year", year: new Date().getFullYear(), from: new Date().getFullYear() + "-01-01", to: new Date().getFullYear() + "-12-31" };
  function reportBounds() {
    if (reportPeriod.mode === "year") {
      const y = Number(reportPeriod.year) || new Date().getFullYear();
      return { from: y + "-01-01", to: y + "-12-31", label: "Anno solare " + y };
    }
    return { from: reportPeriod.from || "", to: reportPeriod.to || "", label: "Dal " + (reportPeriod.from ? Store.fmtDate(reportPeriod.from) : "—") + " al " + (reportPeriod.to ? Store.fmtDate(reportPeriod.to) : "—") };
  }
  // Sintesi trasparente dell'engagement: usa solo collegamenti espliciti già salvati.
  // Non attribuisce punteggi percentuali in assenza di una regola di calcolo condivisa.
  function memberEngagementSummary(memberId, year) {
    const bounds = year ? { from: Number(year) + "-01-01", to: Number(year) + "-12-31" } : null;
    const records = Store.list("activities").filter((a) => {
      if (bounds && !inReportPeriod(a.date, bounds)) return false;
      return (Array.isArray(a.participatingMembers) && a.participatingMembers.includes(memberId)) ||
        (Array.isArray(a.contributingMembers) && a.contributingMembers.includes(memberId)) ||
        a.proposedByMemberId === memberId ||
        (Array.isArray(a.members) && a.members.includes(memberId));
    });
    const participation = records.filter((a) => Array.isArray(a.participatingMembers) && a.participatingMembers.includes(memberId));
    const contributions = records.filter((a) =>
      (Array.isArray(a.contributingMembers) && a.contributingMembers.includes(memberId)) || a.proposedByMemberId === memberId
    );
    const classified = new Set(participation.concat(contributions).map((a) => a.id));
    const unclassified = records.filter((a) => Array.isArray(a.members) && a.members.includes(memberId) && !classified.has(a.id));
    return { records, participation, contributions, unclassified };
  }
  function inReportPeriod(value, bounds) {
    if (!value) return false;
    const d = String(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    return (!bounds.from || d >= bounds.from) && (!bounds.to || d <= bounds.to);
  }
  function overlapsReportPeriod(start, end, bounds) {
    const a = String(start || end || "").slice(0, 10);
    const b = String(end || start || "").slice(0, 10);
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return false;
    return (!bounds.to || a <= bounds.to) && (!bounds.from || b >= bounds.from);
  }
  function assembleaPeriodControls() {
    const bounds = reportBounds();
    return '<div class="panel" style="margin-bottom:16px"><div class="panel-head"><h2>Periodo di riferimento</h2></div><div class="panel-body" style="display:flex;gap:12px;align-items:end;flex-wrap:wrap">' +
      '<div class="field"><label for="report-period-mode">Modalità</label><select id="report-period-mode"><option value="year"' + (reportPeriod.mode === "year" ? " selected" : "") + '>Anno solare</option><option value="custom"' + (reportPeriod.mode === "custom" ? " selected" : "") + '>Periodo personalizzato</option></select></div>' +
      (reportPeriod.mode === "year" ? '<div class="field"><label for="report-period-year">Anno</label><input id="report-period-year" type="number" min="2000" max="2100" value="' + esc(reportPeriod.year) + '" style="max-width:130px"></div>' :
      '<div class="field"><label for="report-period-from">Data iniziale</label><input id="report-period-from" type="date" value="' + esc(reportPeriod.from) + '"></div><div class="field"><label for="report-period-to">Data finale</label><input id="report-period-to" type="date" value="' + esc(reportPeriod.to) + '"></div>') +
      '<span class="small muted">' + esc(bounds.label) + '</span></div></div>';
  }
  function assemblySection(title, intro, rows, headers) {
    return '<details open class="panel assembly-section"><summary class="panel-head assembly-summary"><span class="assembly-summary-copy"><strong>' + esc(title) + '</strong><span class="small muted">' + esc(intro) + '</span></span><span class="badge">' + rows.length + '</span></summary>' +
      (rows.length ? reportTable(headers, rows) : '<div class="empty small">Nessuna scheda con data utile nel periodo selezionato.</div>') + '</details>';
  }
  function assemblySummaryData() {
    const b = reportBounds();
    const members = Store.list("members");
    const activities = Store.list("activities").filter((a) => inReportPeriod(a.date, b));
    const events = Store.list("events").filter((e) => overlapsReportPeriod(e.dateStart, e.dateEnd, b));
    const developments = Store.list("opportunities").filter((o) => inReportPeriod(o.proposalDate || o.createdAt, b));
    const calls = Store.list("calls").filter((c) => inReportPeriod(c.createdAt, b));
    const projects = Store.list("projects").filter((p) => inReportPeriod(p.startDate || p.createdAt, b));
    const results = Store.list("results").filter((r) => overlapsReportPeriod(r.periodStart, r.periodEnd, b));
    const impact = results.reduce((sum, r) => sum + (Number(r.economicImpact) || 0), 0);
    const bars = [
      ["Interazioni e attività", activities.length], ["Eventi", events.length],
      ["Sviluppi", developments.length], ["Bandi", calls.length],
      ["Progetti e collaborazioni", projects.length], ["Risultati", results.length]
    ];
    const metrics = [
      ["Soci registrati · situazione attuale", members.length],
      ["Soci attivi · situazione attuale", members.filter((m) => m.status === "Attivo").length],
      ["Attività e interazioni", activities.length],
      ["Eventi", events.length],
      ["Sviluppi", developments.length],
      ["Bandi", calls.length],
      ["Progetti e collaborazioni", projects.length],
      ["Risultati documentati", results.length],
      ["Risultati generati direttamente", results.filter((r) => /direttamente|generato/i.test(r.attribution || "")).length],
      ["Risultati facilitati", results.filter((r) => /facilitato/i.test(r.attribution || "")).length],
      ["Risultati segnalati", results.filter((r) => /segnalato/i.test(r.attribution || "")).length],
      ["Ricaduta economica documentata (€)", Store.fmtNum(impact)]
    ];
    return { label: b.label, bars: bars, metrics: metrics };
  }
  function assemblyChartSVG(summary) {
    const width = 900, left = 250, right = 72, top = 18, rowH = 43;
    const plotW = width - left - right;
    const height = top + summary.bars.length * rowH + 42;
    const max = Math.max(1, ...summary.bars.map((x) => Number(x[1]) || 0));
    const tickMax = Math.max(1, Math.ceil(max / 4) * 4);
    const ticks = [0, 1, 2, 3, 4].map((n) => Math.round(tickMax * n / 4));
    let svg = '<svg class="assembly-chart-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Grafico a barre delle attività e dei risultati nel periodo">';
    ticks.forEach((v) => {
      const x = left + (v / tickMax) * plotW;
      svg += '<line x1="' + x + '" y1="' + (top - 4) + '" x2="' + x + '" y2="' + (height - 28) + '" class="chart-gridline" />';
      svg += '<text x="' + x + '" y="' + (height - 8) + '" text-anchor="middle" class="chart-tick">' + v + '</text>';
    });
    summary.bars.forEach((item, i) => {
      const y = top + i * rowH;
      const value = Number(item[1]) || 0;
      const barW = value ? Math.max(2, value / tickMax * plotW) : 0;
      svg += '<text x="' + (left - 12) + '" y="' + (y + 19) + '" text-anchor="end" class="chart-label">' + esc(item[0]) + '</text>';
      svg += '<rect x="' + left + '" y="' + (y + 4) + '" width="' + barW + '" height="22" rx="5" class="chart-bar" />';
      svg += '<text x="' + (left + barW + 9) + '" y="' + (y + 20) + '" class="chart-value">' + value + '</text>';
    });
    return svg + '</svg>';
  }
  function assemblySummaryHTML() {
    const summary = assemblySummaryData();
    const cards = [summary.metrics[0], summary.metrics[1], summary.metrics[7], summary.metrics[11]];
    return '<section class="panel assembly-overview"><div class="panel-head assembly-overview-head"><div><h2>Quadro generale</h2><span class="small muted">' + esc(summary.label) + ' · Dati registrati nel CRM</span></div>' +
      '<div class="head-actions"><button class="btn btn-small" data-action="export-assembly-summary">Esporta Excel (CSV)</button><button class="btn btn-small btn-primary" data-action="print-assembly-summary">Scarica PDF completo</button></div></div>' +
      '<div class="assembly-kpis">' + cards.map((x) => '<div class="assembly-kpi"><span>' + esc(x[0]) + '</span><strong>' + esc(x[1]) + '</strong></div>').join("") + '</div>' +
      '<div class="panel-body assembly-chart-wrap"><div class="assembly-chart-title">Attività e risultati nel periodo</div>' + assemblyChartSVG(summary) +
      '<p class="small muted assembly-method">I soci registrati e attivi sono una fotografia attuale; le altre voci sono conteggiate in base alle date registrate e al periodo selezionato. Le schede senza data utile non sono attribuite al periodo.</p></div></section>';
  }
  function engagementReportSection(members, year) {
    const rows = members.map((m) => {
      const summary = memberEngagementSummary(m.id, year);
      return { member: m, summary: summary, name: Store.labelFor("contacts", m.contactId) };
    });
    const unclassifiedTotal = rows.reduce((n, r) => n + r.summary.unclassified.length, 0);
    const htmlRows = rows.map((r) => '<tr class="filter-row" data-search="' + esc((r.name + " " + r.member.status).toLowerCase()) + '">' +
      '<td><a href="' + hashPart(itemHref("members", r.member.id)) + '">' + esc(r.name) + '</a></td>' +
      '<td>' + r.summary.participation.length + '</td>' +
      '<td>' + r.summary.contributions.length + '</td>' +
      '<td><strong>' + r.summary.records.length + '</strong></td>' +
      '<td>' + (r.summary.unclassified.length ? '<span class="badge warn">' + r.summary.unclassified.length + ' generici</span>' : '—') + '</td>' +
      '<td><a class="btn btn-small" href="' + hashPart(itemHref("members", r.member.id)) + '">Vedi attività</a></td></tr>').join("");
    return '<details open class="panel assembly-section engagement-report"><summary class="panel-head assembly-summary"><span class="assembly-summary-copy"><strong>Engagement dei soci · ' + year + '</strong><span class="small muted">Indicatore annuale: 50% partecipazione e 50% contributo. I record generici non classificati sono esclusi dal punteggio.</span></span><span class="badge">' + rows.length + ' soci</span></summary>' +
      '<div class="panel-body engagement-tools"><div class="small muted">' + unclassifiedTotal + ' collegamenti generici non classificati. I conteggi non sono punteggi percentuali e si basano solo sui collegamenti espliciti registrati.</div>' +
      '<div class="engagement-controls"><label class="engagement-search"><span class="small">Cerca un socio</span><input type="search" id="engagement-member-search" placeholder="Digita nome o cognome…" autocomplete="off"></label><button type="button" class="btn btn-small" data-action="engagement-show-all">Mostra elenco completo</button><span class="small muted" id="engagement-result-count">' + rows.length + ' soci</span></div></div>' +
      (rows.length ? '<div class="table-wrap engagement-table-wrap" id="engagement-table-wrap" hidden><table class="table"><thead><tr><th>Socio</th><th>Partecipazioni</th><th>Contributi</th><th>Attività collegate</th><th>Collegamenti generici</th><th>Dettaglio</th></tr></thead><tbody>' + htmlRows + '</tbody></table></div>' : '<div class="empty small">Nessun socio registrato.</div>') + '</details>';
  }
  function assemblyDetailsHTML() {
    const b = reportBounds();
    const activities = Store.list("activities").filter((a) => inReportPeriod(a.date, b));
    const members = Store.list("members");
    const memberRows = members.map((m) => [Store.labelFor("contacts", m.contactId), m.memberType || "", Store.fmtDate(m.joinDate), m.status || "", m.internalRole || ""]);
    const memberContributions = activities.filter((a) => !!a.proposedByMemberId);
    const events = Store.list("events").filter((e) => overlapsReportPeriod(e.dateStart, e.dateEnd, b));
    const developments = Store.list("opportunities").filter((o) => inReportPeriod(o.proposalDate || o.createdAt, b));
    const calls = Store.list("calls").filter((c) => inReportPeriod(c.createdAt, b));
    const projects = Store.list("projects").filter((p) => inReportPeriod(p.startDate || p.createdAt, b));
    const results = Store.list("results").filter((r) => overlapsReportPeriod(r.periodStart, r.periodEnd, b));
    const names = (ids, type) => (Array.isArray(ids) ? ids : []).map((id) => Store.labelFor(type || "contacts", id)).join(", ") || "—";
    const activityRows = activities.map((a) => [Store.fmtDate(a.date), a.type || "", a.title || "", names(a.people) + (a.orgs && a.orgs.length ? " · " + names(a.orgs) : "") + (a.members && a.members.length ? " · Soci: " + names(a.members, "members") : "") + (a.proposedByMemberId ? " · Proposto da: " + Store.labelFor("members", a.proposedByMemberId) : ""), a.description || ""]);
    const eventRows = events.map((e) => [Store.fmtDate(e.dateStart) + (e.dateEnd && e.dateEnd !== e.dateStart ? " – " + Store.fmtDate(e.dateEnd) : ""), e.title || "", e.place || "", names(e.participants) + (e.orgs && e.orgs.length ? " · " + names(e.orgs) : ""), e.outcomesText || e.proposalsText || ""]);
    const devRows = developments.map((o) => [Store.fmtDate(o.proposalDate || o.createdAt), o.title || "", o.proponent || "", names(o.people) + (o.orgs && o.orgs.length ? " · " + names(o.orgs) : ""), o.status || "", o.nextStep || ""]);
    const callRows = calls.map((c) => [c.title || "", c.promoter || "", Store.fmtDate(c.dueDate), c.status || "", c.referent || "", names(c.partners)]);
    const projectRows = projects.map((p) => [p.title || "", p.kind || "", p.status || "", Store.fmtDate(p.startDate), p.referent || "", names(p.subjects)]);
    const resultRows = results.map((r) => [r.title || "", r.attribution || "", r.category || "", Store.fmtDate(r.periodStart), r.collaborationsText || "", Store.fmtNum(r.economicImpact)]);
    const engagementRows = reportPeriod.mode === "year" ? members.map((m) => {
      const score = memberEngagementSummary(m.id, Number(reportPeriod.year));
      return [Store.labelFor("contacts", m.contactId), score.participation.length, score.contributions.length, score.records.length, score.unclassified.length];
    }) : [];
    return assemblySection("Soci e quadro associativo", "Fotografia attuale dei soci registrati; non equivale alla consistenza storica nel periodo.", memberRows, ["Socio", "Tipologia", "Adesione", "Stato", "Deleghe / incarichi"]) +
      (reportPeriod.mode === "year" ? engagementReportSection(members, Number(reportPeriod.year)) : "") +
      assemblySection("Interazioni e attività", "Incontri, riunioni, comunicazioni, partecipazioni e follow-up.", activityRows, ["Data", "Tipo", "Attività", "Soggetti coinvolti", "Descrizione"]) +
      assemblySection("Contributi e opportunità condivise dai soci", "Attività che indicano esplicitamente un socio proponente o segnalante.", memberContributions.map((a) => [Store.fmtDate(a.date), Store.labelFor("members", a.proposedByMemberId), a.contributionType || "", a.title || "", names(a.people) + (a.orgs && a.orgs.length ? " · " + names(a.orgs) : "")]), ["Data", "Socio proponente", "Tipo di contributo", "Attività / opportunità", "Altri soggetti coinvolti"]) +
      assemblySection("Eventi e Jazz'Inn", "Eventi nel periodo, partecipanti, organizzazioni e sviluppi documentati.", eventRows, ["Periodo", "Evento", "Luogo", "Partecipanti e organizzazioni", "Esiti / proposte"]) +
      assemblySection("Sviluppi", "Proposte e iniziative con data di proposta o inserimento registrata.", devRows, ["Data proposta", "Sviluppo", "Proponente", "Soggetti coinvolti", "Stato", "Prossimo passo"]) +
      assemblySection("Bandi e finanziamenti", "Bandi registrati nel periodo; la presenza nell'elenco non equivale a candidatura.", callRows, ["Bando", "Ente promotore", "Scadenza", "Stato", "Referente", "Partner"]) +
      assemblySection("Progetti e collaborazioni", "Progetti e collaborazioni con data di avvio o inserimento registrata.", projectRows, ["Progetto / collaborazione", "Tipo", "Stato", "Inizio", "Referente", "Soggetti coinvolti"]) +
      assemblySection("Risultati e impatto", "Risultati con periodo documentato sovrapposto al periodo del report.", resultRows, ["Risultato", "Contributo", "Ambito", "Dal", "Collaborazioni", "Ricaduta economica (€)"]);
  }

  function assemblyReportExportSections() {
    const b = reportBounds();
    const members = Store.list("members");
    const activities = Store.list("activities").filter((a) => inReportPeriod(a.date, b));
    const memberContributions = activities.filter((a) => !!a.proposedByMemberId);
    const events = Store.list("events").filter((e) => overlapsReportPeriod(e.dateStart, e.dateEnd, b));
    const developments = Store.list("opportunities").filter((o) => inReportPeriod(o.proposalDate || o.createdAt, b));
    const calls = Store.list("calls").filter((c) => inReportPeriod(c.createdAt, b));
    const projects = Store.list("projects").filter((p) => inReportPeriod(p.startDate || p.createdAt, b));
    const results = Store.list("results").filter((r) => overlapsReportPeriod(r.periodStart, r.periodEnd, b));
    const names = (ids, type) => (Array.isArray(ids) ? ids : []).map((id) => Store.labelFor(type || "contacts", id)).join(", ") || "—";
    const sections = [{ title: "Soci e quadro associativo", headers: ["Socio", "Tipologia", "Adesione", "Stato", "Deleghe / incarichi"], rows: members.map((m) => [Store.labelFor("contacts", m.contactId), m.memberType || "", Store.fmtDate(m.joinDate), m.status || "", m.internalRole || ""]) }];
    if (reportPeriod.mode === "year") sections.push({ title: "Engagement dei soci · " + reportPeriod.year, headers: ["Socio", "Partecipazioni esplicite", "Contributi espliciti", "Attività collegate", "Collegamenti generici"], rows: members.map((m) => { const x = memberEngagementSummary(m.id, Number(reportPeriod.year)); return [Store.labelFor("contacts", m.contactId), x.participation.length, x.contributions.length, x.records.length, x.unclassified.length]; }) });
    sections.push(
      { title: "Interazioni e attività", headers: ["Data", "Tipo", "Attività", "Soggetti coinvolti", "Descrizione"], rows: activities.map((a) => [Store.fmtDate(a.date), a.type || "", a.title || "", names(a.people) + (a.orgs && a.orgs.length ? " · " + names(a.orgs) : "") + (a.members && a.members.length ? " · Soci: " + names(a.members, "members") : "") + (a.proposedByMemberId ? " · Proposto da: " + Store.labelFor("members", a.proposedByMemberId) : ""), a.description || ""]) },
      { title: "Contributi e opportunità condivise dai soci", headers: ["Data", "Socio proponente", "Tipo di contributo", "Attività / opportunità", "Altri soggetti coinvolti"], rows: memberContributions.map((a) => [Store.fmtDate(a.date), Store.labelFor("members", a.proposedByMemberId), a.contributionType || "", a.title || "", names(a.people) + (a.orgs && a.orgs.length ? " · " + names(a.orgs) : "")]) },
      { title: "Eventi e Jazz'Inn", headers: ["Periodo", "Evento", "Luogo", "Partecipanti e organizzazioni", "Esiti / proposte"], rows: events.map((e) => [Store.fmtDate(e.dateStart) + (e.dateEnd && e.dateEnd !== e.dateStart ? " – " + Store.fmtDate(e.dateEnd) : ""), e.title || "", e.place || "", names(e.participants) + (e.orgs && e.orgs.length ? " · " + names(e.orgs) : ""), e.outcomesText || e.proposalsText || ""]) },
      { title: "Sviluppi", headers: ["Data proposta", "Sviluppo", "Proponente", "Soggetti coinvolti", "Stato", "Prossimo passo"], rows: developments.map((o) => [Store.fmtDate(o.proposalDate || o.createdAt), o.title || "", o.proponent || "", names(o.people) + (o.orgs && o.orgs.length ? " · " + names(o.orgs) : ""), o.status || "", o.nextStep || ""]) },
      { title: "Bandi e finanziamenti", headers: ["Bando", "Ente promotore", "Scadenza", "Stato", "Referente", "Partner"], rows: calls.map((c) => [c.title || "", c.promoter || "", Store.fmtDate(c.dueDate), c.status || "", c.referent || "", names(c.partners)]) },
      { title: "Progetti e collaborazioni", headers: ["Progetto / collaborazione", "Tipo", "Stato", "Inizio", "Referente", "Soggetti coinvolti"], rows: projects.map((p) => [p.title || "", p.kind || "", p.status || "", Store.fmtDate(p.startDate), p.referent || "", names(p.subjects)]) },
      { title: "Risultati e impatto", headers: ["Risultato", "Contributo", "Ambito", "Dal", "Collaborazioni", "Ricaduta economica (€)"], rows: results.map((r) => [r.title || "", r.attribution || "", r.category || "", Store.fmtDate(r.periodStart), r.collaborationsText || "", Store.fmtNum(r.economicImpact)]) }
    );
    return sections;
  }
  function exportAssemblyFullCSV() {
    const summary = assemblySummaryData();
    const rows = [["REPORT ANNUALE FONDAZIONE AMPIORAGGIO"], ["Periodo", summary.label], [""], ["QUADRO GENERALE"], ["Indicatore", "Valore"]]
      .concat(summary.metrics).concat([[""], ["CATEGORIE", "Schede"]], summary.bars);
    assemblyReportExportSections().forEach((section) => {
      rows.push([""], [section.title], section.headers);
      section.rows.forEach((r) => rows.push(r));
    });
    const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
    downloadText("report-annuale-completo.csv", csv, "text/csv;charset=utf-8");
    toast("Report completo pronto per Excel.", "ok");
  }
  function printAssemblyFullReport() {
    const summary = assemblySummaryData();
    const sections = assemblyReportExportSections();
    const area = document.getElementById("print-area");
    let html = '<h1>Report annuale · Fondazione Ampioraggio</h1><div class="print-meta">Periodo: ' + esc(summary.label) + ' · Generato il ' + new Date().toLocaleDateString("it-IT") + '</div>';
    html += '<h2>Quadro generale</h2><table><thead><tr><th>Indicatore</th><th>Valore</th></tr></thead><tbody>' + summary.metrics.map((r) => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join("") + '</tbody></table>';
    html += '<h2>Attività e risultati nel periodo</h2><div class="print-chart">' + assemblyChartSVG(summary) + '</div>';
    sections.forEach((section) => {
      html += '<h2>' + esc(section.title) + '</h2>';
      if (!section.rows.length) { html += '<p class="print-empty">Nessun dato registrato nel periodo.</p>'; return; }
      html += '<table><thead><tr>' + section.headers.map((h) => '<th>' + esc(h) + '</th>').join("") + '</tr></thead><tbody>' + section.rows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join("") + '</tr>').join("") + '</tbody></table>';
    });
    html += '<div class="print-foot">Documento generato dal CRM Fondazione Ampioraggio. I dati riflettono le informazioni registrate e le date disponibili nel sistema.</div>';
    area.innerHTML = html;
    window.print();
  }

  const REPORTS = [
    {
      id: "soci", title: "Situazione associativa", intro: "Stato dei soci e regolarità delle quote.",
      build: function () {
        return {
          headers: ["Socio", "Tipologia", "Adesione", "Stato", "Deleghe/incarichi", "Dovuto complessivo (€)", "Versato verificato (€)", "Saldo verificato (€)", "Quote da verificare (€)", "Attendibilità"],
          rows: Store.list("members").map((m) => {
            const q = Store.quoteStatus(m.id);
            return [Store.labelFor("contacts", m.contactId), m.memberType || "", Store.fmtDate(m.joinDate), m.status || "", m.internalRole || "",
              Store.fmtNum(q.due), Store.fmtNum(q.paid), Store.fmtNum(q.balance), Store.fmtNum(q.unknown), m.certainty || ""];
          })
        };
      }
    },
    {
      id: "quote", title: "Quote, scadenze e pagamenti", intro: "Una riga per ogni versamento, compresi quelli parziali.",
      build: function () {
        return {
          headers: ["Socio", "Anno", "Tipo", "Stato pagamento", "Scadenza", "Dovuto (€)", "Versato (€)", "Saldo verificato (€)", "Data versamento", "Ricevuta", "Note"],
          rows: Store.list("payments").map((p) => [Store.labelFor("members", p.memberId), p.year || "", p.type || "", p.paymentStatus || "Da verificare", Store.fmtDate(p.dueDate),
            p.amountDue===null||p.amountDue===undefined?"Da verificare":Store.fmtNum(p.amountDue), Store.fmtNum(p.amountPaid), p.paymentStatus==="Da verificare"?"Da verificare":Store.fmtNum((Number(p.amountDue) || 0) - (Number(p.amountPaid) || 0)),
            Store.fmtDate(p.paidDate), p.receipt || "", p.notes || ""]).sort((a, b) => String(a[4]).localeCompare(String(b[4])))
        };
      }
    },
    {
      id: "opportunita", title: "Sviluppi da seguire", intro: "Sviluppi in corso, con referente, priorità e prossimo passo.",
      build: function () {
        return {
          headers: ["Titolo", "Origine", "Organizzazioni", "Referente", "Stato", "Priorità", "Scadenza", "Prossimo passo"],
          rows: Store.list("opportunities").filter((o) => !/Conclusa|Archiviata/.test(o.status || "")).map((o) => [o.title, o.origin || "",
            (o.orgs || []).map((id) => Store.labelFor("contacts", id)).join("; "), o.referent || "", o.status || "", o.priority || "",
            Store.fmtDate(o.nextStepDate || o.dueDate), o.nextStep || ""])
        };
      }
    },
    {
      id: "bandi", title: "Bandi e finanziamenti", intro: "Stato dei bandi, scadenze, importi e referenti.",
      build: function () {
        return {
          headers: ["Bando", "Ente promotore", "Scadenza", "Finanziamento (€)", "Stato", "Referente", "Partner"],
          rows: Store.list("calls").map((c) => [c.title, c.promoter || "", Store.fmtDate(c.dueDate), Store.fmtNum(c.amount), c.status || "",
            c.referent || "", (c.partners || []).map((id) => Store.labelFor("contacts", id)).join("; ")])
        };
      }
    },
    {
      id: "progetti", title: "Progetti e collaborazioni", intro: "Avanzamento, responsabilità e risultati dei progetti.",
      build: function () {
        return {
          headers: ["Progetto", "Stato", "Avanzamento", "Inizio", "Fine", "Referente", "Soggetti coinvolti", "Risultati"],
          rows: Store.list("projects").map((p) => [p.title, p.status || "", (p.progress || 0) + " %", Store.fmtDate(p.startDate), Store.fmtDate(p.endDate),
            p.referent || "", (p.subjects || []).map((id) => Store.labelFor("contacts", id)).join("; "), p.resultsSummary || ""])
        };
      }
    },
    {
      id: "attivita", title: "Interazioni e attività", intro: "Tutto lo storico delle relazioni, con i prossimi passi.",
      build: function () {
        return {
          headers: ["Data", "Tipo", "Titolo", "Persone", "Organizzazioni", "Descrizione", "Prossimo passo", "Scadenza"],
          rows: Store.list("activities").slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((a) => [
            Store.fmtDate(a.date), a.type || "", a.title, (a.people || []).map((id) => Store.labelFor("contacts", id)).join("; "),
            (a.orgs || []).map((id) => Store.labelFor("contacts", id)).join("; "), a.description || "", a.nextStep || "", Store.fmtDate(a.dueDate)])
        };
      }
    },
    {
      id: "eventi", title: "Eventi e Jazz'Inn", intro: "Edizioni, partecipazioni e sviluppi successivi agli eventi.",
      build: function () {
        return {
          headers: ["Evento", "Tipo", "Edizione", "Date", "Luogo", "Partecipanti", "Organizzazioni", "Proposte nate", "Sviluppi successivi"],
          rows: Store.list("events").map((e) => [e.title, e.type || "", e.edition || "",
            Store.fmtDate(e.dateStart) + (e.dateEnd && e.dateEnd !== e.dateStart ? " – " + Store.fmtDate(e.dateEnd) : ""), e.place || "",
            (e.participants || []).map((id) => Store.labelFor("contacts", id)).join("; "),
            (e.orgs || []).map((id) => Store.labelFor("contacts", id)).join("; "), e.proposalsText || "", e.outcomesText || ""])
        };
      }
    },
    {
      id: "impatto", title: "Risultati e impatto", intro: "Ciò che la Fondazione ha generato, facilitato o che è stato segnalato.",
      build: function () {
        return {
          headers: ["Risultato", "Contributo", "Ambito", "Periodo", "Collaborazioni", "Nuove relazioni", "Progetti avviati", "Ricaduta economica (€)"],
          rows: Store.list("results").map((r) => [r.title, r.attribution || "", r.category || "",
            Store.fmtDate(r.periodStart) + (r.periodEnd ? " – " + Store.fmtDate(r.periodEnd) : ""), r.collaborationsText || "",
            r.newRelationshipsText || "", r.projectsText || "", Store.fmtNum(r.economicImpact)])
        };
      }
    },
    {
      id: "assemblea", title: "Riepilogo per l’assemblea annuale", intro: "Quadro associativo, attività e risultati nel periodo selezionato, con fotografia della situazione attuale.",
      build: function () {
        const b = reportBounds();
        const members = Store.list("members");
        const joined = members.filter((m) => inReportPeriod(m.joinDate, b));
        const activities = Store.list("activities").filter((a) => inReportPeriod(a.date, b));
        const events = Store.list("events").filter((e) => overlapsReportPeriod(e.dateStart, e.dateEnd, b));
        const opportunities = Store.list("opportunities").filter((o) => inReportPeriod(o.createdAt, b));
        const calls = Store.list("calls").filter((c) => inReportPeriod(c.createdAt, b));
        const projects = Store.list("projects").filter((p) => inReportPeriod(p.createdAt, b));
        const results = Store.list("results").filter((r) => overlapsReportPeriod(r.periodStart, r.periodEnd, b));
        const impact = results.reduce((a, r) => a + (Number(r.economicImpact) || 0), 0);
        const rows = [
          ["Periodo del report", b.label],
          ["Persone in anagrafica (totale attuale)", String(Store.list("contacts").filter((c) => c.kind === "Persona").length)],
          ["Organizzazioni in anagrafica (totale attuale)", String(Store.list("contacts").filter((c) => c.kind === "Organizzazione").length)],
          ["Soci registrati (totale attuale)", String(members.length)],
          ["Soci attivi (fotografia attuale)", String(members.filter((m) => m.status === "Attivo").length)],
          ["Nuove adesioni nel periodo (con data registrata)", String(joined.length)],
          ["Interazioni e attività nel periodo", String(activities.length)],
          ["Eventi svolti/intersecanti il periodo", String(events.length)],
          ["Sviluppi inseriti nel periodo", String(opportunities.length)],
          ["Bandi inseriti nel periodo", String(calls.length)],
          ["Progetti inseriti nel periodo", String(projects.length)],
          ["Risultati con periodo documentato sovrapposto", String(results.length)],
          ["Risultati generati direttamente", String(results.filter((r) => /direttamente|generato/i.test(r.attribution || "")).length)],
          ["Risultati facilitati", String(results.filter((r) => /facilitato/i.test(r.attribution || "")).length)],
          ["Risultati segnalati", String(results.filter((r) => /segnalato/i.test(r.attribution || "")).length)],
          ["Ricaduta economica documentata nel periodo (€)", Store.fmtNum(impact)],
          ["Nota metodologica", "I totali anagrafici e i soci attivi sono una fotografia attuale; le altre voci sono conteggiate usando le date registrate. Le schede senza data utile non sono attribuite al periodo."]
        ];
        if (reportPeriod.mode === "year") {
          rows.push(["", ""]);
          rows.push(["ENGAGEMENT ANNUALE DEI SOCI", "50% partecipazione + 50% contributo; i collegamenti generici non classificati sono esclusi"]);
          rows.push(["Socio", "Partecipazione · Contributo · Engagement · Punti · Da classificare"]);
          members.forEach((m) => {
            const score = memberEngagementSummary(m.id, Number(reportPeriod.year));
            rows.push([Store.labelFor("contacts", m.contactId), score.participation.length + " partecipazioni · " + score.contributions.length + " contributi · " + score.records.length + " attività collegate · " + score.unclassified.length + " collegamenti generici"]);
          });
        }
        rows.push(["", ""]);
        rows.push(["DETTAGLIO — INTERAZIONI E ATTIVITÀ", ""]);
        activities.forEach((a) => rows.push([Store.fmtDate(a.date) + " · " + (a.type || "") + " · " + (a.title || ""), (a.description || "") + " · Persone: " + (a.people || []).map((id) => Store.labelFor("contacts", id)).join(", ") + " · Organizzazioni: " + (a.orgs || []).map((id) => Store.labelFor("contacts", id)).join(", ") + (a.proposedByMemberId ? " · Proposto da: " + Store.labelFor("members", a.proposedByMemberId) : "")]));
        rows.push(["DETTAGLIO — EVENTI E JAZZ'INN", ""]);
        events.forEach((e) => rows.push([e.title || "", Store.fmtDate(e.dateStart) + " · " + (e.place || "") + " · Partecipanti: " + (e.participants || []).map((id) => Store.labelFor("contacts", id)).join(", ") + " · Organizzazioni: " + (e.orgs || []).map((id) => Store.labelFor("contacts", id)).join(", ")]));
        rows.push(["DETTAGLIO — SVILUPPI", ""]);
        opportunities.forEach((o) => rows.push([o.title || "", "Proponente: " + (o.proponent || "") + " · Soggetti: " + (o.people || []).concat(o.orgs || []).map((id) => Store.labelFor("contacts", id)).join(", ") + " · Stato: " + (o.status || "")]));
        rows.push(["DETTAGLIO — BANDI E FINANZIAMENTI", ""]);
        calls.forEach((c) => rows.push([c.title || "", "Ente: " + (c.promoter || "") + " · Stato: " + (c.status || "") + " · Partner: " + (c.partners || []).map((id) => Store.labelFor("contacts", id)).join(", ")]));
        rows.push(["DETTAGLIO — PROGETTI E COLLABORAZIONI", ""]);
        projects.forEach((p) => rows.push([p.title || "", "Tipo: " + (p.kind || "") + " · Stato: " + (p.status || "") + " · Soggetti: " + (p.subjects || []).map((id) => Store.labelFor("contacts", id)).join(", ")]));
        rows.push(["DETTAGLIO — RISULTATI E IMPATTO", ""]);
        results.forEach((r) => rows.push([r.title || "", "Contributo: " + (r.attribution || "") + " · Ambito: " + (r.category || "") + " · Ricaduta: " + Store.fmtNum(r.economicImpact)]));
        if (Store.canFinance()) {
          const allPayments = Store.list("payments");
          const duePayments = allPayments.filter((p) => reportPeriod.mode === "year" ? Number(p.year) === Number(reportPeriod.year) : inReportPeriod(p.dueDate, b));
          const paidPayments = allPayments.filter((p) => reportPeriod.mode === "year" ? Number(p.year) === Number(reportPeriod.year) && Number(p.amountPaid) > 0 : inReportPeriod(p.paidDate, b));
          rows.splice(16, 0,
            ["Quote dovute nel periodo (€)", Store.fmtNum(duePayments.reduce((a, p) => a + (Number(p.amountDue) || 0), 0))],
            ["Versamenti registrati nel periodo (€)", Store.fmtNum(paidPayments.reduce((a, p) => a + (Number(p.amountPaid) || 0), 0))]
          );
        }
        return { headers: ["Indicatore", "Valore"], rows: rows };
      }
    }
  ];
  function getReport(id) { return REPORTS.find((r) => r.id === id) || null; }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function csvCell(v) { return '"' + String(v === null || v === undefined ? "" : v).replace(/"/g, '""') + '"'; }
  function downloadCSV(filename, headers, rows) {
    const text = "\uFEFF" + [headers.map(csvCell).join(";")].concat(rows.map((r) => r.map(csvCell).join(";"))).join("\r\n");
    downloadText(filename, text, "text/csv;charset=utf-8");
    toast("File CSV pronto per Excel.", "ok");
  }
  function printReport(title, headers, rows) {
    const area = document.getElementById("print-area");
    area.innerHTML = "<h1>" + esc(title) + "</h1><div class=\"print-meta\">Fondazione Ampioraggio · CRM · generato il " +
      new Date().toLocaleDateString("it-IT") + " · " + rows.length + " righe</div><table><thead><tr>" +
      headers.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table><div class=\"print-foot\">Documento generato dal CRM Fondazione Ampioraggio. Verificare i dati prima dell’uso.</div>";
    window.print();
  }
  function reportTable(headers, rows) {
    if (!rows.length) return '<div class="empty small">Nessun dato da mostrare in questo report.</div>';
    return '<div class="table-wrap"><table class="table"><thead><tr>' + headers.map((h) => "<th>" + esc(h) + "</th>").join("") +
      "</tr></thead><tbody>" + rows.map((r) => '<tr class="filter-row" data-search="' + esc(r.join(" ").toLowerCase()) + '">' +
        r.map((c) => "<td>" + (String(c).length > 160 ? esc(String(c).slice(0, 160) + "…") : esc(c)) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></div>";
  }
  function renderReports(id) {
    if (!id) {
      const allowed = REPORTS.filter((r) => Store.canFinance() || (r.id !== "soci" && r.id !== "quote"));
      setView(pageHead("Report", "Tabelle da esportare in Excel (CSV) o stampare in PDF.", "") +
        '<div class="cards">' + allowed.map((r) => '<div class="card"><div class="label">Report</div><div class="value" style="font-size:17px">' +
          esc(r.title) + '</div><div class="hint">' + esc(r.intro) + '</div><div style="margin-top:10px"><a href="#/reports/' + esc(r.id) + '">Apri il report →</a></div></div>').join("") + "</div>");
      return;
    }
    const r = getReport(id);
    if (!r) { renderReports(null); return; }
    if (!Store.canFinance() && (id === "soci" || id === "quote")) {
      setView(pageHead(r.title, r.intro, "", '<a href="#/reports">← Tutti i report</a>') +
        '<div class="empty"><strong>Accesso limitato</strong>Questo report contiene informazioni economiche: è visibile solo alla Direzione e alla Segreteria.</div>');
      return;
    }
    const data = r.build();
    setView(pageHead(r.title, r.intro,
      '<button class="btn" data-action="export-report" data-id="' + esc(r.id) + '">Esporta Excel (CSV)</button>' +
      '<button class="btn btn-primary" data-action="print-report" data-id="' + esc(r.id) + '">Stampa / Salva PDF</button>',
      '<a href="#/reports">← Tutti i report</a>') +
      (id === "assemblea" ? assembleaPeriodControls() + assemblySummaryHTML() + assemblyDetailsHTML() :
      '<div class="panel"><div class="panel-head"><h2>' + esc(r.title) + '</h2><div class="head-actions"><span class="small muted" id="filter-count"></span></div></div>' + reportTable(data.headers, data.rows) + "</div>"));
  }

  /* ---------------- Registro e impostazioni ---------------- */
  function renderAudit() {
    const rows = Store.state.audit;
    setView(pageHead("Registro attività", "Chi ha inserito o modificato un’informazione e quando.",
      '<button class="btn" data-action="export-audit">Esporta Excel (CSV)</button>') +
      '<div class="panel"><div class="panel-head"><h2>Operazioni registrate</h2></div>' +
      (rows.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Data e ora</th><th>Utente</th><th>Operazione</th><th>Sezione</th><th>Scheda</th></tr></thead><tbody>' +
        rows.map((a) => '<tr class="filter-row" data-search="' + esc(JSON.stringify(a).toLowerCase()) + '"><td class="nowrap">' +
          esc(new Date(a.ts).toLocaleString("it-IT")) + '</td><td>' + esc(a.user) + '</td><td>' + esc(a.action) + '</td><td>' +
          esc(S[a.type] ? S[a.type].title : a.type) + '</td><td>' + esc(a.target) + "</td></tr>").join("") + "</tbody></table></div>"
        : '<div class="empty">Nessuna operazione registrata.</div>') + "</div>");
  }
  let fieldManagerSection = "contacts";
  function fieldManagerHTML(type) {
    const base = (S[type]?.fields || []).filter(f=>f.type!=="hidden" && f.key!=="password");
    const defs = Store.getFieldDefinitions(type);
    const rows = base.map((field, index) => {
      const def = defs.find(d => d.fieldKey === field.key);
      return { key: field.key, label: def?.label || field.label, type: field.type, custom: false, archived: !!def?.archived, required: def ? !!def.required : !!field.required, full: def ? !!def.fullWidth : !!field.full, order: index };
    });
    defs.filter(d => d.isCustom).forEach(d => rows.push({ key:d.fieldKey, label:d.label, type:d.fieldType, custom:true, archived:!!d.archived, required:!!d.required, full:!!d.fullWidth, order:Number(d.sortOrder)||999 }));
    rows.sort((a,b)=>a.order-b.order);
    const active = rows.filter(r=>!r.archived);
    const archived = rows.filter(r=>r.archived);
    const rowHTML = r => '<div class="managed-field-row"><div class="managed-field-main"><strong>' + esc(r.label) + '</strong><span class="small muted">' + esc(({text:'Testo',textarea:'Testo lungo',number:'Numero',currency:'Importo',date:'Data',email:'Email',select:'Elenco',checkbox:'Sì / No',ref:'Collegamento', 'multi-ref':'Collegamenti',file:'File', 'ref-dynamic':'Collegamento dinamico'}[r.type] || r.type)) + (r.required?' · obbligatorio':'') + (r.custom?' · personalizzato':' · campo di sistema') + '</span></div><div class="managed-field-actions">' +
      (r.archived ? '<button class="btn btn-small" data-action="field-reactivate" data-type="' + esc(type) + '" data-key="' + esc(r.key) + '">Riattiva</button>' :
      '<button class="btn btn-small" data-action="field-edit" data-type="' + esc(type) + '" data-key="' + esc(r.key) + '">Modifica</button><button class="btn btn-small btn-danger" data-action="field-delete" data-type="' + esc(type) + '" data-key="' + esc(r.key) + '" data-custom="' + (r.custom?'1':'0') + '">Elimina</button>') +
      '</div></div>';
    return '<div class="field-manager"><div class="field-manager-toolbar"><label>Sezione del CRM<select id="field-manager-section">' +
      Object.keys(S).map(t=>'<option value="' + esc(t) + '"' + (t===type?' selected':'') + '>' + esc(S[t].plural) + '</option>').join("") +
      '</select></label><button class="btn btn-primary" data-action="field-add" data-type="' + esc(type) + '">+ Aggiungi campo</button></div>' +
      '<p class="small muted">Gestisci i campi della sezione selezionata. Le modifiche sono condivise tra i PC autorizzati.</p>' +
      '<div class="managed-field-list">' + (active.length?active.map(rowHTML).join(""):'<div class="empty small">Nessun campo attivo.</div>') + '</div>' +
      (archived.length?'<details class="managed-archived"><summary>Campi rimossi dal modulo ('+archived.length+')</summary>'+archived.map(rowHTML).join("")+'</details>':'') +
      '</div>';
  }
  function openFieldEditor(type, key) {
    const base = (S[type]?.fields || []).find(f=>f.key===key);
    const def = Store.getFieldDefinitions(type).find(d=>d.fieldKey===key);
    const custom = key ? !!def?.isCustom : true;
    const field = def || base || {};
    const fieldType = field.fieldType || field.type || "text";
    const title = key ? "Modifica campo" : "Nuovo campo";
    const options = Array.isArray(field.options) ? field.options : (typeof field.options==="string" ? Store.getOptions(field.options).map(o=>o.v) : []);
    document.getElementById("modal-root").innerHTML =
      '<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>'+title+'</h2><button class="x" data-action="close-modal">×</button></div>' +
      '<div class="modal-body"><div class="form-grid"><div class="field full"><label for="managed-field-label">Nome del campo</label><input id="managed-field-label" value="'+esc(field.label||'')+'" maxlength="80"></div>' +
      '<div class="field"><label for="managed-field-type">Tipo di dato</label><select id="managed-field-type" '+(!custom?'disabled':'')+'>'+['text','textarea','number','currency','date','email','select','checkbox'].map(t=>'<option value="'+t+'"'+(t===fieldType?' selected':'')+'>'+({text:'Testo',textarea:'Testo lungo',number:'Numero',currency:'Importo (€)',date:'Data',email:'Email',select:'Elenco a scelta',checkbox:'Sì / No'}[t])+'</option>').join('')+'</select>'+(custom?'':'<span class="small muted">Il tipo dei campi di sistema è vincolato alla struttura dei dati esistente.</span>')+'</div>' +
      '<div class="field"><label><input id="managed-field-required" type="checkbox"'+(field.required?' checked':'')+'> Campo obbligatorio</label></div>' +
      '<div class="field full"><label><input id="managed-field-full" type="checkbox"'+((field.fullWidth||field.full_width)?' checked':'')+'> Mostra su tutta la larghezza del modulo</label></div>' +
      '<div class="field full" id="managed-options-wrap" style="'+(fieldType==='select' && custom?'':'display:none')+'"><label for="managed-field-options">Opzioni (una per riga)</label><textarea id="managed-field-options" rows="5">'+esc(options.join('\n'))+'</textarea></div>' +
      '<p class="small muted full">I campi personalizzati salvano i propri valori separatamente dai campi standard. I campi standard mantengono il tipo tecnico originale.</p></div></div>' +
      '<div class="modal-foot"><button class="btn" data-action="close-modal">Annulla</button><button class="btn btn-primary" data-action="field-save" data-type="'+esc(type)+'" data-key="'+esc(key||'')+'" data-custom="'+(custom?'1':'0')+'">Salva campo</button></div></div></div>';
  }
  function renderSettings() {
    const mt = (Store.state.settings.options.memberType || []).join("\n");
    const labels = Store.getSharedLabels ? Store.getSharedLabels() : {};
    const rows = [];
    (window.navGroups || []).forEach((group, gi) => {
      rows.push({ key: "nav.group." + gi, label: "Gruppo menu · " + group.label, value: labels["nav.group." + gi] || group.label });
      (group.items || []).forEach(item => rows.push({ key: "nav.item." + item.type, label: "Menu · " + item.label, value: labels["nav.item." + item.type] || item.label }));
    });
    Object.keys(S).forEach(type => {
      const entity = S[type];
      rows.push({ key: "entity." + type + ".title", label: "Titolo scheda · " + entity.title, value: labels["entity." + type + ".title"] || entity.title });
      rows.push({ key: "entity." + type + ".plural", label: "Titolo elenco · " + entity.plural, value: labels["entity." + type + ".plural"] || entity.plural });
    });
    const labelRows = rows.map(row => '<label class="settings-label-row"><span>' + esc(row.label) + '</span><input type="text" data-label-key="' + esc(row.key) + '" value="' + esc(row.value) + '"></label>').join("");
    setView(pageHead("Impostazioni", "Personalizza il CRM e gestisci le copie di sicurezza.", "") +
      '<section class="panel"><div class="panel-head"><h2>Gestione dei campi</h2></div><div class="panel-body"><p class="small muted">Aggiungi, modifica, rimuovi o riattiva i campi di ogni sezione. La gestione è riservata all’amministrazione.</p>' + fieldManagerHTML(fieldManagerSection) + '</div></section>' +
      '<div class="grid-2">' +
        '<section class="panel"><div class="panel-head"><h2>Nomi di menu e sezioni</h2></div><div class="panel-body"><p class="small muted">Modifica le etichette del menu e i titoli delle sezioni. Le modifiche sono condivise.</p><div class="settings-label-list">' + labelRows + '</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-primary" data-action="save-labels">Salva nomi</button><button class="btn" data-action="reset-labels">Ripristina originali</button></div></div></section>' +
        '<section class="panel"><div class="panel-head"><h2>Categorie dei soci</h2></div><div class="panel-body"><p class="small muted">Modifica le categorie disponibili nelle schede dei soci.</p><textarea id="settings-member-types" rows="5">' + esc(mt) + '</textarea><div style="margin-top:10px"><button class="btn btn-primary" data-action="save-options">Salva categorie</button></div></div></section>' +
        '<section class="panel"><div class="panel-head"><h2>Copia di sicurezza e dati</h2></div><div class="panel-body"><p class="small muted">I dati del CRM sono salvati nel database condiviso. Scarica periodicamente una copia di sicurezza.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-action="export-json">Scarica copia di sicurezza</button><button class="btn" data-action="import-json">Ripristina da file</button><input id="import-file" type="file" accept="application/json,.json" style="display:none"></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-danger" data-action="clear-demo">Rimuovi i dati di esempio</button><button class="btn btn-danger" data-action="reset-all">Ricomincia da zero</button></div></div></section>' +
        '<section class="panel"><div class="panel-head"><h2>Google Drive</h2></div><div class="panel-body"><p class="small muted">Collega l’account Google della Fondazione per abilitare l’integrazione con Drive. L’autorizzazione si apre nel browser e le credenziali restano protette nel backend.</p><button class="btn btn-primary" data-action="google-drive-connect">Collega Google Drive</button></div></section>' +
        '<section class="panel"><div class="panel-head"><h2>Come funziona</h2></div><div class="panel-body small"><p>Il CRM utilizza un database condiviso Supabase e richiede una connessione internet. Le modifiche vengono sincronizzate con il database.</p><p>Ogni utente accede con il proprio account. I permessi sono applicati anche dal database.</p></div></section>' +
      '</div>');
  }

  /* ---------------- Eventi ---------------- */
  function refreshMultiSelect(fieldKey) {
    const form = document.getElementById("entity-form");
    if (!form) return;
    const root = form.querySelector('[data-multi-select="' + fieldKey + '"]');
    if (!root) return;
    const checked = Array.prototype.slice.call(root.querySelectorAll('[data-multi="' + fieldKey + '"]:checked'));
    const selectedBox = root.querySelector('[data-multi-selected="' + fieldKey + '"]');
    if (selectedBox) {
      selectedBox.innerHTML = checked.length ? checked.map(function (input) {
        const label = input.closest("label");
        const name = label ? label.querySelector("span").textContent : input.value;
        return '<span class="multi-chip">' + esc(name) +
          '<button type="button" class="multi-chip-remove" data-action="multi-remove" data-field="' + esc(fieldKey) +
          '" data-value="' + esc(input.value) + '" aria-label="Rimuovi ' + esc(name) + '">×</button></span>';
      }).join("") : '<span class="muted small">Nessuna selezione</span>';
    }
    const count = root.querySelector('[data-multi-count="' + fieldKey + '"]');
    if (count) count.textContent = checked.length + " selezionati su " + root.querySelectorAll('[data-multi="' + fieldKey + '"]').length;
  }

  async function onClick(e) {
    const internalLink = e.target.closest('#view a[href^="#/"], #modal-root .report-detail-body a[href^="#/"]');
    if (internalLink && !internalLink.hasAttribute("download")) {
      const href = internalLink.getAttribute("href");
      const target = routeFromHref(href);
      if (target) {
        const clickedInsideModal = !!internalLink.closest('#modal-root .report-detail-body');
        // Dal cruscotto ogni approfondimento (liste e singole schede) si apre
        // in sovrimpressione, senza abbandonare la Situazione attuale.
        // Anche i collegamenti annidati nelle finestre restano in overlay;
        // dalle altre pagine si conserva la navigazione già prevista dal CRM.
        const openAsDetail =
          (route.view === "dashboard" && (target.view === "item" || target.view === "list")) ||
          (clickedInsideModal && (target.view === "item" || target.view === "list")) ||
          (target.view === "item" && (route.view === "item" || route.view === "reports"));
        if (openAsDetail) {
          e.preventDefault();
          openRouteModal(href);
          return;
        }
      }
    }
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action;
    if (a === "close-modal") {
      if (el.classList.contains("modal-backdrop") && e.target !== el) return;
      if (document.getElementById("entity-form") && quickCreateStack.length) quickCreateStack.pop();
      closeModal(); return;
    }
    switch (a) {
      case "google-drive-connect":
        el.disabled = true;
        el.textContent = "Apertura autorizzazione…";
        try {
          await Api.startGoogleDriveOAuth();
          toast("Si è aperta la pagina Google. Completa l’autorizzazione con l’account della Fondazione.");
        } catch (err) {
          toast(err.message || "Collegamento Google Drive non riuscito.", "err");
        } finally {
          el.disabled = false;
          el.textContent = "Collega Google Drive";
        }
        break;
      case "dashboard-refresh": renderDashboard(); toast("Cruscotto aggiornato."); break;
      case "dashboard-open-combined": {
        const root = document.getElementById("modal-root");
        if (root.innerHTML) routeModalStack.push(root.innerHTML);
        root.innerHTML = '<div class="modal-backdrop report-detail-backdrop" data-action="close-modal"><div class="modal slim" role="dialog" aria-modal="true"><div class="modal-head"><h2>Opportunità e bandi</h2><button class="x" data-action="close-modal">×</button></div><div class="modal-body report-detail-body"><p>Consulta separatamente i due archivi per vedere le schede aperte e i relativi stati.</p><div class="dashboard-combined-links"><a class="btn" href="' + hashPart(listHref("opportunities")) + '">Sviluppi e opportunità (' + openCount("opportunities") + ')</a><a class="btn" href="' + hashPart(listHref("calls")) + '">Bandi e finanziamenti (' + openCount("calls") + ')</a></div></div></div></div>';
        break;
      }
      case "dashboard-alert": dashboardAlertModal(el.dataset.key); break;
      case "dashboard-open-completed": {
        const done = dashboardCompletedAlerts();
        const root = document.getElementById("modal-root");
        if (root.innerHTML) routeModalStack.push(root.innerHTML);
        root.innerHTML = '<div class="modal-backdrop report-detail-backdrop" data-action="close-modal"><div class="modal report-detail-modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>Storico delle situazioni completate</h2><button class="x" data-action="close-modal">×</button></div><div class="modal-body report-detail-body">' + done.map(x => '<div class="dashboard-completed-row"><div><strong>' + esc(x.title || "Situazione completata") + '</strong><div class="small muted">Completata il ' + (x.updatedAt ? new Date(x.updatedAt).toLocaleDateString("it-IT") : "data non disponibile") + '</div>' + (x.note ? '<p class="small">' + esc(x.note) + '</p>' : '') + '</div>' + (x.type && x.id && Store.find(x.type,x.id) ? '<a class="btn btn-small" href="' + hashPart(itemHref(x.type,x.id)) + '">Apri scheda</a>' : '<span class="small muted">Scheda non disponibile</span>') + '</div>').join("") + '</div></div></div>';
        break;
      }
      case "dashboard-all-alerts": {
        const all = dashboardBuildAlerts();
        const root = document.getElementById("modal-root");
        root.innerHTML = '<div class="modal-backdrop report-detail-backdrop" data-action="close-modal"><div class="modal report-detail-modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>Tutte le situazioni da seguire</h2><button class="x" data-action="close-modal">×</button></div><div class="modal-body">' + all.map(x => '<div class="dashboard-alert-row"><div><span class="badge ' + (x.level===0?'bad':x.level===1?'warn':'grey') + '">' + (x.level===0?'Urgente':x.level===1?'A breve':'Da monitorare') + '</span></div><div class="dashboard-alert-main"><strong>' + esc(x.title) + '</strong><div class="small muted">' + esc(x.reason) + '</div></div><button class="btn btn-small" data-action="dashboard-alert" data-key="' + esc(x.key) + '">Gestisci</button></div>').join("") + '</div></div></div>';
        break;
      }
      case "dashboard-save-alert": {
        const key = el.dataset.key;
        const states = dashboardAlertStore();
        const currentAlert = dashboardBuildAlerts().find(x => x.key === key) || {};
        states[key] = { status: document.getElementById("dashboard-alert-status").value, note: document.getElementById("dashboard-alert-note").value, updatedAt: new Date().toISOString(), title: currentAlert.title || "", reason: currentAlert.reason || "", type: currentAlert.type || "", id: currentAlert.id || "", date: currentAlert.date || "" };
        const saved = Store.save(); document.getElementById("modal-root").innerHTML = ""; routeModalStack.length = 0; renderDashboard();
        if (!saved && Store.lastSaveError) toast(Store.lastSaveError, "err"); else toast("Segnalazione aggiornata."); break;
      }
      case "dashboard-open-record": openRouteModal(el.dataset.href); break;
      case "engagement-show-all": {
        const wrap = document.getElementById("engagement-table-wrap");
        const search = document.getElementById("engagement-member-search");
        if (wrap) { wrap.hidden = false; wrap.querySelectorAll("tbody tr").forEach((tr) => { tr.hidden = false; }); }
        if (search) search.value = "";
        const count = document.getElementById("engagement-result-count");
        if (count) count.textContent = (wrap ? wrap.querySelectorAll("tbody tr").length : 0) + " soci";
        break;
      }
      case "nav": location.hash = el.dataset.href; break;
      case "toggle-sidebar": {
        sidebarCollapsed = !sidebarCollapsed;
        const shell = document.querySelector(".app-shell");
        const sidebar = shell ? shell.querySelector(".sidebar") : null;
        if (sidebar) sidebarScrollTop = sidebar.scrollTop;
        saveSidebarState();
        if (shell) shell.classList.toggle("sidebar-collapsed", sidebarCollapsed);
        const btn = document.querySelector("[data-action=toggle-sidebar]");
        const label = sidebarCollapsed ? "Mostra il menu" : "Nascondi il menu";
        if (btn) {
          btn.setAttribute("aria-label", label);
          btn.setAttribute("title", label);
          btn.setAttribute("aria-expanded", sidebarCollapsed ? "false" : "true");
        }
        break;
      }
      case "search": go("#/search"); break;
      case "logout": Store.logout(); location.hash = "#/"; render(); break;
      case "list-reset": {
        const sort=document.getElementById("list-sort"); if(sort) sort.value="name:asc";
        document.querySelectorAll(".list-filter").forEach(f=>{f.value="";});
        applyListControls(); break;
      }
      case "new": openForm(el.dataset.type); break;
      case "quick-create-ref": startQuickCreate(el.dataset.ref, el.dataset.field, el.dataset.mode, el.dataset.filter, el.dataset.source); break;
      case "multi-remove": {
        const form = document.getElementById("entity-form");
        const input = form && form.querySelector('[data-multi="' + el.dataset.field + '"][value="' + CSS.escape(el.dataset.value) + '"]');
        if (input) { input.checked = false; refreshMultiSelect(el.dataset.field); }
        break;
      }
      case "transform-development": showTransformDialog(el.dataset.id); break;
      case "confirm-transform": { const id = el.dataset.id; const kind = document.getElementById("transform-kind").value; transformDevelopment(id, kind); break; }
      case "edit": openForm(el.dataset.type, el.dataset.id); break;
      case "adddoc": openForm("documents", null, { linkedType: el.dataset.type, linkedId: el.dataset.id }); break;
      case "download-document": {
        Api.createSignedFileUrl(el.dataset.path).then((url) => window.open(url, "_blank", "noopener")).catch((err) => toast(err.message || "Download non riuscito.", "err"));
        break;
      }
      case "addlink": openForm("links", null, { fromType: el.dataset.type, fromId: el.dataset.id }); break;
      case "quote-new": openForm("payments", null, { memberId: el.dataset.id }); break;
      case "del": {
        const type = el.dataset.type, id = el.dataset.id;
        const confirmMessage = type === "documents"
          ? "Eliminare definitivamente questo documento e il relativo file dall’archivio? L’operazione non può essere annullata."
          : "Eliminare questa scheda? L’operazione non può essere annullata.";
        confirmBox(confirmMessage, async function () {
          try {
            await Api.remove(type, id);
            render();
            toast(type === "documents" ? "Documento eliminato dall’archivio." : "Scheda eliminata correttamente.", "ok");
          } catch (err) {
            render();
            toast("Eliminazione non riuscita: " + (err && err.message ? err.message : err), "err");
          }
        });
        break;
      }
      case "confirm-yes": { const cb = pendingConfirm; closeModal(); if (cb) cb(); break; }
      case "contact-import-template": contactImportTemplate(); break;
      case "member-import-template": memberImportTemplate(); break;
      case "member-import-open": { const input=document.getElementById("member-import-file"); if(input)input.click(); break; }
      case "confirm-member-import": {
        const rows=(pendingMemberImport||[]).filter(x=>!x.errors.length);
        if(!rows.length){toast("Non ci sono soci validi da importare.","err");break;}
        el.disabled=true; el.textContent="Importazione in corso…";
        (async function(){
          const payload=rows.map(x=>({
            source_row:x.sourceRow, name:x.name, email:x.email||null, contact_kind:x.kind,
            member_type:x.memberType, join_date:x.joinDate, member_status:x.memberStatus, certainty:x.certainty, member_notes:x.memberNotes,
            year:x.year, payment_type:x.paymentType, amount_due:x.amountDue, amount_paid:x.amountPaid,
            due_date:x.dueDate, paid_date:x.paidDate, payment_status:x.paymentStatus, receipt:x.receipt, payment_notes:x.paymentNotes
          }));
          const result=await Api.rpc("import_members_batch",{p_rows:payload});
          await Promise.all(["contacts","members","payments"].map(type=>Api.refreshEntityCache(type)));
          pendingMemberImport=null; closeModal(); render();
          const msg="Importati "+(result.members_created||0)+" soci, "+(result.contacts_created||0)+" nuovi contatti e "+(result.payments_created||0)+" quote.";
          toast(msg,"ok");
          if(result.skipped&&result.skipped.length)alert("Alcune righe sono state ignorate:\n"+result.skipped.slice(0,15).map(x=>"Riga "+x.source_row+": "+x.name+" — "+x.reason).join("\n"));
        })().catch(err=>{el.disabled=false;el.textContent="Riprova importazione";toast("Importazione non completata: "+(err.message||err),"err");});
        break;
      }
      case "contact-import-open": { const input=document.getElementById("contact-import-file"); if(input)input.click(); break; }
      case "confirm-contact-import": {
        const rows=(pendingContactImport||[]).filter(x=>!x.errors.length);
        if(!rows.length){toast("Non ci sono contatti validi da importare.","err");break;}
        el.disabled=true;
        (async function(){
          let imported=0, failed=[];
          for(const row of rows){
            try { await Store.create("contacts",{kind:row.kind,name:row.name,email:row.email||null,phone:row.phone||null,address:row.address||null,website:row.website||null,role:row.role||null,tagsText:row.tagsText||null,description:row.description||null,notes:row.notes||null,certainty:row.certainty||"Da verificare"}); imported++; }
            catch(err){failed.push("Riga "+row.row+": "+err.message);}
          }
          pendingContactImport=null; closeModal(); render();
          toast("Importati "+imported+" contatti"+(failed.length?"; "+failed.length+" non importati.":"."),failed.length?"err":"ok");
          if(failed.length) alert("Alcune righe non sono state importate:\\n"+failed.slice(0,10).join("\\n"));
        })().catch(err=>{el.disabled=false;toast("Errore durante l'importazione: "+err.message,"err");});
        break;
      }
      case "export-type": {
        const type = el.dataset.type, s = S[type];
        const fields = Store.visibleFields(type);
        downloadCSV(type + ".csv", fields.map((f) => f.label),
          Store.list(type).map((r) => fields.map((f) => {
            const v = r[f.key];
            if (f.type === "ref") return Store.labelFor(f.ref, v);
            if (f.type === "multi-ref") return (v || []).map((x) => Store.labelFor(f.ref, x)).join("; ");
            return Array.isArray(v) ? v.join("; ") : (v === null || v === undefined ? "" : v);
          })));
        break;
      }
      case "export-report": { const r = getReport(el.dataset.id); if (r) { const d = r.build(); downloadCSV(r.id + ".csv", d.headers, d.rows); } break; }
      case "print-report": { const r = getReport(el.dataset.id); if (r) { const d = r.build(); printReport(r.title, d.headers, d.rows); } break; }
      case "export-assembly-summary": exportAssemblyFullCSV(); break;
      case "print-assembly-summary": printAssemblyFullReport(); break;
      case "export-audit": downloadCSV("registro-attivita.csv", ["Data", "Utente", "Operazione", "Sezione", "Scheda"],
        Store.state.audit.map((a) => [new Date(a.ts).toLocaleString("it-IT"), a.user, a.action, a.type, a.target])); break;
      case "export-json": downloadText("copia-sicurezza-crm.json", Store.exportAll(), "application/json"); toast("Copia di sicurezza scaricata.", "ok"); break;
      case "import-json": document.getElementById("import-file").click(); break;
      case "field-add": openFieldEditor(el.dataset.type, null); break;
      case "field-edit": openFieldEditor(el.dataset.type, el.dataset.key); break;
      case "field-save": {
        const type = el.dataset.type, key = el.dataset.key || "";
        const label = (document.getElementById("managed-field-label")?.value || "").trim();
        const custom = el.dataset.custom === "1";
        const base = (S[type]?.fields || []).find(f => f.key === key);
        const fieldType = custom ? document.getElementById("managed-field-type").value : (base?.type || "text");
        const options = fieldType === "select" && custom
          ? document.getElementById("managed-field-options").value.split("\n").map(x=>x.trim()).filter(Boolean)
          : [];
        if (!label) { toast("Inserisci il nome del campo.", "err"); break; }
        if (fieldType === "select" && custom && !options.length) { toast("Inserisci almeno un’opzione per il campo a scelta.", "err"); break; }
        const fieldKey = key || ("custom_" + label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"") + "_" + Store.uid().slice(0,6));
        const old = Store.getFieldDefinitions(type).find(d=>d.fieldKey===key) || {};
        try {
          await Store.saveFieldDefinition({
            entityType:type, fieldKey, label, fieldType, options,
            required:!!document.getElementById("managed-field-required").checked,
            fullWidth:!!document.getElementById("managed-field-full").checked,
            sortOrder:old.sortOrder || (S[type]?.fields.length || 0) + Store.getFieldDefinitions(type).length,
            isCustom:custom, archived:false
          });
          closeModal(); render(); toast("Campo salvato e condiviso.", "ok");
        } catch(err) { toast("Impossibile salvare il campo: " + err.message, "err"); }
        break;
      }
      case "field-delete": {
        const type=el.dataset.type, key=el.dataset.key, custom=el.dataset.custom==="1";
        let count=0;
        try { if(custom) count=await Store.countFieldValues(type,key); }
        catch(err) { toast("Non è stato possibile verificare i dati collegati: "+err.message,"err"); break; }
        const message = custom
          ? "Eliminare definitivamente questo campo personalizzato? Verranno cancellati anche i "+count+" valori registrati nelle schede. L’operazione non può essere annullata."
          : "Rimuovere questo campo di sistema dal modulo? Il campo non sarà più compilabile né visibile, ma i valori già presenti nelle schede resteranno conservati nel database.";
        confirmBox(message, async function(){
          try { await Store.removeFieldDefinition(type,key); render(); toast(custom?"Campo e relativi valori eliminati.":"Campo rimosso dal modulo; i dati storici sono conservati.","ok"); }
          catch(err){toast("Eliminazione non riuscita: "+err.message,"err");}
        });
        break;
      }
      case "field-reactivate": {
        const type=el.dataset.type,key=el.dataset.key;
        const def=Store.getFieldDefinitions(type).find(d=>d.fieldKey===key);
        if(!def) { toast("Configurazione del campo non trovata.","err"); break; }
        try { await Store.saveFieldDefinition(Object.assign({},def,{archived:false})); render(); toast("Campo riattivato.","ok"); }
        catch(err){toast("Riattivazione non riuscita: "+err.message,"err");}
        break;
      }
      case "save-labels": {
        const labels = {};
        document.querySelectorAll("[data-label-key]").forEach(input => { const key = input.dataset.labelKey; const value = input.value.trim(); if (value) labels[key] = value; });
        try { await Store.saveSharedLabels(labels); applyCustomLabels(); toast("Nomenclature condivise salvate.", "ok"); render(); } catch (err) { toast("Impossibile salvare: " + err.message, "error"); }
        break;
      }
      case "reset-labels": {
        try { await Store.saveSharedLabels({}); applyCustomLabels(); toast("Nomenclature originali ripristinate.", "ok"); render(); } catch (err) { toast("Impossibile ripristinare: " + err.message, "error"); }
        break;
      }
      case "save-options": {
        const val = document.getElementById("settings-member-types").value.split("\n").map((x) => x.trim()).filter(Boolean);
        Store.setOptions("memberType", val); toast("Categorie salvate.", "ok"); render(); break;
      }
      case "clear-demo": confirmBox("Rimuovere tutte le schede di esempio? Gli account restano invariati.", function () {
        Store.clearDemoRecords(); render(); toast("Dati di esempio rimossi.", "ok");
      }); break;
      case "reset-all": confirmBox("Cancellare tutti i dati e ricominciare da zero? Questa operazione non può essere annullata.", function () {
        Store.resetAll(); location.hash = "#/"; render(); toast("Progetto ripristinato.", "ok");
      }); break;
    }
  }
  function onSubmit(e) {
    const f = e.target;
    if (f.id === "entity-form") { e.preventDefault(); saveForm(); return; }
    if (f.id === "login-form") {
      e.preventDefault();
      const fd = new FormData(f);
      const button = f.querySelector('button[type="submit"]');
      if (button) { button.disabled = true; button.textContent = "Accesso in corso…"; }
      Store.login(String(fd.get("email") || "").trim().toLowerCase(), String(fd.get("password") || "")).then(function () {
        location.hash = "#/";
        render();
      }).catch(function (err) {
        toast(err && err.message ? err.message : "Accesso non riuscito. Verifica email e password.", "err");
        if (button) { button.disabled = false; button.textContent = "Accedi"; }
      });
      return;
    }
    if (f.id === "reset-form") {
      e.preventDefault();
      const fd = new FormData(f);
      const button = f.querySelector('button[type="submit"]');
      if (button) { button.disabled = true; button.textContent = "Invio in corso…"; }
      Api.resetPassword(String(fd.get("email") || "")).then(function () {
        toast("Se l'indirizzo è associato a un account, riceverai un'email con il link per reimpostare la password.", "ok");
        if (button) { button.disabled = false; button.textContent = "Invia link per reimpostare la password"; }
      }).catch(function (err) {
        toast(err.message || "Non è stato possibile inviare l'email.", "err");
        if (button) { button.disabled = false; button.textContent = "Invia link per reimpostare la password"; }
      });
      return;
    }
    if (f.id === "recovery-form") {
      e.preventDefault();
      const fd = new FormData(f);
      const password = String(fd.get("password") || "");
      const confirmPassword = String(fd.get("confirmPassword") || "");
      if (password !== confirmPassword) { toast("Le due password non coincidono.", "err"); return; }
      const button = f.querySelector('button[type="submit"]');
      if (button) { button.disabled = true; button.textContent = "Salvataggio…"; }
      Api.updatePassword(password).then(function () {
        toast("Password aggiornata. Ora puoi accedere.", "ok");
        render();
      }).catch(function (err) {
        toast(err.message || "Non è stato possibile aggiornare la password.", "err");
        if (button) { button.disabled = false; button.textContent = "Salva nuova password"; }
      });
      return;
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t && t.id === "field-manager-section") { fieldManagerSection = t.value; renderSettings(); return; }
    if (t && t.id === "managed-field-type") { const box=document.getElementById("managed-options-wrap"); if(box) box.style.display=t.value==="select"?"":"none"; return; }
    if (t && (t.id === "list-sort" || (t.matches && t.matches(".list-filter")))) { applyListControls(); return; }
    if (t && t.matches && t.matches('input[type="checkbox"][data-multi]')) {
      refreshMultiSelect(t.dataset.multi);
      return;
    }
    if (t.id === "report-period-mode") {
      reportPeriod.mode = t.value === "custom" ? "custom" : "year";
      renderReports("assemblea");
      return;
    }
    if (t.id === "report-period-year") {
      reportPeriod.year = Math.max(2000, Math.min(2100, Number(t.value) || new Date().getFullYear()));
      renderReports("assemblea");
      return;
    }
    if (t.id === "report-period-from" || t.id === "report-period-to") {
      const from = document.getElementById("report-period-from");
      const to = document.getElementById("report-period-to");
      reportPeriod.from = from ? from.value : reportPeriod.from;
      reportPeriod.to = to ? to.value : reportPeriod.to;
      renderReports("assemblea");
      return;
    }
    if (t.dataset && t.dataset.fileInput && t.files && t.files.length) {
      const files = Array.from(t.files);
      const tooLarge = files.find(file => file.size > 10 * 1024 * 1024);
      if (tooLarge) {
        toast("Il file " + tooLarge.name + " supera il limite di 10 MB. Nessun file è stato caricato.", "err");
        t.value = "";
        return;
      }
      const nameInput = document.querySelector('#entity-form [name="fileName"]');
      if (nameInput && files.length === 1 && !nameInput.value) nameInput.value = files[0].name;
      toast(files.length + (files.length === 1 ? " file selezionato." : " file selezionati. Premi Salva per caricarli."), "ok");
      return;
    }
    if (t.matches && t.tagName === "SELECT" && document.querySelector('#entity-form select[data-ref-source="' + t.name + '"]')) refreshDynamicSelects();
    if (t.id === "member-import-file" && t.files && t.files[0]) {
      const file=t.files[0];
      if(file.size>5000000){toast("Il file supera il limite di 5 MB.","err");t.value="";return;}
      const reader=new FileReader();
      reader.onload=function(){
        try { const parsed=parseMemberCSV(String(reader.result||"")); showMemberImportPreview(prepareMemberImport(parsed)); }
        catch(err){toast("Impossibile leggere il CSV: "+err.message,"err");}
        t.value="";
      };
      reader.readAsText(file,"UTF-8");
      return;
    }
    if (t.id === "contact-import-file" && t.files && t.files[0]) {
      const file=t.files[0];
      if(file.size>5000000){toast("Il file supera il limite di 5 MB.","err");t.value="";return;}
      const reader=new FileReader();
      reader.onload=function(){
        try { const parsed=parseContactCSV(String(reader.result||"")); showContactImportPreview(prepareContactImport(parsed)); }
        catch(err){toast("Impossibile leggere il CSV: "+err.message,"err");}
        t.value="";
      };
      reader.readAsText(file,"UTF-8");
      return;
    }
    if (t.id === "import-file" && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = function () {
        try { Store.importData(String(reader.result)); location.hash = "#/"; render(); toast("Dati ripristinati correttamente.", "ok"); }
        catch (err) { toast("File non valido: " + err.message, "err"); }
      };
      reader.readAsText(t.files[0]);
    }
  }
  function onInput(e) {
    const t = e.target;
    if (t && t.dataset && t.dataset.multiSearch) {
      const key = t.dataset.multiSearch;
      const root = t.closest("[data-multi-select]");
      const q = t.value.trim().toLocaleLowerCase("it");
      if (root) root.querySelectorAll('[data-multi-option="' + key + '"]').forEach(function (row) {
        row.hidden = q && !row.dataset.search.includes(q);
      });
      return;
    }
    if (t.id === "engagement-member-search") {
      const wrap = document.getElementById("engagement-table-wrap");
      if (wrap) wrap.hidden = false;
      const q = t.value.trim().toLocaleLowerCase("it");
      const rows = wrap ? Array.from(wrap.querySelectorAll("tbody tr")) : [];
      let visible = 0;
      rows.forEach(function (tr) { const show = !q || (tr.dataset.search || "").includes(q); tr.hidden = !show; if (show) visible++; });
      const count = document.getElementById("engagement-result-count");
      if (count) count.textContent = visible + (visible === 1 ? " socio" : " soci") + (q ? " trovati" : "");
      return;
    }
    if (t.id === "global-search") { globalTerm = t.value; applyFilter(); }
  }
  function onKey(e) {
    if (e.key === "Escape") closeModal();
    if (e.key === "Enter" && e.target.id === "global-search") { e.preventDefault(); go("#/search"); }
  }

  function init() {
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("change", onChange);
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey);
    document.addEventListener("scroll", rememberSidebarScroll, true);
    window.addEventListener("hashchange", render);
    if (!location.hash) location.hash = "#/";
    const root = document.getElementById("root");
    if (root) root.innerHTML = '<div class="startup-screen"><div class="startup-mark">A</div><div class="startup-title">Fondazione Ampioraggio</div><div class="startup-subtitle">CRM · memoria organizzativa e relazionale</div><div class="startup-status">Ripristino della sessione in corso…</div></div>';
    appReady = false;
    Store.init().then(function () { appReady = true; render(); }).catch(function (err) {
      console.error("[CRM] Inizializzazione non riuscita:", err);
      appReady = true;
      if (root) root.innerHTML = '<div class="startup-screen"><div class="startup-mark">A</div><div class="startup-title">Connessione non disponibile</div><div class="startup-status">Non è stato possibile collegarsi al servizio dati. Riprova tra poco.</div></div>';
    });
  }

  window.UI = { init: init, render: render, toast: toast, go: go };
})();
