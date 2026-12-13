import { fetchMercadoLibreItem, accessTokenForUser, savePriceObservation } from "../_shared/mercadolibre.ts";
import { adminClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const cronSecret = Deno.env.get("CRON_SECRET");
  const authorization = request.headers.get("authorization") || "";
  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const admin = adminClient();
  const products: Array<{ id: string; user_id: string; external_id: string }> = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data: page, error } = await admin
      .from("products")
      .select("id, user_id, external_id")
      .eq("active", true)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return Response.json({ error: "No pude cargar productos para actualizar." }, { status: 500 });
    products.push(...(page || []));
    if (!page || page.length < pageSize) break;
  }

  let updated = 0;
  const failures: Array<{ productId: string; message: string }> = [];
  const tokenPromises = new Map<string, Promise<string>>();
  const getToken = (userId: string): Promise<string> => {
    let tokenPromise = tokenPromises.get(userId);
    if (!tokenPromise) {
      tokenPromise = accessTokenForUser(admin, userId);
      tokenPromises.set(userId, tokenPromise);
    }
    return tokenPromise;
  };

  const concurrency = 6;
  for (let offset = 0; offset < products.length; offset += concurrency) {
    const batch = products.slice(offset, offset + concurrency);
    await Promise.all(batch.map(async (product) => {
      try {
        const token = await getToken(product.user_id);
        const item = await fetchMercadoLibreItem(product.external_id, token);
        await savePriceObservation(admin, product.id, item);
        updated += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Error al consultar el producto.";
        failures.push({ productId: product.id, message });
        await admin.from("products").update({
          last_checked_at: new Date().toISOString(),
          last_error: message.slice(0, 500),
        }).eq("id", product.id);
      }
    }));
  }

  return Response.json({ checked: products.length, updated, failed: failures.length, failures });
});
