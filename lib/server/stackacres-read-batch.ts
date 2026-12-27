import "server-only";
import { adminClient } from "./supabase-admin";
import type { stackAcresAcresFromBatchRows } from "./stackacres-acre-store";
import type { stackAcresClockFromBatchRow } from "./stackacres-clock-store";
import type { stackAcresEmpireBuildingFromBatchRow } from "./stackacres-empire-building-store";
import type { farmBoardFromBatchRow } from "./stackacres-farm-board-store";
import type { stackAcresFenceFromBatchRow } from "./stackacres-fence-store";
import type { stackAcresGroceryFromBatchRow } from "./stackacres-grocery-store";
import type { stackAcresGuardDogFromBatchRow } from "./stackacres-guard-dog-store";
import type { stackAcresSeedStockFromBatchRows } from "./stackacres-seed-store";
import type { SoilTileDbRow } from "./stackacres-soil-store";
import type * as store from "./stackacres-store";

type RowOf<Parser extends (row: never, ...rest: never[]) => unknown> = Parameters<Parser>[0];

/**
 * What `stackacres_read_batch` hands back: whole rows, one field per table, parsed by the same
 * `*FromBatchRow` helpers the per-table reads use. Optional fields were added by later migrations.
 */
interface StackAcresReadBatch {
  units: store.UnitDbRow[];
  feed: RowOf<typeof store.stackAcresFeedFromBatchRow>;
  water: RowOf<typeof store.stackAcresWaterFromBatchRow>;
  capacity: RowOf<typeof store.stackAcresCapacityFromBatchRows>;
  sectors: RowOf<typeof store.stackAcresSectorsFromBatchRows>;
  upkeep: RowOf<typeof store.stackAcresUpkeepFromBatchRow>;
  museum: RowOf<typeof store.stackAcresMuseumFromBatchRows>;
  tool: RowOf<typeof store.stackAcresToolTierFromBatchRow>;
  wheat_plots: store.WheatPlotDbRow[];
  machines: store.MachineDbRow[];
  inventory: RowOf<typeof store.stackAcresInventoryFromBatchRows>;
  contract: RowOf<typeof store.stackAcresOpenContractFromBatchRow>;
  influence: RowOf<typeof store.stackAcresInfluenceFromBatchRow>;
  secret_ledger: RowOf<typeof store.stackAcresSecretLedgerQtyFromBatchRows>;
  greenhouse: unknown;
  crop_fields: unknown;
  soil_tiles: SoilTileDbRow[];
  seed_stock: RowOf<typeof stackAcresSeedStockFromBatchRows>;
  friendship: RowOf<typeof store.stackAcresFriendshipFromBatchRows>;
  aging_manifests: store.VatManifestDbRow[];
  cutters: RowOf<typeof store.stackAcresCuttersFromBatchRows>;
  story: RowOf<typeof store.stackAcresStoryFromBatchRow>;
  farm_board_daily: RowOf<typeof farmBoardFromBatchRow>;
  farm_board_weekly: RowOf<typeof farmBoardFromBatchRow>;
  energy?: RowOf<typeof store.stackAcresEnergyFromBatchRow>;
  clock?: RowOf<typeof stackAcresClockFromBatchRow>;
  wood_nodes?: store.WoodNodeDbRow[];
  land_obstacles?: store.LandObstacleDbRow[];
  forage_nodes?: store.ForageNodeDbRow[];
  axe?: RowOf<typeof store.stackAcresAxeLevelFromBatchRow>;
  fences?: RowOf<typeof stackAcresFenceFromBatchRow>[];
  guard_dogs?: RowOf<typeof stackAcresGuardDogFromBatchRow>[];
  empire_buildings?: RowOf<typeof stackAcresEmpireBuildingFromBatchRow>[];
  grocery?: RowOf<typeof stackAcresGroceryFromBatchRow>;
  acres?: RowOf<typeof stackAcresAcresFromBatchRows>;
}

export async function readStackAcresBatch(profileId: string, day: string): Promise<StackAcresReadBatch | null> {
  const supabase = adminClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("stackacres_read_batch", {
    p_profile_id: profileId,
    p_day: day,
  });
  if (error) throw new Error(`Could not load your farm: ${error.message}`);
  return data as StackAcresReadBatch;
}
