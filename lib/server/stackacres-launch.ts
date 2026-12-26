import "server-only";
import { STACKACRES_FREE } from "@/lib/stackacres/free-access";
import { adminClient } from "./supabase-admin";

declare global {
  var __stackAcresFree: boolean | undefined;
}

export async function stackAcresFree(): Promise<boolean> {
  const db = adminClient();
  if (!db) return globalThis.__stackAcresFree ?? STACKACRES_FREE;
  const { data, error } = await db.from("stackacres_launch_access").select("free").eq("singleton", true).single();
  if (error || typeof data?.free !== "boolean") throw new Error("Could not read StackAcres launch access.");
  return data.free;
}

// Only profile display may lag briefly. The game and checkout always read the current setting.
let display: { free: boolean; until: number } | undefined;
export async function displayFreeAccess() {
  if (!adminClient()) return stackAcresFree();
  if (display && display.until > Date.now()) return display.free;
  try {
    const free = await stackAcresFree();
    display = { free, until: Date.now() + 10_000 };
    return free;
  } catch {
    // Keep unrelated profile operations available during a settings outage.
    return display?.free ?? STACKACRES_FREE;
  }
}

export async function setStackAcresFree(free: boolean) {
  const db = adminClient();
  if (!db) {
    globalThis.__stackAcresFree = free;
    return;
  }
  const { data, error } = await db.from("stackacres_launch_access").update({ free }).eq("singleton", true).select("free").single();
  if (error || data?.free !== free) throw new Error("Could not update StackAcres launch access.");
  display = undefined;
}
