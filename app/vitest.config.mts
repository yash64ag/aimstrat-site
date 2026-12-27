import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // Next.js handles this marker package; in tests it is an empty module.
      "server-only": path.resolve(import.meta.dirname, "tests/support/empty.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: { LOCAL_DATA_DIR: ":memory:", NODE_ENV: "test", ACCESS_MODE: "closed", ALLOWED_EMAILS: "invited@example.com" },
    testTimeout: 30000,
  },
});
