// SKshot の Service Worker
// 1) リマインドのプッシュ通知を表示し、タップでそのスクショを開く
// 2) スマホの共有メニューから届いた画像を一時的に預かり、画面側でログイン済みのまま保存する

const SHARE_CACHE = "skshot-share-inbox";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/share") return;
  event.respondWith(
    (async () => {
      const form = await event.request.formData();
      const cache = await caches.open(SHARE_CACHE);
      let n = 0;
      for (const file of form.getAll("files")) {
        if (!(file instanceof File)) continue;
        await cache.put(
          `/share-inbox/${Date.now()}-${n++}`,
          new Response(file, { headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name) } }),
        );
      }
      return Response.redirect("/?share=pending", 303);
    })(),
  );
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "SKshot", {
      body: data.body || "",
      icon: "/icon-192.png",
      image: data.image,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const win = wins[0];
      return win ? win.navigate(url).then((w) => w && w.focus()) : self.clients.openWindow(url);
    }),
  );
});
