// Loads the game's TypeScript rule modules (with the "@/" alias) using the Vite that ships inside Vitest.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const vite = await import(pathToFileURL(createRequire(require.resolve("vitest/package.json")).resolve("vite")).href);

export async function loadTs(path) {
  const server = await vite.createServer({
    configFile: false,
    root,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: {
      alias: { "server-only": root + "lib/server/server-only-stub.ts", "@": root.replace(/\/$/, "") },
    },
  });
  try {
    return { module: await server.ssrLoadModule(path), close: () => server.close() };
  } catch (error) {
    await server.close();
    throw error;
  }
}
