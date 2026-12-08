import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    // HTTPS, so jsdom accepts __Host- cookies (they must be Secure).
    environmentOptions: { jsdom: { url: "https://craftedbyk.com/" } },
    globals: true,
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
