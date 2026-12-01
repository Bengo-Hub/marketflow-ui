import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Unit and component tests (Vitest + React Testing Library). Browser smoke tests live in e2e/
// and run with Playwright (playwright.config.ts).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    // Room for the 5 s element waits (vitest.setup.ts) when the whole suite runs in parallel;
    // the default 5 s per test timed out component tests under load that pass alone.
    testTimeout: 20000,
  },
});
