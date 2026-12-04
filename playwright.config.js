import { defineConfig, devices } from "@playwright/test";

const viewports = [
  { name: "320px", width: 320 },
  { name: "390px", width: 390 },
  { name: "1280px", width: 1280 },
];

export default defineConfig({
  testDir: "./browser-tests",
  testMatch: "**/*.pw.js",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  expect: { timeout: 7000 },
  reporter: "list",
  outputDir: "test-results",
  use: {
    baseURL: "http://127.0.0.1:8767",
    trace: "retain-on-failure",
  },
  projects: viewports.map(({ name, width }) => ({
    name,
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width, height: 900 },
    },
  })),
  webServer: {
    command: "node browser-tests/server.mjs",
    url: "http://127.0.0.1:8767",
    reuseExistingServer: !process.env.CI,
    timeout: 10000,
  },
});
