import { strict as assert } from "node:assert";
import webpush from "npm:web-push@3.6.7";
import { deliver, validKeys, validEndpoint } from "./functions/_shared/push.ts";

Deno.test("Web Push encryption and provider responses without contacting a device", async () => {
  const pair = webpush.generateVAPIDKeys();
  Deno.env.set("RADAR_VAPID_PRIVATE", pair.privateKey);
  Deno.env.set("RADAR_VAPID_PUBLIC", pair.publicKey);
  Deno.env.set("APP_URL", "https://example.org");
  const d = { endpoint:"https://web.push.apple.com/test", p256dh:webpush.generateVAPIDKeys().publicKey, auth_key:"AAAAAAAAAAAAAAAAAAAAAA" };
  assert.ok(await validKeys(d));
  assert.ok(validEndpoint("https://fcm.googleapis.com/fcm/send/example"));
  assert.ok(!validEndpoint("https://example.org/test"));
  assert.ok(!validEndpoint("https://web.push.apple.com.example.org/test"));
  const payload = {title:"Radar",body:"Test content",tag:"test"};
  for (const [status,expected] of [[201,"sent"],[410,"expired"],[429,"retry"]] as const) {
    const result = await deliver(d,payload,async (_url, options) => {
      assert.equal(options?.redirect,"error");
      const headers = new Headers(options?.headers);
      assert.match(headers.get("authorization")!,/^vapid /);
      assert.equal(headers.get("content-encoding"),"aes128gcm");
      assert.ok(!new TextDecoder().decode(options?.body as Uint8Array).includes(payload.body));
      return new Response(null,{status});
    });
    assert.equal(result,expected);
  }
});
