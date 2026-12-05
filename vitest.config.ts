import { defineConfig } from "vitest/config";

export default defineConfig({
  // Component tests import through the same `@/` and `@content` aliases as the app.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    exclude: ["tests/browser/**"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    pool: "forks",
    maxWorkers: 4,
    globals: false,
    coverage: {
      provider: "v8",
      reportsDirectory: ".artifacts/coverage",
      reporter: ["json-summary", "lcov", "text-summary"],
      include: ["src/**/*.{ts,tsx}", "content/**/*.ts", "tools/**/*.{ts,mjs}"],
      exclude: [
        "**/*.test.*",
        "**/*.d.ts",
        "**/generated/**",
        "**/.next/**",
        "tools/api-contract/**",
      ],
      excludeAfterRemap: true,
    },
  },
});
