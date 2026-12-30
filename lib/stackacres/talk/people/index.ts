/**
 * Everyone with lines written, by stored id. Some ids differ from the name on screen (ivy is Beara, kiko Kito,
 * maya Mateo, uma Umar).
 */
import type { Persona } from "../types";
import { ADA } from "./ada";
import { BRUNO } from "./bruno";
import { CORA } from "./cora";
import { DEV } from "./dev";
import { ELSIE } from "./elsie";
import { GEMMA } from "./gemma";
import { GUS } from "./gus";
import { HANK } from "./hank";
import { IRIS } from "./iris";
import { JONAH } from "./jonah";
import { KIKO } from "./kiko";
import { LUIS } from "./luis";
import { MAYA } from "./maya";
import { MABEL } from "./mabel";
import { PRIYA } from "./priya";
import { LENA } from "./lena";
import { TOMAS } from "./tomas";
import { SAM } from "./sam";
import { FELIX } from "./felix";
import { NED } from "./ned";
import { OLIVE } from "./olive";
import { HUGO } from "./hugo";
import { WINNIE } from "./winnie";
import { TILLY } from "./tilly";
import { IVY } from "./ivy";
import { PABLO } from "./pablo";
import { PIERRE } from "./pierre";
import { QUINN } from "./quinn";
import { RAY } from "./ray";
import { RHEA } from "./rhea";
import { UMA } from "./uma";
import { VINCE } from "./vince";
import { YUSUF } from "./yusuf";

export const PEOPLE: Readonly<Record<string, Persona>> = {
  ada: ADA,
  ray: RAY,
  ivy: IVY,
  pierre: PIERRE,
  bruno: BRUNO,
  dev: DEV,
  elsie: ELSIE,
  gemma: GEMMA,
  jonah: JONAH,
  kiko: KIKO,
  luis: LUIS,
  maya: MAYA,
  pablo: PABLO,
  quinn: QUINN,
  rhea: RHEA,
  uma: UMA,
  vince: VINCE,
  yusuf: YUSUF,
  mabel: MABEL,
  priya: PRIYA,
  lena: LENA,
  tomas: TOMAS,
  sam: SAM,
  felix: FELIX,
  ned: NED,
  olive: OLIVE,
  hugo: HUGO,
  winnie: WINNIE,
  tilly: TILLY,
  cora: CORA,
  hank: HANK,
  iris: IRIS,
  gus: GUS,
};
