import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { checkoutReturnOrigin } from "./site-origin";

afterEach(() => vi.unstubAllEnvs());

it("brings a buyer back to the address they paid from, and never to a forged one", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  const from = (host: string) => checkoutReturnOrigin(new NextRequest("https://www.stackchips.app/", { headers: { host } }));
  expect(from("farm.stackchips.app")).toBe("https://farm.stackchips.app");
  expect(from("www.stackchips.app")).toBe("https://www.stackchips.app");
  expect(from("evil.example")).toBe("https://www.stackchips.app");
});
