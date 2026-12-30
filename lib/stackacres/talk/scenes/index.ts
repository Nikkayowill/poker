import type { NpcId } from "../../friendship";
import type { Scene } from "../types";
import { ADA_SCENES } from "./ada";
import { BRUNO_SCENES } from "./bruno";
import { DEV_SCENES } from "./dev";
import { ELSIE_SCENES } from "./elsie";
import { GEMMA_SCENES } from "./gemma";
import { IVY_SCENES } from "./ivy";
import { JONAH_SCENES } from "./jonah";
import { KIKO_SCENES } from "./kiko";
import { LUIS_SCENES } from "./luis";
import { MAYA_SCENES } from "./maya";
import { PABLO_SCENES } from "./pablo";
import { PIERRE_SCENES } from "./pierre";
import { QUINN_SCENES } from "./quinn";
import { RAY_SCENES } from "./ray";
import { RHEA_SCENES } from "./rhea";
import { UMA_SCENES } from "./uma";
import { VINCE_SCENES } from "./vince";
import { YUSUF_SCENES } from "./yusuf";

/** One scene per chapter in STORY_CHAPTERS. */
export const SCENES: Readonly<Partial<Record<NpcId, readonly Scene[]>>> = {
  ada: ADA_SCENES,
  bruno: BRUNO_SCENES,
  dev: DEV_SCENES,
  elsie: ELSIE_SCENES,
  gemma: GEMMA_SCENES,
  ivy: IVY_SCENES,
  jonah: JONAH_SCENES,
  kiko: KIKO_SCENES,
  luis: LUIS_SCENES,
  maya: MAYA_SCENES,
  pablo: PABLO_SCENES,
  pierre: PIERRE_SCENES,
  quinn: QUINN_SCENES,
  ray: RAY_SCENES,
  rhea: RHEA_SCENES,
  uma: UMA_SCENES,
  vince: VINCE_SCENES,
  yusuf: YUSUF_SCENES,
};
