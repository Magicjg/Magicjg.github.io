import test from "node:test";
import assert from "node:assert/strict";
import { productPhoto, parseMercadoLibreUrl, fetchMercadoLibreItem } from "./functions/_shared/mercadolibre.ts";

const catalog = "https://www.mercadolibre.com.mx/mouse-inalambrico-logitech-mx-master-4-grafite/p/MLM80697264";
const id = "MLM4384391126";
test("La oferta del vendedor se distingue del catálogo", () => {
  for (const link of [
    catalog + "#polycard_client=search-desktop&wid=" + id + "&sid=search",
    catalog + "?pdp_filters=item_id%3A" + id,
    "https://articulo.mercadolibre.com.mx/MLM-4384391126-mouse-_JM",
  ]) assert.equal(parseMercadoLibreUrl(link).itemId, id);
  for (const host of ["user@mercadolibre.com.mx", "mercadolibre.com.mx:8080", "mercadolibre.com.mx.example.org"]) {
    assert.throws(() => parseMercadoLibreUrl("https://" + host + "/MLM4384391126"));
  }
  assert.throws(() => parseMercadoLibreUrl(catalog), /catálogo/);
  assert.throws(() => parseMercadoLibreUrl("https://example.org/MLM4384391126"));
});

test("Consulta autenticada y validación de precios", async (t) => {
  const item = { id, status: "active", title: "Mouse", price: 1200, currency_id: "MXN" };
  let response = { ...item, price: 1500 };
  let sale = { amount: 1200, currency_id: "MXN" };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const base = "https://api.mercadolibre.com/items/" + id;
    assert.equal(options.headers.Authorization, "Bearer test");
    if (url === base + "/sale_price?context=channel_marketplace") return Response.json(sale);
    assert.equal(url, base);
    return response instanceof Response ? response : Response.json(response);
  });
  const query = () => fetchMercadoLibreItem(id, "test");
  assert.deepEqual(await query(), item);
  for (const invalid of [{ amount: null }, { amount: 0 }, { currency_id: null }, { currency_id: "USD" }]) {
    sale = { amount: 1200, currency_id: "MXN", ...invalid };
    await assert.rejects(query(), /precio disponible/);
  }
  sale = { amount: 1200, currency_id: "MXN" };
  for (const invalid of [{ status: "paused" }, { id: "MLM80697264" }]) {
    response = { ...item, ...invalid };
    await assert.rejects(query());
  }
  response = new Response("", { status: 403 });
  await assert.rejects(query(), /permisos/);
});

test("Solo se guardan fotos del CDN de Mercado Libre", () => {
  assert.equal(productPhoto({ thumbnail: "http://http2.mlstatic.com/a.jpg?tracking=x" }), "https://http2.mlstatic.com/a.jpg");
  assert.equal(productPhoto({ pictures: [{secure_url:"https://http2.mlstatic.com.example.org/a.jpg"}] }), undefined);
});
