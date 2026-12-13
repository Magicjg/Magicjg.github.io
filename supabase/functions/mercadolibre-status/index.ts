import { preflightResponse, jsonResponse } from "../_shared/http.ts";
import { authenticatedUserId, adminClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse(request);
  if (request.method !== "GET") return jsonResponse(request, { error: "Usa GET para consultar el estado." }, 405);

  try {
    const userId = await authenticatedUserId(request);
    const { data, error } = await adminClient()
      .from("mercadolibre_connections")
      .select("meli_user_id, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("No pude consultar el estado de Mercado Libre.");
    return jsonResponse(request, { connected: Boolean(data), meliUserId: data?.meli_user_id ?? null });
  } catch (error) {
    return jsonResponse(request, { error: error instanceof Error ? error.message : "Error al consultar el estado." }, 401);
  }
});
