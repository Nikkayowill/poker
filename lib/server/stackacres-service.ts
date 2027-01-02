import "server-only";

/**
 * The farm's server API in one place. Each group lives in its own module under `./stackacres/`; routes and tests
 * import from here.
 */
export {
  StackAcresRequestError,
  type StackAcresView,
  toStackAcresErrorResponse,
} from "./stackacres/core";
export {
  type StackAcresActionResult,
  runStackAcresAction,
  readStackAcres,
  prepareStackAcresAction,
} from "./stackacres/runner";
export {
  payStackAcresUpkeep,
  buildStackAcresGreenhouse,
  expandStackAcresCapacity,
  upgradeStackAcresTool,
  upgradeStackAcresAxe,
  buyStackAcresCutter,
  buyStackAcresEquipment,
} from "./stackacres/land-and-tools";
export {
  hireStackAcresHand,
  dismissStackAcresHand,
  runStackAcresHiredHand,
} from "./stackacres/hired-hand";
export {
  buyStackAcresStock,
  stockStackAcres,
  stockStackAcresGreenhouse,
  stockStackAcresGroup,
  retireStackAcresStock,
  claimStackAcresStarterSeeds,
  visitRayForHen,
} from "./stackacres/sowing";
export {
  buyStackAcresFeed,
  feedStackAcres,
  feedStackAcresPen,
} from "./stackacres/feeding";
export {
  careForStackAcresAnimal,
  nameStackAcresAnimalFor,
  pairStackAcresAnimalsFor,
  welcomeStackAcresYoungFor,
  visitStackAcresStudFor,
  enterStackAcresFairFor,
} from "./stackacres/animals";
export {
  waterStackAcres,
  waterStackAcresGroup,
  drawStackAcresWater,
} from "./stackacres/watering";
export {
  biteStackAcresFish,
  catchStackAcresFish,
  eatStackAcresFoodAction,
  lunchAction,
} from "./stackacres/fishing-and-food";
export {
  buyStackAcresLoungeRefreshment,
  buyStackAcresLounge,
  stockStackAcresLounge,
  collectStackAcresLoungeTill,
} from "./stackacres/lounge";
export {
  sleepStackAcres,
  settleStackAcresRain,
  runStackAcresSiloFor,
  beginStackAcresDay,
} from "./stackacres/day";
export {
  buyStackAcresHuntingTag,
  buyStackAcresHuntingWeapon,
  startStackAcresHunt,
  takeStackAcresShot,
  abandonStackAcresHunt,
} from "./stackacres/hunting";
export {
  placeStackAcresFencePiece,
  removeStackAcresFencePiece,
  placeStackAcresAnimal,
  settleStackAcresHerd,
  pickUpStackAcresAnimal,
  buyStackAcresGuardDog,
  buyStackAcresCat,
  moveStackAcresGuardDog,
  buyEmpireBuilding,
  buyStackAcresAcre,
  placeOwnedEmpireBuilding,
  pickUpOwnedEmpireBuilding,
} from "./stackacres/placement";
export {
  takeOverStackAcresGrocery,
  buyStackAcresMarket,
  payStackAcresMarketLoan,
  hireStackAcresGroceryWorker,
  fireStackAcresGroceryWorker,
  collectStackAcresGroceryTill,
  orderStackAcresGrocery,
  depositStackAcresGroceryStock,
  buyStackAcresGroceryItem,
  placeStackAcresGroceryItem,
  storeStackAcresGroceryItem,
} from "./stackacres/grocery";
export {
  workStackAcresKitchen,
  buyStackAcresRestaurant,
  hireStackAcresRestaurantWorker,
  fireStackAcresRestaurantWorker,
  assignStackAcresRestaurantWorker,
  setStackAcresRestaurantMenu,
  stockStackAcresRestaurant,
  buyStackAcresRestaurantItem,
  placeStackAcresRestaurantItem,
  stockStackAcresDisplay,
  attendStackAcresRestaurant,
  startStackAcresCooking,
  finishStackAcresCooking,
  pickUpStackAcresRestaurantPlate,
  serveStackAcresRestaurantPlate,
  dropStackAcresCooking,
  collectStackAcresRestaurantTill,
} from "./stackacres/restaurant";
export { addStackAcresHouseItem, clearStackAcresHouse, placeStackAcresHouseItem } from "./stackacres/house";
export {
  workStackAcresLand,
  chopStackAcresWoodTree,
  mineStackAcresStoneNode,
  gatherStackAcresForage,
  clearStackAcresUnit,
} from "./stackacres/gathering";
export {
  reachStackAcresQuestPlace,
  giveStackAcresGift,
  hearStackAcresStory,
  workOutAtGym,
  settleStackAcresRent,
  buyStackAcresHome,
  repairStackAcresInstitution,
} from "./stackacres/town-life";
export {
  harvestStackAcres,
  replantStackAcres,
  shipStackAcresLivestock,
} from "./stackacres/harvest";
export {
  placeStackAcresMachine,
  workStackAcres,
  processRecipe,
  processStackAcresRecipeAction,
} from "./stackacres/workshop";
export {
  requestStackAcresContract,
  passStackAcresContract,
  fulfillStackAcresTownContract,
  loadStackAcresSupplyBus,
  settleStackAcresSupplyBuses,
  claimStackAcresFarmBoard,
  sellStackAcresItem,
  issueStackAcresSellingLicense,
  buildStackAcresBooth,
  buyStackAcresBakeryBread,
} from "./stackacres/town-orders";
export {
  placeStackAcresSprinklerPiece,
  removeStackAcresSprinklerPiece,
  placeStackAcresPathPiece,
  removeStackAcresPathPiece,
  placeStackAcresSoilTile,
  placeStackAcresSoilRow,
  buyStackAcresSeed,
  removeStackAcresSoilTile,
} from "./stackacres/soil-and-paths";
