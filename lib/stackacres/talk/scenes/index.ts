import type { NpcId } from "../../friendship";
import type { Scene } from "../types";
import { ELSIE_SCENES } from "./elsie";
import { VINCE_SCENES } from "./vince";

/** One scene per chapter in STORY_CHAPTERS. */
export const SCENES: Readonly<Partial<Record<NpcId, readonly Scene[]>>> = { elsie: ELSIE_SCENES, vince: VINCE_SCENES };
