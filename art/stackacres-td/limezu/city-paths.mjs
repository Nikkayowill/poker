// Offline authoring only. Use the Reldens generator's grid to route the
// short approaches between hand-placed doors and the town's main trails.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const load = createRequire(import.meta.url);
const lib = path.resolve(process.argv[2], "lib/path-finder");
const { PathFinder } = load(path.join(lib, "path-finder.js"));
const { GraphAlgorithms } = load(path.join(lib, "graph-algorithms.js"));
const { width, height, blocked, links } = JSON.parse(readFileSync(0, "utf8"));
const finder = new PathFinder();
const grid = finder.create(width, height);
const data = Array(width * height).fill(1);
for (const [x, y] of blocked) {
  grid.setWalkableAt(x, y, false);
  data[y * width + x] = 0;
}
const graph = new GraphAlgorithms();
graph.buildConnectivityGraph({ width, height, layers: [{ name: "path", data }] }, 1);
const { isFullyConnected, components } = graph.analyzeConnectivity();
if (!isFullyConnected) throw Error("Isolated ground near " + components.map(c => c[0]).join(" / "));
const paths = links.map(([x, y, tx, ty]) => {
  if (!grid.isWalkableAt(x, y)) throw Error("Blocked step " + [x, y]);
  const route = finder.findPath({ x, y }, { x: tx, y: ty }, grid);
  if (!route.length) throw Error("Missing approach " + [x, y, tx, ty]);
  return route;
});
process.stdout.write(JSON.stringify(paths));
