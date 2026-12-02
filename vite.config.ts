import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      "/api": "http://localhost:8787",
      "/files": "http://localhost:8787",
      "/share": "http://localhost:8787",
    },
  },
  test: { environment: "node" },
} as never);
