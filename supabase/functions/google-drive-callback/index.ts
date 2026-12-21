// Google Drive OAuth backend for CRM-FAR.
// Secrets required in Supabase Edge Functions:
// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, DRIVE_TOKEN_ENCRYPTION_KEY (base64-encoded 32-byte key).
// Uses Supabase's built-in SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

const requiredEnv = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
};

const supabaseUrl = () => requiredEnv("SUPABASE_URL").replace(/\/$/, "");
const serviceKey = () => requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
const redirectUri = () => `${supabaseUrl()}/functions/v1/google-drive-callback`;

async function adminRest(path: string, init: RequestInit = {}) {
  const key = serviceKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Supabase backend request failed (${response.status}): ${body.slice(0, 300)}`);
  return body ? JSON.parse(body) : null;
}

async function authenticatedUser(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) throw new Error("Autenticazione CRM richiesta.");
  const response = await fetch(`${supabaseUrl()}/auth/v1/user`, {
    headers: { apikey: (Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || requiredEnv("SUPABASE_ANON_KEY")), Authorization: auth },
  });
  if (!response.ok) throw new Error("Sessione CRM non valida o scaduta.");
  return await response.json();
}

function randomBase64(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  data.forEach((v) => binary += String.fromCharCode(v));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function decodeBase64(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function encodeBase64(value: Uint8Array) {
  let binary = "";
  value.forEach((v) => binary += String.fromCharCode(v));
  return btoa(binary);
}

async function encryptRefreshToken(token: string) {
  const rawKey = decodeBase64(requiredEnv("DRIVE_TOKEN_ENCRYPTION_KEY"));
  if (rawKey.length !== 32) throw new Error("DRIVE_TOKEN_ENCRYPTION_KEY deve contenere 32 byte codificati Base64.");
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token));
  return { ciphertext: encodeBase64(new Uint8Array(encrypted)), iv: encodeBase64(iv) };
}

async function startOAuth(req: Request) {
  const user = await authenticatedUser(req);
  const state = randomBase64(32);
  const stateHash = await sha256(state);
  await adminRest("google_drive_oauth_states", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      state_hash: stateHash,
      user_id: user.id,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    }),
  });
  const params = new URLSearchParams({
    client_id: requiredEnv("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email https://www.googleapis.com/auth/drive.file",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return json({ authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
}

async function handleCallback(url: URL) {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const googleError = url.searchParams.get("error");
  if (googleError) return htmlPage("Autorizzazione non completata", "Google non ha autorizzato il collegamento. Puoi chiudere questa finestra e riprovare dal CRM.", 400);
  if (!code || !state) return htmlPage("Richiesta non valida", "Mancano i parametri OAuth. Avvia il collegamento dal CRM.", 400);

  const stateHash = await sha256(state);
  const consumed = await adminRest(
    `google_drive_oauth_states?state_hash=eq.${encodeURIComponent(stateHash)}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=user_id`,
    { method: "DELETE", headers: { Prefer: "return=representation" } },
  );
  if (!Array.isArray(consumed) || consumed.length !== 1) {
    return htmlPage("Sessione scaduta", "La richiesta di collegamento è scaduta o è già stata utilizzata. Torna al CRM e riprova.", 400);
  }

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: requiredEnv("GOOGLE_CLIENT_ID"),
      client_secret: requiredEnv("GOOGLE_CLIENT_SECRET"),
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok) {
    console.error("Google token exchange failed:", tokenData.error || tokenResponse.status);
    return htmlPage("Collegamento non riuscito", "Google non ha completato lo scambio delle credenziali. Verifica la configurazione OAuth e riprova.", 400);
  }
  if (!tokenData.refresh_token) {
    return htmlPage("Autorizzazione incompleta", "Google non ha restituito un token di rinnovo. Revoca l'accesso dell'app nelle impostazioni Google e ripeti il collegamento.", 400);
  }

  const userInfoResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userInfoResponse.ok) return htmlPage("Account non verificato", "Non è stato possibile verificare l'account Google autorizzato.", 400);
  const userInfo = await userInfoResponse.json();
  if (!userInfo.email || userInfo.verified_email !== true) {
    return htmlPage("Account non verificato", "Google non ha confermato l'indirizzo email dell'account.", 400);
  }

  const encrypted = await encryptRefreshToken(tokenData.refresh_token);
  const connection = {
    id: 1,
    account_email: userInfo.email,
    refresh_token_ciphertext: encrypted.ciphertext,
    refresh_token_iv: encrypted.iv,
    scopes: String(tokenData.scope || "").split(" ").filter(Boolean),
    connected_by: consumed[0].user_id,
    connected_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  await adminRest("google_drive_connections?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(connection),
  });
  return htmlPage("Google Drive collegato", `L'account ${escapeHtml(userInfo.email)} è stato autorizzato. Puoi chiudere questa finestra e tornare al CRM.`);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function htmlPage(title: string, message: string, status = 200) {
  return new Response(`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#243044"><h1>${escapeHtml(title)}</h1><p>${message}</p></body></html>`, {
    status,
    headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    if (req.method === "GET" && (url.searchParams.has("code") || url.searchParams.has("error"))) {
      return await handleCallback(url);
    }
    if (req.method !== "POST") return json({ error: "Metodo non supportato." }, 405);
    const body = await req.json().catch(() => ({}));
    if (body.action === "start") return await startOAuth(req);
    return json({ error: "Azione non riconosciuta." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Errore interno.";
    console.error("google-drive-oauth:", message);
    const status = /Autenticazione|Sessione CRM/.test(message) ? 401 : 500;
    return json({ error: status === 500 ? "Configurazione OAuth non completa o errore del servizio." : message }, status);
  }
});
