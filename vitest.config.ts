import { defineConfig } from "vitest/config";
import path from "node:path";

process.env.DATABASE_URL = "file:./test.db";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], environment: "node", coverage: { reporter: ["text", "html"] } },
});
