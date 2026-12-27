import type { StackAcresCrop } from "./catalogue";

/**
 * Which crop's three frames a stock kind draws. Every crop id IS its own art
 * id -- all 16 Gr8FarmPack crop ids equal their own sprite file prefix (see
 * ./items.ts's own note on that identity). `CropArt` is therefore just
 * `StackAcresCrop` restated under its own name.
 */
export type CropArt = StackAcresCrop;

/** 0 seedling, 1 sprout, 2 mature and ready to harvest. */
export type CropStage = 0 | 1 | 2;
