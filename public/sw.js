// リマインドのプッシュ通知を表示し、タップでそのスクショを開く
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "スクショップ", {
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
