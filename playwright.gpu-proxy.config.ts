import { defineConfig, devices } from "@playwright/test";
import config from "./playwright.config";

// Mobile-GPU proxy lane (PF-M2-16): Chromium on a Pixel 7 profile with 4x CPU throttle and the
// WebKit iPhone project, both on software GL. It runs in the release workflow, never in the PR or
// nightly shards, so it has its own config and the default config ignores its spec.
export default defineConfig({
  ...config,
  testIgnore: [],
  grep: undefined,
  grepInvert: undefined,
  testMatch: "gpu-proxy.spec.ts",
  retries: 0,
  timeout: 240_000,
  reporter: [["list"]],
  webServer:
    config.webServer && !Array.isArray(config.webServer)
      ? { ...config.webServer, timeout: 180_000 }
      : config.webServer,
  projects: [
    { name: "gpu-proxy-chromium", use: { ...devices["Pixel 7"] } },
    { name: "gpu-proxy-webkit", use: { ...devices["iPhone 15"] } },
  ],
});
