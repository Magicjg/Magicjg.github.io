import webpush from "npm:web-push@3.6.7";

export type Device = { endpoint: string; p256dh: string; auth_key: string };
export type Alert = Device & {
  job: string; device: string; title: string; before_price: number;
  price: number; currency_code: string; goal: boolean;
};

export function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        url.hash || url.href !== value || url.pathname.length < 2) return false;
    const host = url.hostname;
    return (host === "fcm.googleapis.com" && url.pathname.startsWith("/fcm/send/")) ||
      host === "web.push.apple.com" || host === "updates.push.services.mozilla.com" ||
      host === "push.services.mozilla.com" || host.endsWith(".notify.windows.com");
  } catch { return false; }
}

export async function validKeys(d: Device) {
  if (!/^[\w-]{87}$/.test(d.p256dh) || !/^[\w-]{22}$/.test(d.auth_key)) return false;
  try {
    const raw = Uint8Array.from(atob(d.p256dh.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    await crypto.subtle.importKey("raw", raw, {name: "ECDH", namedCurve: "P-256"}, false, []);
    return true;
  } catch { return false; }
}

export function messageFor(a: Alert) {
  const money = new Intl.NumberFormat("es-MX", {style:"currency", currency:a.currency_code});
  return {
    title: a.goal ? "¡Objetivo alcanzado!" : "Bajó el precio",
    body: a.title.slice(0, 85) + " · " + money.format(a.before_price) + " → " + money.format(a.price) + " " + a.currency_code,
    tag: "radar-" + a.job,
  };
}

export async function deliver(d: Device, message: ReturnType<typeof messageFor>, send = fetch) {
  if (!validEndpoint(d.endpoint)) return "expired";
  const request = webpush.generateRequestDetails({
    endpoint: d.endpoint, keys: {p256dh: d.p256dh, auth: d.auth_key},
  }, JSON.stringify(message), {
    TTL: 3600, contentEncoding: "aes128gcm",
    vapidDetails: {
      subject: Deno.env.get("APP_URL"),
      publicKey: Deno.env.get("RADAR_VAPID_PUBLIC"),
      privateKey: Deno.env.get("RADAR_VAPID_PRIVATE"),
    },
  });
  const response = await send(d.endpoint, {
    method: "POST", headers: request.headers, body: request.body,
    redirect: "error", signal: AbortSignal.timeout(8000),
  });
  await response.body?.cancel();
  if (response.ok) return "sent";
  if (response.status === 404 || response.status === 410) return "expired";
  return "retry";
}
