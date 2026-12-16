const CACHE = "radar-aj-shell-v4";
const files = [
	"./radar.html", "./radar.webmanifest", "./radar-install.js",
	"./brand/shared/tokens.css", "./brand/shared/site.js", "./brand/logos/primary.png",
	"./brand/fonts/inter-latin-wght-normal.woff2", "./brand/fonts/jetbrains-mono-latin-wght-normal.woff2",
	"./style.css?v=views1", "./radar-layout.css?v=views1", "./script.js?v=views1", "./supabase-config.js",
	"./imagenes/mouse.jpg", "./imagenes/radar-aj.png", "./imagenes/radar-180.png",
	"./imagenes/radar-192.png", "./imagenes/radar-maskable.png",
].map(path => new URL(path, self.location.href).href);

self.addEventListener("install", event => {
	event.waitUntil(caches.open(CACHE).then(cache =>
		cache.addAll(files.map(url => new Request(url, { cache: "reload", credentials: "omit" })))
	).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
	event.waitUntil((async () => {
		for (const key of await caches.keys()) {
			if (key.startsWith("radar-aj-shell-") && key !== CACHE) await caches.delete(key);
		}
		await self.clients.claim();
	})());
});

async function fallback(request, errorResponse) {
	const cached = await caches.match(request, { cacheName: CACHE });
	if (!cached) return errorResponse || Response.error();
	if (request.url !== files[0]) return cached;
	const html = (await cached.text()).replace("<html ", "<html data-offline ");
	return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

// Exact public assets only. Auth callbacks, API traffic and the portfolio bypass this cache.
self.addEventListener("fetch", event => {
	const request = event.request;
	if (request.method !== "GET" || !files.includes(request.url) || request.headers.has("authorization")) return;
	event.respondWith((async () => {
		try {
			const response = await fetch(request);
			if (response.ok || response.status < 500) return response;
			return fallback(request, response);
		} catch {
			return fallback(request);
		}
	})());
});

self.addEventListener("push", event => {
	let message = {};
	try { message = event.data?.json() || {}; } catch { /* Use a generic notice. */ }
	event.waitUntil(self.registration.showNotification(message.title || "Radar de Precios AJ", {
		body: message.body || "Abre Radar para revisar tus precios.",
		tag: message.tag || "radar-update",
		icon: "./imagenes/radar-192.png",
		lang: "es-MX",
	}));
});

self.addEventListener("notificationclick", event => {
	event.notification.close();
	event.waitUntil((async () => {
		const home = new URL("./radar.html", self.location.href).href;
		const tabs = await self.clients.matchAll({type:"window"});
		const radar = tabs.find(tab => tab.url === home);
		if (radar) {
			radar.postMessage({ type: "radar-prices" });
			return radar.focus();
		}
		return self.clients.openWindow(home);
	})());
});
