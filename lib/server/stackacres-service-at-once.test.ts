import { beforeEach, vi } from "vitest";
import { resetDatabase } from "./stackacres-database-stand-in";

/**
 * The farm's service tests again, on a database that has the all-or-nothing functions. Every rule they check must
 * hold either way.
 */
vi.mock("./stackacres-tables/at-once", () => import("./stackacres-database-stand-in"));
vi.mock("./stackacres-tables/harvest", () => import("./stackacres-database-stand-in"));

// Read by the few tests that break one of the separate writes, which are not made here.
vi.stubEnv("STACKACRES_SAVED_AT_ONCE", "1");
beforeEach(() => resetDatabase(true));

await import("./stackacres-service.test");
await import("./stackacres-soil-service.test");
await import("./stackacres-barn-service.test");
await import("./stackacres-energy-race.test");
