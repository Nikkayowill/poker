import { randomUUID } from "crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { BACKSTOP_GRANT } from "@/lib/profile/backstop";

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
    rpc: (name: string, args: Row) => ({
      single: async () => {
        if (name !== "credit_gold_by_profile_ledgered") return { data: null, error: null };
        db.row.gold_balance = Number(db.row.gold_balance) + Number(args.p_amount);
        return { data: { success: true, gold_balance: db.row.gold_balance, already_applied: false }, error: null };
      },
    }),
    from: () => {
      let patch: Row | null = null;
      const filters: ((row: Row) => boolean)[] = [];
      const run = async () => {
        if (patch && db.beforeWrite) {
          const act = db.beforeWrite;
          db.beforeWrite = null;
          act();
        }
        if (!filters.every((matches) => matches(db.row))) return { data: null, error: null };
        if (patch) db.row = { ...db.row, ...patch };
        return { data: { ...db.row }, error: null };
      };
      const query = {
        select: () => query,
        update: (next: Row) => ((patch = next), query),
        eq: (key: string, value: unknown) => (filters.push((row) => row[key] === value), query),
        lt: (key: string, value: number) => (filters.push((row) => Number(row[key]) < value), query),
        is: (key: string, value: unknown) => (filters.push((row) => (row[key] ?? null) === value), query),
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
  expect(profile.goldBalance).toBe(60 + BACKSTOP_GRANT);
  await expect(claimBackstopGold(token, 1_000_000)).rejects.toThrow("recently");
});

it("never puts the session token in an avatar's public address", async () => {
  await saveAvatar(token, new Uint8Array([1]), "image/png", "png");
  expect(db.uploads).toHaveLength(1);
  expect(db.uploads[0]).not.toContain(token);
  expect(String(db.row.avatar_url)).not.toContain(token);
});
