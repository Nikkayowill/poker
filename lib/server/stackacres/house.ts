import "server-only";

/**
 * The player's house: moving, storing and adding furniture. It is all free, so no Gold moves here.
 */

import { randomUUID } from "crypto";
import {
  emptiedHouse,
  HOUSE_PROBLEMS,
  houseLayoutProblem,
  type HouseItemKind,
  type HousePlacement,
  isHouseItemKind,
  withHousePiece,
} from "@/lib/stackacres/house-layout";
import { ensureProfile } from "../profile-store";
import { readStackAcresHouse, writeStackAcresHouse } from "../stackacres-house-store";
import { refusal, StackAcresRequestError, type StackAcresView, view, withRound } from "./core";

async function changeHouse(
  token: string,
  now: Date,
  change: (layout: readonly HousePlacement[]) => HousePlacement[],
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { layout, version } = await readStackAcresHouse(profile.id);
      const next = change(layout);
      const problem = houseLayoutProblem(next);
      if (problem) throw new StackAcresRequestError(HOUSE_PROBLEMS[problem], 409);
      if (await writeStackAcresHouse(profile.id, version, next)) return await view(profile, now);
    }
    throw new StackAcresRequestError("Something else changed in the house. Try again.", 409);
  } catch (error) {
    throw await withRound(profile.id, now, error);
  }
}

export async function addStackAcresHouseItem(token: string, input: { kind: HouseItemKind; tx: number; ty: number }, now = new Date()): Promise<StackAcresView> {
  const { kind, tx, ty } = input;
  if (!isHouseItemKind(kind)) throw await refusal((await ensureProfile(token)).id, now, "That doesn't go in the house.", 400);
  const piece: HousePlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(tx), ty: Math.trunc(ty) };
  return changeHouse(token, now, (layout) => withHousePiece(layout, piece));
}

/** With no square, the piece goes into storage. */
export async function placeStackAcresHouseItem(token: string, input: { id: string; to: { tx: number; ty: number } | null }, now = new Date()): Promise<StackAcresView> {
  return changeHouse(token, now, (layout) => {
    const piece = layout.find((item) => item.id === input.id);
    if (!piece) throw new StackAcresRequestError("That isn't in your house.", 404);
    return withHousePiece(layout, { ...piece, tx: input.to ? Math.trunc(input.to.tx) : null, ty: input.to ? Math.trunc(input.to.ty) : null });
  });
}

/** Everything into storage, so the room can be done over from bare. */
export async function clearStackAcresHouse(token: string, now = new Date()): Promise<StackAcresView> {
  return changeHouse(token, now, emptiedHouse);
}
