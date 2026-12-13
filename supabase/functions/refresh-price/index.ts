import { preflightResponse, jsonResponse } from "../_shared/http.ts";
import { accessTokenForUser, fetchMercadoLibreItem, savePriceObservation } from "../_shared/mercadolibre.ts";
import { authenticatedUserId, adminClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse(request);
  if (request.method !== "POST") return jsonResponse(request, { error: "Usa POST para consultar el precio." }, 405);

  try {
    const userId = await authenticatedUserId(request);
    const { productId } = await request.json();
    if (typeof productId !== "string") return jsonResponse(request, { error: "Falta el identificador del producto." }, 400);

    const admin = adminClient();
    const { data: product, error } = await admin
      .from("products")
      .select("id, user_id, external_id, active, last_checked_at")
      .eq("id", productId)
      .eq("user_id", userId)
      .eq("active", true)
      .maybeSingle();
    if (error || !product) return jsonResponse(request, { error: "No encontré ese producto activo." }, 404);
    if (product.last_checked_at && Date.now() - Date.parse(product.last_checked_at) < 30_000) {
      return jsonResponse(request, { error: "Espera unos segundos antes de volver a consultar este producto." }, 429);
    }

    const token = await accessTokenForUser(admin, userId);
    const item = await fetchMercadoLibreItem(product.external_id, token);
    await savePriceObservation(admin, product.id, item);
    return jsonResponse(request, { price: item.price, currency: item.currency_id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo consultar el precio.";
    return jsonResponse(request, { error: message }, /sesión|inicia sesión/i.test(message) ? 401 : 400);
  }
});
