import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // tsconfig sets jsx: "preserve" for Next.js's own build pipeline, so
  // esbuild needs an explicit JSX setting here for Vitest to transform the
  // .tsx component test files (automatic runtime = no `React` import needed).
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    setupFiles: ["./tests/setup/jest-dom.ts"],
  },
});
