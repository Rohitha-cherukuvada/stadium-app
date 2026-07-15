import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev server proxies /api/* to the Express backend on 3001, so the
// frontend can just call relative paths ("/api/state" etc.) in both dev
// and production (Phase 5 serves the built frontend from the same
// Express app, so relative paths work there too without any config).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
