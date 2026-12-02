import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // web-push はサーバー専用。バンドルせずに Node から読み込む
  serverExternalPackages: ["web-push"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
