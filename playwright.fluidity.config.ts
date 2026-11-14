import { defineConfig } from "@playwright/test";
import config from "./playwright.config";

// Fluidity runs nightly (and on scene changes once classify has a scene group), never in the
// default browser shards, so it lives in its own config instead of the planner's discovery.
export default defineConfig({
  ...config,
  testIgnore: [],
  testMatch: "fluidity.spec.ts",
  retries: 0,
  timeout: 300_000,
  reporter: [["list"]],
  webServer:
    config.webServer && !Array.isArray(config.webServer)
      ? { ...config.webServer, timeout: 180_000 }
      : config.webServer,
  projects: config.projects?.filter((project) => project.name === "desktop"),
});
