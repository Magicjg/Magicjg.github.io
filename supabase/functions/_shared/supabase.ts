import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function authenticatedUserId(request: Request): Promise<string> {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) throw new Error("Inicia sesión para continuar.");

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) throw new Error("Falta configurar la autenticación de Supabase.");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("La sesión no es válida o expiró.");
  await requireApproved(data.user.id);
  return data.user.id;
}

export async function requireApproved(userId: string): Promise<void> {
  const { data, error } = await adminClient().rpc("radar_enabled", { member_id: userId });
  if (error || data !== true) throw new Error("Tu cuenta no tiene acceso autorizado a Radar.");
}
