import test from "node:test";
import assert from "node:assert/strict";
import { accessTokenForUser, productPhoto, parseMercadoLibreUrl, fetchMercadoLibreItem } from "./functions/_shared/mercadolibre.ts";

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

test("Renovación OAuth usa una revisión de fila y no filtra credenciales por URL", async t => {
  const before = globalThis.Deno;
  globalThis.Deno = {env:{get:()=> "test"}};
  t.after(()=>{ if (before === undefined) delete globalThis.Deno; else globalThis.Deno = before; });
  const filters = [], revision = new Date(0).toISOString();
  let update;
  const admin = {
    from(){return this;}, select(){return this;},
    eq(key,value){filters.push([key,value]);return this;},
    update(data){update=data;return this;},
    maybeSingle(){return {data:update || {expires_at:revision,updated_at:revision,refresh_token:"mock-old"}};}
  };
  t.mock.method(globalThis,"fetch",async (url,opts)=>{
    assert.equal(url,"https://api.mercadolibre.com/oauth/token");
    assert.equal(new URLSearchParams(opts.body).get("refresh_token"),"mock-old");
    return Response.json({access_token:"mock-access",refresh_token:"mock-new",expires_in:3600});
  });
  assert.equal(await accessTokenForUser(admin,"test-user"),"mock-access");
  assert.deepEqual(filters,[["user_id","test-user"],["user_id","test-user"],["updated_at",revision]]);
});

test("Una renovación concurrente conserva el token ganador y descarta caducidades inválidas", async t => {
  const before = globalThis.Deno;
  globalThis.Deno = {env:{get:()=> "test"}};
  t.after(()=>{ if (before === undefined) delete globalThis.Deno; else globalThis.Deno = before; });
  const old = {expires_at:new Date(0).toISOString(),updated_at:new Date(0).toISOString(),refresh_token:"old"};
  const fresh = {expires_at:new Date(Date.now()+3600000).toISOString(),refresh_token:"winner",access_token:"valid"};
  const replies=[old,null,fresh,old];
  let writes=0, ttl=3600;
  const admin={
    from(){return this;}, select(){return this;},
    eq(key,value){assert(["user_id","updated_at"].includes(key));assert(["user",old.updated_at].includes(value));return this;},
    update(){writes++;return this;},
    maybeSingle(){return {data:replies.shift()};}
  };
  t.mock.method(globalThis,"fetch",async ()=>Response.json({access_token:"discard",refresh_token:"loser",expires_in:ttl}));
  assert.equal(await accessTokenForUser(admin,"user"),"valid");
  ttl=0;
  await assert.rejects(accessTokenForUser(admin,"user"),/renovar/);
  assert.equal(writes,1);
  assert.equal(replies.length,0);
});
