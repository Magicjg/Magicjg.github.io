const CACHE = "radar-aj-shell-v1";
const files = [
	"./radar.html", "./radar.webmanifest", "./radar-install.js",
	"./style.css?v=pwa1", "./script.js?v=pwa1", "./supabase-config.js",
	"./imagenes/radar-aj.png", "./imagenes/radar-180.png",
	"./imagenes/radar-192.png", "./imagenes/radar-maskable.png",
].map(path => new URL(path, self.location.href).href);

self.addEventListener("install", event => {
	event.waitUntil(caches.open(CACHE).then(cache =>
		cache.addAll(files.map(url => new Request(url, { cache: "reload", credentials: "omit" })))
	));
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
