import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const noto = Noto_Sans_JP({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-noto",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "SKshot",
  description: "スクリーンショットを保存・整理し、決めた日時にリマインドします。",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "SKshot", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={noto.variable}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
