import type { NpcId } from "../../friendship";
import type { Scene } from "../types";
import { ELSIE_SCENES } from "./elsie";
import { IVY_SCENES } from "./ivy";
import { JONAH_SCENES } from "./jonah";
import { PIERRE_SCENES } from "./pierre";
import { RAY_SCENES } from "./ray";
import { VINCE_SCENES } from "./vince";

/** One scene per chapter in STORY_CHAPTERS. */
export const SCENES: Readonly<Partial<Record<NpcId, readonly Scene[]>>> = {
  ray: RAY_SCENES,
  ivy: IVY_SCENES,
  pierre: PIERRE_SCENES,
  jonah: JONAH_SCENES,
  elsie: ELSIE_SCENES,
  vince: VINCE_SCENES,
};
