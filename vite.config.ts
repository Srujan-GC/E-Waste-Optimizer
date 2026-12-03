import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    ...(process.env.VITE_BACKEND_PROXY_TARGET
      ? {
          proxy: {
            "/api": {
              target: process.env.VITE_BACKEND_PROXY_TARGET,
              changeOrigin: true,
            },
          },
        }
      : {}),
  },
});
