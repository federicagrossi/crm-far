/* Verifica automatica della web app CRM.
   node main.js --screenshot file.png     -> apre l'app, disegna ~120 frame, salva PNG, esce
   node main.js --self-test file.json     -> guida l'app come un utente, salva i risultati, esce
   Non avvia server: apre solo Chrome in modalità headless e lo chiude. */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const APP_HTML = path.join(__dirname, "index.html");
const APP_URL = "file:///" + APP_HTML.replace(/\\/g, "/").replace(/ /g, "%20");
const MECHANICS_FILE = path.join(__dirname, "mechanics.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Valori reali letti con native_function_pseudocode dal programma originale
   (chrome_proxy.exe, Deep mode): il build li verifica a ogni self-test. */
const ORIGINAL_EXPECTED = {
  "Maximum trace buffers":              { value: 128,        address: "0x140034bd0" },
  "Minimum trace buffer size":          { value: 256,        address: "0x140034bd0" },
  "Maximum trace buffer size":          { value: 65536,      address: "0x140034bd0" },
  "Trace buffer size alignment":        { value: 4,          address: "0x140034bd0" },
  "Minimum trace buffer cap":           { value: 131072,     address: "0x140034bd0" },
  "Maximum trace duration":             { value: 604800000,  address: "0x140034bd0" },
  "Maximum trigger timeout":            { value: 604800000,  address: "0x140034bd0" },
  "Maximum trigger mode":               { value: 4,          address: "0x140034bd0" },
  "Maximum concurrent trace sessions":  { value: 14,         address: "0x140034bd0" },
  "Priority boost flag bit":            { value: 40,         address: "0x140034bd0" },
  "Minimum timer delay":                { value: 10,         address: "0x1401f4a70" },
  "Maximum timer delay":                { value: 2147483647, address: "0x1401f4a70" },
  "Message loop work message":          { value: 1025,       address: "0x140101140" },
  "WM_QUIT error message":              { value: 18,         address: "0x140086760" },
  "Completion post byte count":         { value: 0,          address: "0x1401018f0" },
  "Message window class size":          { value: 80,         address: "0x14009e540" },
  "Message window allocation":          { value: 48,         address: "0x140086340" },
  "Error text buffer":                  { value: 100,        address: "0x140181df0" },
  "Running trace session states":       { value: "1 or 2",   address: "0x140199610" },
  "Trace source config record stride":  { value: 120,        address: "0x140199610" },
  "Invalidated generation value":       { value: 4294967295, address: "0x140026010" },
  "Expected first argument length":     { value: 16,         address: "0x14001ca00" }
};

function checkOriginalMechanics() {
  try {
    const mech = JSON.parse(fs.readFileSync(MECHANICS_FILE, "utf8"));
    const original = (mech.values || []).filter((v) => v.group === "original_program");
    const expectedNames = Object.keys(ORIGINAL_EXPECTED);
    const bad = expectedNames.filter((name) => {
      const v = original.find((x) => x.name === name);
      const e = ORIGINAL_EXPECTED[name];
      if (!v || v.value !== e.value || String(v.address || "").toLowerCase() !== e.address) return true;
      /* La formula e l'id della prova devono venire dallo pseudocodice, non da una stima. */
      return !v.formula || !/^ev_[0-9a-f]+$/.test(String(v.evidence_id || "")) ||
        String(v.source || "").indexOf("native_function_pseudocode") < 0;
    });
    const addresses = new Set(original.map((v) => String(v.address || "").toLowerCase()).filter(Boolean));
    const ok = bad.length === 0 && original.length >= expectedNames.length && addresses.size >= 11;
    return {
      ok: ok,
      detail: ok
        ? "valori reali dell'originale verificati: " + original.length + " valori, " + addresses.size + " funzioni con indirizzo, formule e prove decompilate"
        : "valori reali mancanti o errati: " + (bad.join(", ") || "indirizzi insufficienti")
    };
  } catch (e) { return { ok: false, detail: String(e) }; }
}

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ].filter(Boolean);
  for (const p of candidates) { try { if (fs.existsSync(p)) return p; } catch (_) {} }
  throw new Error("Chrome non trovato: imposta CHROME_PATH con il percorso di chrome.exe");
}

