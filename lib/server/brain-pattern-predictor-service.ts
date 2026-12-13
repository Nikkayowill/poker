import "server-only";
import { PATTERN_PREDICTOR_CONFIG } from "@/lib/arcade/brain-streak-rounds";
import { createBrainStreakService } from "./brain-streak-service";

/** This game's id in ante_up_attempts; see lib/server/ante-up-store.ts. */
const GAME = "pattern-predictor";

export const patternPredictorService = createBrainStreakService(GAME, PATTERN_PREDICTOR_CONFIG);
