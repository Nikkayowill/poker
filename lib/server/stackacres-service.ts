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
  stockStackAcresGroup,
  retireStackAcresStock,
  claimStackAcresStarterSeeds,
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
} from "./stackacres/animals";
export {
  waterStackAcres,
  waterStackAcresGroup,
  drawStackAcresWater,
} from "./stackacres/watering";
export {
  catchStackAcresFish,
  eatStackAcresFoodAction,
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
export {
  workStackAcresLand,
  chopStackAcresWoodTree,
  mineStackAcresStoneNode,
  gatherStackAcresForage,
  clearStackAcresUnit,
} from "./stackacres/gathering";
export {
  tapStackAcresSecretZone,
  donateStackAcresSecretItem,
  consumeStackAcresSecretItem,
  tradeStackAcresSecretItemToRay,
} from "./stackacres/secrets";
export {
  reachStackAcresQuestPlace,
  giveStackAcresGift,
  workOutAtGym,
  meetStackAcresTraveler,
  turnInStackAcresTravelerQuest,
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
  collectStackAcresVat,
  collectStackAcresCellar,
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