async function startBrowser() {
  const exe = chromePath();
  const port = 20000 + Math.floor(Math.random() * 30000);
  const profile = path.join(os.tmpdir(), "crm-verify-" + process.pid);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
  const child = spawn(exe, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=" + port, "--user-data-dir=" + profile,
    "--window-size=1440,900", APP_URL
  ], { stdio: "ignore" });

  let ws = null, seq = 0;
  const waiting = new Map();
  function send(method, params) {
    return new Promise((resolve, reject) => {
      const n = ++seq;
      const timer = setTimeout(function () {
        if (waiting.has(n)) { waiting.delete(n); reject(new Error("Timeout: " + method)); }
      }, 15000);
      waiting.set(n, { resolve: resolve, reject: reject, timer: timer });
      try { ws.send(JSON.stringify({ id: n, method: method, params: params || {} })); }
      catch (e) { clearTimeout(timer); waiting.delete(n); reject(e); }
    });
  }
  async function js(expression) {
    const r = await send("Runtime.evaluate", { expression: expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const res = await fetch("http://127.0.0.1:" + port + "/json/list");
      const list = await res.json();
      const target = list.find((t) => t.type === "page" && t.url.indexOf("index.html") >= 0);
      if (target) {
        ws = new WebSocket(target.webSocketDebuggerUrl);
        let opened = false;
        await Promise.race([
          new Promise((resolve, reject) => {
            ws.onopen = function () { opened = true; resolve(); };
            ws.onerror = function (e) { if (!opened) reject(e); };
          }),
          new Promise((resolve, reject) => setTimeout(function () {
            if (!opened) reject(new Error("Timeout connessione Chrome")); else resolve();
          }, 10000))
        ]);
        ws.onmessage = (ev) => {
          const msg = JSON.parse(ev.data);
          const w = waiting.get(msg.id);
          if (w) { clearTimeout(w.timer); waiting.delete(msg.id); if (msg.error) w.reject(new Error(JSON.stringify(msg.error))); else w.resolve(msg.result); }
        };
      }
    } catch (_) {}
    if (!ws) await sleep(200);
  }
  if (!ws) { child.kill(); throw new Error("Chrome non raggiungibile"); }
  await send("Page.enable"); await send("Runtime.enable");
  await sleep(500);
  return {
    child, ws, js, send,
    close: function () { try { ws.close(); } catch (_) {} child.kill(); }
  };
}

async function login(b) {
  await b.js(`(() => {
    var p = document.querySelector('#login-form [name=password]');
    if (p) { p.value='admin'; document.getElementById('login-form').requestSubmit(); }
    return true;
  })()`);
  await sleep(350);
  const ok = await b.js("!!document.querySelector('.app-shell')");
  if (!ok) {
    await b.js(`(() => {
      var f=document.getElementById('setup-form');
      if(f){f.querySelector('[name=name]').value='Verifica';f.querySelector('[name=password]').value='admin';f.requestSubmit();}
      return true;
    })()`);
    await sleep(300);
  }
}
async function nav(b, hash) { await b.js("location.hash=" + JSON.stringify(hash) + "; true"); await sleep(160); }

async function screenshot(file) {
  const b = await startBrowser();
  try {
    await login(b);
    await nav(b, "#/");
    await sleep(2000); // circa 120 frame disegnati
    const shot = await b.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
    console.log("Screenshot salvato: " + file);
    return 0;
  } finally { b.close(); }
}

