import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    // Mismo alias que tsconfig.json: "@/algo" apunta a "src/algo".
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    // Las pruebas corren en Node (no hay pruebas de navegador).
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
