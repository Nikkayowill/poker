import "server-only";

import { NO_SKILL_XP, SKILL_IDS, parseSkillXp, type SkillId, type SkillXp } from "@/lib/stackacres/skills";
import { adminClient } from "./supabase-admin";

/**
 * XP a farmer has earned in each skill (lib/stackacres/skills.ts), in
 * `homestead_skills`. It only goes up, and the add is one atomic statement in
 * the database, so two actions landing together never lose each other's XP.
 */

declare global {
  var __riverRoomStackAcresSkills: Map<string, Record<SkillId, number>> | undefined;
}

const memorySkills = globalThis.__riverRoomStackAcresSkills ?? new Map<string, Record<SkillId, number>>();
globalThis.__riverRoomStackAcresSkills = memorySkills;

export function __resetStackAcresSkillsForTest(): void {
  memorySkills.clear();
}

export async function readStackAcresSkillXp(profileId: string): Promise<SkillXp> {
  const supabase = adminClient();
  if (!supabase) return { ...NO_SKILL_XP, ...(memorySkills.get(profileId) ?? {}) };
  const { data, error } = await supabase.from("homestead_skills").select("skill, xp").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your skills: ${error.message}`);
  return parseSkillXp((data ?? []) as { skill: unknown; xp: unknown }[]);
}

/** Adds whole XP to one skill and returns its new total. */
export async function addStackAcresSkillXp(profileId: string, skill: SkillId, amount: number): Promise<number> {
  const whole = Math.trunc(amount);
  if (!SKILL_IDS.includes(skill) || !(whole >= 1)) throw new Error("Skill XP only goes up.");
  const supabase = adminClient();
  if (!supabase) {
    const held = memorySkills.get(profileId) ?? { ...NO_SKILL_XP };
    held[skill] += whole;
    memorySkills.set(profileId, held);
    return held[skill];
  }
  const { data, error } = await supabase.rpc("add_homestead_skill_xp", {
    p_profile_id: profileId,
    p_skill: skill,
    p_amount: whole,
  });
  if (error) throw new Error(`Could not add to your ${skill}: ${error.message}`);
  return Number(data);
}