async function selfTest(file) {
  const results = [];
  const add = (step, passed, detail) => results.push({ step: step, passed: !!passed, detail: String(detail) });
  const b = await startBrowser();
  try {
    await login(b);
    add("login", await b.js("!!document.querySelector('.app-shell')"), "accesso con account di esempio");

    const mech = checkOriginalMechanics();
    add("mechanics-original", mech.ok, mech.detail);

    await nav(b, "#/");
    const cards = await b.js("document.querySelectorAll('.card').length");
    add("hud", cards >= 8 && await b.js("document.getElementById('view').textContent.includes('Prossime scadenze')"),
      "cruscotto con " + cards + " indicatori, scadenze e attività recenti disegnati");

    const sidebarState = () => b.js(`(() => {
      const sb = document.querySelector('.sidebar'), btn = document.querySelector('[data-action=toggle-sidebar]'), main = document.querySelector('.main-wrap');
      return { has: !!(sb && btn), right: sb ? sb.getBoundingClientRect().right : -1,
               mainWidth: main ? Math.round(main.getBoundingClientRect().width) : 0 };
    })()`);
    const openState = await sidebarState();
    await b.js("document.querySelector('[data-action=toggle-sidebar]').click(); true");
    await sleep(360);
    const closedState = await sidebarState();
    await b.js("document.querySelector('[data-action=toggle-sidebar]').click(); true");
    await sleep(360);
    const reopenedState = await sidebarState();
    const scrollSet = await b.js(`(() => {
      const s = document.createElement('style'); s.id = 'sidebar-test-height';
      s.textContent = '.sidebar nav{min-height:1400px}'; document.head.appendChild(s);
      const sb = document.querySelector('.sidebar'); sb.scrollTop = 220; return sb.scrollTop;
    })()`);
    await nav(b, "#/reports");
    const scrollKept = await b.js("document.querySelector('.sidebar').scrollTop");
    await b.js("(() => { const s = document.getElementById('sidebar-test-height'); if (s) s.remove(); return true; })()");
    await b.js("document.querySelector('[data-action=toggle-sidebar]').click(); true");
    await sleep(80);
    await b.send("Page.reload", { ignoreCache: true }); await sleep(600);
    const afterReload = await b.js(`(() => {
      const shell = document.querySelector('.app-shell'), sb = document.querySelector('.sidebar');
      return { has: !!sb, collapsed: !!(shell && shell.classList.contains('sidebar-collapsed')) };
    })()`);
    await b.js("(() => { const btn = document.querySelector('[data-action=toggle-sidebar]'); if (btn) btn.click(); return true; })()");
    await sleep(80);
    await b.send("Emulation.setDeviceMetricsOverride", { width: 800, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(160);
    const narrow = await b.js(`(() => {
      const sb = document.querySelector('.sidebar'), main = document.querySelector('.main-wrap');
      const a = sb.getBoundingClientRect(), m = main.getBoundingClientRect();
      return { width: Math.round(a.width), mainLeft: Math.round(m.left), top: Math.round(a.top),
               direction: getComputedStyle(document.querySelector('.app-shell')).flexDirection };
    })()`);
    await b.send("Emulation.clearDeviceMetricsOverride");
    add("sidebar", openState.has && closedState.right <= 0 && closedState.mainWidth > openState.mainWidth + 150 &&
      reopenedState.right > 0 && reopenedState.mainWidth < closedState.mainWidth - 150 &&
      scrollSet > 100 && Math.abs(scrollKept - scrollSet) < 5 && afterReload.has && afterReload.collapsed &&
      narrow.direction === "row" && narrow.top === 0 && narrow.mainLeft === narrow.width && narrow.width > 150,
      "menu hamburger: sidebar a sinistra " + openState.right + "px -> " + closedState.right + "px -> " + reopenedState.right +
      "px, area centrale " + openState.mainWidth + " -> " + closedState.mainWidth + " -> " + reopenedState.mainWidth +
      "px, scorrimento " + scrollSet + " -> " + scrollKept + "px, chiusa dopo il ricaricamento, a sinistra anche a 800px (" + narrow.width + "px)");

    const types = ["contacts", "affiliations", "members", "payments", "activities", "opportunities", "calls", "projects", "events", "results", "documents", "links"];
    let rendered = 0, rows = 0;
    for (const t of types) {
      await nav(b, "#/list/" + t);
      const info = await b.js(`(() => ({h:!!document.querySelector('#view h1'), r:document.querySelectorAll('#view tbody tr').length}))()`);
      if (info.h) rendered++;
      rows += info.r;
    }
    add("move", rendered === types.length && rows > 0, "navigate(" + rendered + "/" + types.length + " sezioni, " + rows + " schede mostrate)");

    const before = await b.js("Store.list('contacts').length");
    await nav(b, "#/list/contacts");
    await b.js("document.querySelector('[data-action=new]').click(); true"); await sleep(120);
    const formOk = await b.js(`(() => {var f=document.getElementById('entity-form'); if(!f) return false;
      f.querySelector('[name=name]').value='Contatto verifica automatica';
      f.querySelector('[name=kind]').value='Persona';
      f.querySelector('[name=email]').value='verifica@esempio.it';
      f.requestSubmit(); return true;})()`);
    await sleep(200);
    const after = await b.js("Store.list('contacts').length");
    const newId = await b.js("Store.list('contacts')[0].id");
    await nav(b, "#/item/contacts/" + newId);
    const detail = await b.js("document.getElementById('view').textContent.includes('Contatto verifica automatica')");
    add("act", formOk && after === before + 1 && detail, "creata e aperta una nuova scheda contatto (" + before + " -> " + after + ")");

    await b.js("document.querySelector('[data-action=edit]').click(); true"); await sleep(120);
    await b.js(`(() => {var f=document.getElementById('entity-form');f.querySelector('[name=phone]').value='3339998888';f.requestSubmit();return true;})()`);
    await sleep(180);
    const edited = await b.js("(Store.list('contacts').find(x=>x.id==='" + newId + "')||{}).phone === '3339998888'");
    await b.js("Store.remove('contacts','" + newId + "'); true");

    await b.send("Page.reload", { ignoreCache: true }); await sleep(600);
    add("persistence", edited && await b.js("!!document.querySelector('.app-shell')"), "modifica salvata e sessione mantenuta dopo il ricaricamento");

    await nav(b, "#/reports/assemblea");
    const reportRows = await b.js("document.querySelectorAll('#view tbody tr').length");
    add("reports", reportRows >= 8, "report assemblea con " + reportRows + " righe");

    const payload = { version: 1, steps: results };
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(payload, null, 2));
    console.log("Self-test salvato: " + file);
    return results.every((r) => r.passed) ? 0 : 1;
  } finally { b.close(); }
}

async function main() {
  const args = process.argv.slice(2);
  const si = args.indexOf("--screenshot");
  const ti = args.indexOf("--self-test");
  if (si >= 0 && args[si + 1]) { const code = await screenshot(args[si + 1]); process.exit(code); }
  if (ti >= 0 && args[ti + 1]) { const code = await selfTest(args[ti + 1]); process.exit(code); }
  console.log("Uso: node main.js --screenshot file.png | --self-test file.json");
  process.exit(0);
}
main().catch((e) => { console.error(String(e)); process.exit(1); });
