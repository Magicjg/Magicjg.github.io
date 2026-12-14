import { preflightResponse, jsonResponse } from "../_shared/http.ts";
import { productPhoto, fetchMercadoLibreItem, parseMercadoLibreUrl, accessTokenForUser } from "../_shared/mercadolibre.ts";
import { authenticatedUserId, adminClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse(request);
  if (request.method !== "POST") return jsonResponse(request, { error: "Usa POST para agregar un producto." }, 405);

  try {
    const userId = await authenticatedUserId(request);
    const body = await request.json();
    const { itemId } = parseMercadoLibreUrl(body.url);
    const targetPrice = body.targetPrice == null || body.targetPrice === "" ? null : Number(body.targetPrice);
    if (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice <= 0)) {
      return jsonResponse(request, { error: "El precio objetivo debe ser mayor que cero." }, 400);
    }

    const admin = adminClient();
    const accessToken = await accessTokenForUser(admin, userId);
    const item = await fetchMercadoLibreItem(itemId, accessToken);

    const { data: existing, error: existingError } = await admin
      .from("products")
      .select("id, target_price, target_currency_code")
      .eq("user_id", userId)
      .eq("platform", "mercadolibre")
      .eq("external_id", item.id)
      .maybeSingle();
    if (existingError) throw new Error("No pude revisar si el producto ya estaba guardado.");
    if (!existing) {
      const { count, error: countError } = await admin
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("active", true);
      if (countError) throw new Error("No pude revisar el límite de productos.");
      if ((count || 0) >= 100) {
        return jsonResponse(request, { error: "Llegaste al límite inicial de 100 productos por cuenta." }, 429);
      }
    }
    const effectiveTarget = targetPrice ?? existing?.target_price ?? null;
    const effectiveTargetCurrency = targetPrice !== null
      ? (item.currency_id || "MXN")
      : (existing?.target_currency_code || item.currency_id || "MXN");

    const { data: product, error } = await admin
      .from("products")
      .upsert({
        user_id: userId,
        platform: "mercadolibre",
        external_id: item.id,
        current_price: item.price,
        image_url: productPhoto(item),
        title: item.title,
        product_url: item.permalink || body.url,
        currency_code: item.currency_id || "MXN",
        target_price: effectiveTarget,
        target_currency_code: effectiveTargetCurrency,
        active: true,
        last_checked_at: new Date().toISOString(),
        last_error: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,platform,external_id" })
      .select("id, user_id, platform, external_id, title, product_url, currency_code, target_price, active, last_checked_at, created_at")
      .single();
    if (error || !product) throw new Error("No pude guardar el producto en la base de datos.");

    return jsonResponse(request, { product }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo agregar el producto.";
    const status = /inicia sesión|sesión no es válida/i.test(message) ? 401 : 400;
    return jsonResponse(request, { error: message }, status);
  }
});
