import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DIR = path.join(process.cwd(), "supabase/migrations");
const files = readdirSync(DIR).filter((file) => file.endsWith(".sql")).sort();
const sql = files.map((file) => readFileSync(path.join(DIR, file), "utf8")).join("\n").replace(/--.*$/gm, "").toLowerCase();

const names = (pattern: RegExp) => new Set([...sql.matchAll(pattern)].map((match) => match[1]));

describe("the migrations", () => {
  it("each have their own fourteen-digit version", () => {
    expect(files.filter((file) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(file))).toEqual([]);
    expect(new Set(files.map((file) => file.slice(0, 14))).size).toBe(files.length);
  });

  it("turn on row level security for every table they create", () => {
    const created = names(/create table (?:if not exists )?(?:public\.)?"?([a-z0-9_]+)"?\s*\(/g);
    const dropped = names(/drop table (?:if exists )?(?:public\.)?"?([a-z0-9_]+)"?/g);
    const secured = names(/alter table (?:if exists )?(?:only )?(?:public\.)?"?([a-z0-9_]+)"?\s+enable row level security/g);
    expect(created.size).toBeGreaterThan(100);
    expect([...created].filter((table) => !secured.has(table) && !dropped.has(table))).toEqual([]);
  });
});
