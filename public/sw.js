// Service worker: chạy ngoại tuyến cho vỏ ứng dụng. Chỉ xử lý yêu cầu cùng nguồn; không đụng tới Supabase hay API ngoài.
const V = "hse-v2";
const PAGES = V + "-pages", STATIC = V + "-static";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/")) {      // tệp có băm tên: ưu tiên bộ nhớ đệm
    e.respondWith(caches.open(STATIC).then(async c => {
      const hit = await c.match(r); if (hit) return hit;
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res;
    }));
  } else if (r.mode === "navigate") {                                                      // trang: ưu tiên mạng, mất mạng dùng bản đã lưu
    e.respondWith(fetch(r).then(res => { if (res.ok) caches.open(PAGES).then(c => c.put("/", res.clone())); return res; })
      .catch(() => caches.match("/", { ignoreSearch: true }).then(h => h || new Response("Đang ngoại tuyến và chưa có bản lưu.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } }))));
  }
});
