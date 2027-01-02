import "server-only";

/**
 * The farm's main saved tables in one place. Each group lives in its own module under `./stackacres-tables/`;
 * the service, the other stores and tests import from here.
 */
export {
  type StoredStackAcresUnit,
  __resetStackAcresForTest,
  __stackacresHarvestsForTest,
  type UnitDbRow,
  GreenhouseFullError,
  SoilSlotConflictError,
  listStackAcresUnits,
  getStackAcresUnit,
  countOccupiedStackAcresUnits,
  createStackAcresUnit,
  setStackAcresUnitPosition,
  feedStackAcresUnit,
  careStackAcresUnit,
  waterStackAcresUnit,
  collectStackAcresUnit,
  retireStackAcresUnit,
  abandonStackAcresUnit,
  clearStackAcresMuck,
} from "./stackacres-tables/units";
export { stackAcresUnitFromBatchRow } from "./stackacres-tables/units";
export {
  type MealPlan,
  type StockedVenue,
  holdStackAcresGoods,
  pickStackAcresForageAtOnce,
  returnStrandedStackAcresGoods,
  settleStackAcresHeldGoods,
  settleStackAcresHuntAtOnce,
  startStackAcresMachineAtOnce,
  stockStackAcresVenueAtOnce,
  waterStackAcresUnitsAtOnce,
  feedStackAcresUnitAtOnce,
  landStackAcresFishAtOnce,
  swingStackAcresLandAtOnce,
} from "./stackacres-tables/at-once";
export { type HarvestUnitPlan, harvestStackAcresUnitsAtOnce } from "./stackacres-tables/harvest";
export {
  stackAcresCapacityFromBatchRows,
  readStackAcresCapacity,
  adjustStackAcresCapacity,
  stackAcresSectorsFromBatchRows,
  readStackAcresSectors,
  recordStackAcresSectorCleared,
  stackAcresCropFieldsUnlockedFromBatchRow,
  readStackAcresCropFieldsUnlocked,
  recordStackAcresCropFieldsUnlocked,
  stackAcresGreenhouseFromBatchRow,
  readStackAcresGreenhouse,
  countGreenhouseStackAcresUnits,
  buildStackAcresGreenhouseRow,
  stackAcresUpkeepFromBatchRow,
  readStackAcresUpkeep,
  raiseStackAcresUpkeep,
  takeStackAcresUpkeep,
} from "./stackacres-tables/land";
export {
  stackAcresToolTierFromBatchRow,
  readStackAcresToolTier,
  upgradeStackAcresToolTier,
  stackAcresAxeLevelFromBatchRow,
  readStackAcresAxeLevel,
  upgradeStackAcresAxeLevel,
  stackAcresCuttersFromBatchRows,
  readStackAcresCutters,
  recordStackAcresCutter,
} from "./stackacres-tables/equipment";
export {
  stackAcresFeedFromBatchRow,
  readStackAcresFeed,
  adjustStackAcresFeed,
  stackAcresWaterFromBatchRow,
  readStackAcresWater,
  adjustStackAcresWater,
  fillStackAcresWater,
} from "./stackacres-tables/feed-and-water";
export {
  type StackAcresHarvestEntry,
  recordStackAcresHarvests,
  stackAcresSecretLedgerQtyFromBatchRows,
  buildStackAcresMarketBooth,
  recordStackAcresFlag,
  recordStackAcresCat,
  readStackAcresSecretLedgerQty,
  adjustStackAcresSecretLedger,
} from "./stackacres-tables/ledgers";
export {
  stackAcresInventoryFromBatchRows,
  readStackAcresInventory,
  adjustStackAcresInventory,
  processStackAcresRecipe,
  processStackAcresRecipeMulti,
} from "./stackacres-tables/inventory";
export {
  type StoredMachine,
  type MachineDbRow,
  machineFromRow,
  listStackAcresMachines,
  createStackAcresMachine,
  startStackAcresMachine,
  collectStackAcresMachine,
  collectStackAcresMachineAtOnce,
  writeStackAcresSiloFeeds,
} from "./stackacres-tables/machines";
export {
  type StoredContract,
  stackAcresOpenContractFromBatchRow,
  readStackAcresOpenContract,
  listStackAcresFilledSupply,
  createStackAcresContract,
  fulfillStackAcresContract,
  passStackAcresContract,
  readStackAcresLastContractPassDay,
  stackAcresInfluenceFromBatchRow,
  readStackAcresInfluence,
  adjustStackAcresInfluence,
} from "./stackacres-tables/town-orders";
export {
  type StoredFriendshipRow,
  stackAcresFriendshipFromBatchRows,
  readStackAcresFriendship,
  hearStackAcresStory,
  giveStackAcresGift,
} from "./stackacres-tables/friendship";
export {
  type StoredStackAcresEnergy,
  stackAcresEnergyFromBatchRow,
  readStackAcresEnergy,
  writeStackAcresEnergy,
  eatStackAcresFood,
} from "./stackacres-tables/energy";
export {
  type StoredWoodNode,
  type WoodNodeDbRow,
  getOrCreateStackAcresWoodNode,
  commitStackAcresWoodSwingSpendingEnergy,
  creditStackAcresHarvest,
  stackAcresWoodNodeStatesFromBatchRows,
  listStackAcresWoodNodeStates,
  type LandObstacleDbRow,
  getOrCreateStackAcresLandObstacle,
  writeStackAcresLandObstacle,
  stackAcresLandObstacleStatesFromBatchRows,
  listStackAcresLandObstacleStates,
  type StoredForageNode,
  type ForageNodeDbRow,
  getOrCreateStackAcresForageNode,
  writeStackAcresForagePick,
  stackAcresForageNodeStatesFromBatchRows,
  listStackAcresForageNodeStates,
} from "./stackacres-tables/gathering";
