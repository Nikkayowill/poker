import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets a second worktree run the suite while another one holds 3107.
const port = Number(process.env.E2E_PORT ?? 3107);

const acresBrowser = process.env.STACKACRES_BROWSER === "1";

// Headless Chromium draws in software unless told otherwise, and the farm then runs so slowly that timed tests fail
// for no reason. A Linux machine with a graphics card uses it; others are left alone.
const gpuArgs = process.platform === "linux" && existsSync("/dev/dri")
  ? ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"]
  : [];

export default defineConfig({
  testDir: "./tests/e2e",
  // StackAcres gameplay is checked manually. Opt in for focused integrity checks.
  testIgnore: acresBrowser ? [] : ["**/stackacres-*.spec.ts"],
  // Asks the running server which store it is using and aborts unless it is
  // the in-memory one. The env below only controls the server this config
  // starts, so it cannot vouch for a server started any other way -- and this
  // suite deletes profiles. See tests/e2e/global-setup.ts.
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  /**
   * One worker, and it has to be stated: `fullyParallel: false` only serialises
   * tests *within* a file. Files still run concurrently, one per worker, and
   * the default worker count is half the machine's cores — six here. So the
   * suite was running six spec files at once against a single shared dev
   * server holding all game and profile state in memory, which is exactly the
   * state this config's own comment above says it deletes: `admin.spec.ts`
   * bulk-deletes profiles while other specs are mid-hand, and `quick-play`
   * matches two specs onto one table.
   *
   * The symptom was a rotating cast of failures — five on one run, seven on
   * the next, barely overlapping, most of them dying in under 300ms because
   * their fixture had been deleted rather than because anything they assert
   * was wrong. Serialising costs a few minutes and buys a suite whose result
   * means something.
   */
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: `http://${process.env.E2E_PASSKEY === "1" ? "localhost" : "127.0.0.1"}:${port}`,
    launchOptions: { args: gpuArgs },
    screenshot: "only-on-failure",
    // Avoid continuous canvas capture during farm checks.
    trace: acresBrowser ? { mode: "retain-on-failure", screenshots: false } : "retain-on-failure",
    video: acresBrowser ? "off" : "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: "",
      // Both key names, always. Blanking only one would let a developer who
      // has migrated their shell to the other name run the whole E2E suite
      // against a real project.
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      ADMIN_SECRET: "playwright-admin-secret",
      ADMIN_LOCAL_PASSWORD_ONLY: "1",
      ADMIN_ENROLLMENT_KEY: process.env.E2E_PASSKEY === "1" ? "test-only-enrollment-key-for-playwright" : "",
      ADMIN_STAFF: "",
      // Six seats driven over HTTP cannot beat a 15s clock that starts when
      // the hand is dealt, and the margin shrinks every time the suite grows.
      // Timeout behaviour is unit-tested with injected time; see engine.ts.
      RIVER_TURN_TIMEOUT_MS: "120000",
      // Every spec creates a guest and they all come from 127.0.0.1, so the
      // ten-a-minute bucket on POST /api/profile is spent within the first
      // few files and the rest fail on entry. The limiter itself is unit
      // tested (lib/server/rate-limit.test.ts) and the flag cannot take
      // effect in a production build -- see limitsLifted in rate-limit.ts.
      RIVER_DISABLE_RATE_LIMITS: "1",
      // Accounts need Supabase, which this suite runs without, and several specs seat guests together.
      RIVER_GUESTS_SHARE_TABLES: "1",
      STACKACRES_E2E: acresBrowser ? "1" : "0",
      E2E_NO_DEV_INDICATORS: "1",
      // A fresh farm would open "make your farmer" (and the intro, once it has panels) over the map.
      NEXT_PUBLIC_STACKACRES_SKIP_FIRST_RUN: "1",
    },
  },
});
