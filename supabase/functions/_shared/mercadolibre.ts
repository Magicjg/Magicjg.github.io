import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export type MercadoLibreItem = {
  id: string;
  title: string;
  price: number;
  currency_id: string;
  permalink?: string;
  thumbnail?: string;
  secure_thumbnail?: string;
  pictures?: {secure_url?: string; url?: string}[];
  status?: string;
};

export function productPhoto(item: MercadoLibreItem): string | undefined {
  const first = item.pictures?.[0];
  for (const source of [first?.secure_url, first?.url, item.secure_thumbnail, item.thumbnail]) {
    if (!source || source.length > 2048) continue;
    try {
      const url = new URL(source);
      if (!["https:", "http:"].includes(url.protocol) || url.port || url.username || url.password ||
          !url.hostname.endsWith(".mlstatic.com")) continue;
      return "https://" + url.hostname + url.pathname;
    } catch { continue; }
  }
}

export function parseMercadoLibreUrl(value: unknown): { itemId: string; siteId: string } {
  if (typeof value !== "string" || value.length > 2048) {
    throw new Error("Pega un enlace válido de Mercado Libre México.");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("El enlace no tiene un formato válido.");
  }

  const hostname = url.hostname.toLowerCase();
  if (url.username || url.password || url.port || url.protocol !== "https:" || !(hostname === "mercadolibre.com.mx" || hostname.endsWith(".mercadolibre.com.mx"))) {
    throw new Error("Por ahora solo se aceptan enlaces de Mercado Libre México.");
  }

  const direct = url.pathname.match(/(?:^|\/)MLM-?(\d{6,})(?=[-_/]|$)/i);
  const catalog = /\/p\/MLM\d+/i.test(url.pathname);
  const params = [url.searchParams, new URLSearchParams(url.hash.slice(1))];
  const ids = params.flatMap((part) => [
    part.get("item_id"), part.get("wid"),
    part.get("pdp_filters")?.match(/(?:^|[|,])item_id:(MLM-?\d+)(?:$|[|,])/i)?.[1],
  ]);
  const selected = ids.find((id) => id && /^MLM-?\d{6,}$/i.test(id));
  if (direct && !catalog) return { itemId: "MLM" + direct[1], siteId: "MLM" };
  if (selected) return { itemId: selected.replace("-", "").toUpperCase(), siteId: "MLM" };
  if (catalog) throw new Error("Este enlace de catálogo no identifica una oferta. Selecciona un vendedor y copia el enlace de su publicación.");
  throw new Error("No encontré el ID del artículo en el enlace. Usa el enlace completo del producto.");
}

export async function accessTokenForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<string> {
  const { data: connection, error } = await admin
    .from("mercadolibre_connections")
    .select("access_token, refresh_token, expires_at, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error("No pude leer la conexión con Mercado Libre.");
  if (!connection) throw new Error("Conecta tu cuenta de Mercado Libre antes de agregar productos.");

  const expiresAt = new Date(connection.expires_at).getTime();
  if (expiresAt > Date.now() + 60_000) return connection.access_token;

  const clientId = Deno.env.get("MELI_CLIENT_ID");
  const clientSecret = Deno.env.get("MELI_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("Falta configurar la aplicación de Mercado Libre en el backend.");

  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: connection.refresh_token,
  });
  const response = await fetch("https://api.mercadolibre.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    // Mercado Libre rotates refresh tokens. If another request won the race,
    // reuse its newly persisted token instead of asking the user to reconnect.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 120));
      const { data: latest } = await admin
        .from("mercadolibre_connections")
        .select("access_token, refresh_token, expires_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (latest && latest.refresh_token !== connection.refresh_token && Date.parse(latest.expires_at) > Date.now() + 60_000) {
        return latest.access_token;
      }
    }
    throw new Error("No se pudo renovar la autorización de Mercado Libre. Vuelve a conectar tu cuenta.");
  }

  const refreshed = await response.json();
  if (!response.ok || !refreshed.access_token || !refreshed.refresh_token || !Number.isFinite(Number(refreshed.expires_in)) || Number(refreshed.expires_in) <= 0) {
    throw new Error("No se pudo renovar la autorización de Mercado Libre. Vuelve a conectar tu cuenta.");
  }

  const { data: updatedConnection, error: updateError } = await admin
    .from("mercadolibre_connections")
    .update({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token,
      expires_at: new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    // PostgREST encodes filters in the URL. Match the row revision, never a credential.
    .eq("updated_at", connection.updated_at)
    .select("access_token, refresh_token, expires_at")
    .maybeSingle();
  if (updateError || !updatedConnection) {
    const { data: latest } = await admin
      .from("mercadolibre_connections")
      .select("access_token, refresh_token, expires_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (latest && latest.refresh_token !== connection.refresh_token && Date.parse(latest.expires_at) > Date.now() + 60_000) {
      return latest.access_token;
    }
    throw new Error("No pude guardar la renovación de Mercado Libre.");
  }
  return updatedConnection.access_token;
}

async function requestItemData(url: string, accessToken: string) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    if (response.status === 404) throw new Error("Mercado Libre no encontró ese artículo; revisa el enlace.");
    if (response.status === 401) throw new Error("Mercado Libre rechazó el acceso. Vuelve a conectar la cuenta.");
    if (response.status === 403) throw new Error("Mercado Libre no permite consultar esta publicación con los permisos actuales.");
    if (response.status === 429) throw new Error("Mercado Libre limitó las consultas. Inténtalo más tarde.");
    throw new Error(`Mercado Libre respondió con error (${response.status}).`);
  }
  return await response.json();
}

export async function fetchMercadoLibreItem(
  itemId: string,
  accessToken: string,
): Promise<MercadoLibreItem> {
  const url = "https://api.mercadolibre.com/items/" + encodeURIComponent(itemId);
  const item = await requestItemData(url, accessToken);
  if (item?.id !== itemId || item.status !== "active") {
    throw new Error("La publicación solicitada no está activa o no coincide con la respuesta.");
  }
  const sale = await requestItemData(url + "/sale_price?context=channel_marketplace", accessToken);
  if (!item.title || !Number.isFinite(sale?.amount) || sale.amount <= 0 ||
      !/^[A-Z]{3}$/.test(sale.currency_id) || (item.currency_id && sale.currency_id !== item.currency_id)) {
    throw new Error("La publicación no tiene un precio disponible para seguimiento.");
  }
  return { ...item, price: sale.amount, currency_id: sale.currency_id };
}

export async function savePriceObservation(
  admin: SupabaseClient,
  productId: string,
  item: MercadoLibreItem,
): Promise<void> {
  const price = Number(item.price);
  const currencyCode = item.currency_id || "MXN";
  const { error: updateError } = await admin
    .from("products")
    .update({
      current_price: price,
      title: item.title,
      product_url: item.permalink || undefined,
      image_url: productPhoto(item),
      currency_code: currencyCode,
      last_checked_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", productId);
  if (updateError) throw new Error("No pude guardar la consulta del producto.");
}
