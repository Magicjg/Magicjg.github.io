import { preflightResponse, redirectResponse, jsonResponse } from "../_shared/http.ts";
import { authenticatedUserId, adminClient, requireApproved } from "../_shared/supabase.ts";

const encoder = new TextEncoder();

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64Url(randomBytes);
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

function callbackUrl(): string {
  const configured = Deno.env.get("MELI_REDIRECT_URI");
  if (!configured) throw new Error("Falta configurar MELI_REDIRECT_URI en Supabase.");
  return configured;
}

function returnToApp(result: "connected" | "error"): string {
  const appUrl = Deno.env.get("APP_URL");
  if (!appUrl) throw new Error("Falta configurar APP_URL.");
  return `${appUrl.replace(/\/$/, "")}/radar.html?meli=${result}`;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse(request);

  const url = new URL(request.url);
  const action = url.searchParams.get("action");
  const admin = adminClient();

  if (action === "start" && request.method === "POST") {
    try {
      const userId = await authenticatedUserId(request);
      const clientId = Deno.env.get("MELI_CLIENT_ID");
      if (!clientId || !Deno.env.get("MELI_CLIENT_SECRET")) {
        return jsonResponse(request, { error: "La conexión con Mercado Libre aún no está habilitada." }, 503);
      }

      const state = crypto.randomUUID();
      const { verifier, challenge } = await createPkcePair();
      const { error } = await admin.from("mercadolibre_oauth_states").upsert({
        state: await sha256(state),
        code_verifier: verifier,
        user_id: userId,
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw new Error("No pude iniciar la conexión segura con Mercado Libre.");

      const authorizeUrl = new URL("https://auth.mercadolibre.com.mx/authorization");
      authorizeUrl.searchParams.set("response_type", "code");
      authorizeUrl.searchParams.set("client_id", clientId);
      authorizeUrl.searchParams.set("redirect_uri", callbackUrl());
      authorizeUrl.searchParams.set("state", state);
      authorizeUrl.searchParams.set("scope", "offline_access read");
      authorizeUrl.searchParams.set("code_challenge", challenge);
      authorizeUrl.searchParams.set("code_challenge_method", "S256");
      return jsonResponse(request, { authorizationUrl: authorizeUrl.toString() });
    } catch (error) {
      return jsonResponse(request, { error: error instanceof Error ? error.message : "No se pudo iniciar OAuth." }, 400);
    }
  }

  if ((action === "callback" || !action) && request.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");
    if (!state || state.length !== 36 || !code || code.length > 2048 || oauthError) return redirectResponse(request, returnToApp("error"));

    try {
      const { data: stateRow, error: stateError } = await admin
        .from("mercadolibre_oauth_states")
        .delete()
        .eq("state", await sha256(state))
        .select("state, user_id, expires_at, code_verifier")
        .maybeSingle();
      if (stateError || !stateRow || Date.parse(stateRow.expires_at) < Date.now()) {
        return redirectResponse(request, returnToApp("error"));
      }

      await requireApproved(stateRow.user_id);
      const clientId = Deno.env.get("MELI_CLIENT_ID");
      const clientSecret = Deno.env.get("MELI_CLIENT_SECRET");
      if (!clientId || !clientSecret) throw new Error("Falta configurar la aplicación de Mercado Libre.");

      const form = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: callbackUrl(),
        code_verifier: stateRow.code_verifier,
      });
      const tokenResponse = await fetch("https://api.mercadolibre.com/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.access_token || !tokens.refresh_token || !(Number(tokens.expires_in) > 0)) {
        throw new Error("Mercado Libre no autorizó la conexión. Verifica el redirect URI y las credenciales.");
      }

      const { error: saveError } = await admin.from("mercadolibre_connections").upsert({
        user_id: stateRow.user_id,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString(),
        meli_user_id: tokens.user_id ?? null,
        updated_at: new Date().toISOString(),
      });
      if (saveError) throw new Error("No pude guardar la conexión de forma segura.");
      return redirectResponse(request, returnToApp("connected"));
    } catch {
      return redirectResponse(request, returnToApp("error"));
    }
  }

  return jsonResponse(request, { error: "Ruta o método no válido." }, 404);
});
