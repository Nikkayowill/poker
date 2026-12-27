import { randomUUID } from "crypto";
import { beforeEach, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ row: {} as Record<string, unknown>, beforeWrite: null as (() => void) | null, uploads: [] as string[] }));

/** One profiles row behind just enough of the Supabase query builder to honour a write's filters. */
vi.mock("./supabase-admin", () => ({
  adminClient: () => ({
    storage: {
      from: () => ({
        upload: async (path: string) => {
          db.uploads.push(path);
          return { error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
        remove: async () => ({ error: null }),
      }),
    },
    rpc: () => ({ single: async () => ({ data: null, error: null }) }),
    from: () => {
      let patch: Row | null = null;
      const filters: [string, unknown][] = [];
      const run = async () => {
        if (patch && db.beforeWrite) {
          const act = db.beforeWrite;
          db.beforeWrite = null;
          act();
        }
        if (!filters.every(([key, value]) => (db.row[key] ?? null) === value)) return { data: null, error: null };
        if (patch) db.row = { ...db.row, ...patch };
        return { data: { ...db.row }, error: null };
      };
      const query = {
        select: () => query,
        update: (next: Row) => ((patch = next), query),
        eq: (key: string, value: unknown) => (filters.push([key, value]), query),
        is: (key: string, value: unknown) => (filters.push([key, value]), query),
        single: run,
        maybeSingle: run,
      };
      return query;
    },
  }),
}));

import { claimBackstopGold, linkProfileToUser, saveAvatar } from "./profile-store";

const token = randomUUID();
beforeEach(() => {
  db.uploads = [];
  db.beforeWrite = null;
  db.row = {
    id: randomUUID(), session_token: token, display_name: "Ace", initials: "AC", accent: "#fff",
    gold_balance: 12_000, user_id: null, last_backstop_at: null, unlimited_gold: false,
    created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
  };
});

it("keeps a stake that is debited while a guest links their account", async () => {
  db.beforeWrite = () => { db.row.gold_balance = 11_000; };
  const profile = await linkProfileToUser(token, "user-1");
  expect(profile.goldBalance).toBe(11_000);
  expect(db.row).toMatchObject({ gold_balance: 11_000, user_id: "user-1" });
});

it("keeps Gold that lands while a top-up is being claimed", async () => {
  db.row.gold_balance = 10;
  db.beforeWrite = () => { db.row.gold_balance = 60; };
  const profile = await claimBackstopGold(token, 1_000);
  expect(profile.goldBalance - 60).toBeGreaterThan(0);
  await expect(claimBackstopGold(token, 1_000_000)).rejects.toThrow("recently");
});

it("never puts the session token in an avatar's public address", async () => {
  await saveAvatar(token, new Uint8Array([1]), "image/png", "png");
  expect(db.uploads).toHaveLength(1);
  expect(db.uploads[0]).not.toContain(token);
  expect(String(db.row.avatar_url)).not.toContain(token);
});
