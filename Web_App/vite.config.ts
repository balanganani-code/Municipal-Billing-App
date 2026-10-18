import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/health": "http://127.0.0.1:8000",
    },
  },
  build: {
    target: "es2022",
    outDir: "htdocs",
    rollupOptions: {
      output: {
        manualChunks: (id: string) =>
          id.includes("recharts")
            ? "charts"
            : id.includes("node_modules/react")
              ? "react"
              : undefined,
      },
    },
  },
});
