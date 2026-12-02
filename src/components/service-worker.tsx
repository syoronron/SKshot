"use client";

import { useEffect } from "react";

/** 通知と共有メニューのための Service Worker を登録する */
export function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
