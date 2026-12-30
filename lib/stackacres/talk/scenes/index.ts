import type { NpcId } from "../../friendship";
import type { Scene } from "../types";
import { ADA_SCENES } from "./ada";
import { BRUNO_SCENES } from "./bruno";
import { DEV_SCENES } from "./dev";
import { ELSIE_SCENES } from "./elsie";
import { IVY_SCENES } from "./ivy";
import { JONAH_SCENES } from "./jonah";
import { KIKO_SCENES } from "./kiko";
import { PIERRE_SCENES } from "./pierre";
import { RAY_SCENES } from "./ray";
import { VINCE_SCENES } from "./vince";

/** One scene per chapter in STORY_CHAPTERS. */
export const SCENES: Readonly<Partial<Record<NpcId, readonly Scene[]>>> = {
  ray: RAY_SCENES,
  ivy: IVY_SCENES,
  pierre: PIERRE_SCENES,
  jonah: JONAH_SCENES,
  ada: ADA_SCENES,
  bruno: BRUNO_SCENES,
  dev: DEV_SCENES,
  kiko: KIKO_SCENES,
  elsie: ELSIE_SCENES,
  vince: VINCE_SCENES,
};
