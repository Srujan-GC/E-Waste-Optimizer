import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react-router-dom"],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-router-dom",
      "recharts",
      "lucide-react",
      "@vis.gl/react-google-maps",
      "@googlemaps/markerclusterer",
      "gsap",
      "gsap/ScrollTrigger",
      "framer-motion",
      "three",
    ],
  },
  build: {
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react-vendor", test: /node_modules[\\/](react|react-dom|react-router-dom|scheduler)[\\/]/, priority: 30 },
            { name: "three-vendor", test: /node_modules[\\/]three[\\/]/, priority: 25 },
            { name: "charts-vendor", test: /node_modules[\\/](recharts|d3-.*|victory-vendor)[\\/]/, priority: 20 },
            { name: "motion-vendor", test: /node_modules[\\/](framer-motion|gsap)[\\/]/, priority: 15 },
            { name: "map-vendor", test: /node_modules[\\/](@vis\.gl[\\/]react-google-maps|@googlemaps[\\/]markerclusterer)[\\/]/, priority: 10 },
          ],
        },
      },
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
