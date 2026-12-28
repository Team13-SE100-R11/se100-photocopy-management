import { defineConfig, devices } from "@playwright/test";

const mode = process.env.E2E_MODE === "guest" ? "guest" : "remote";
const port = mode === "guest" ? 3101 : 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "remote-to-delivery",
      testMatch: /remote-to-delivery\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "guest-and-tracking",
      testMatch: /(guest-and-tracking|format-assistant)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npx next dev --port ${port} --hostname 127.0.0.1`,
    url: `${baseURL}/order`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      NEXT_PUBLIC_USE_MOCK: "true",
      NEXT_PUBLIC_LIVE_MODULES: "",
      AUTH_ENABLED: mode === "guest" ? "true" : "false",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    },
  },
});
