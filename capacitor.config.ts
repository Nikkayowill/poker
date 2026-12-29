import type { CapacitorConfig } from "@capacitor/cli";

// The app is server-rendered, so the native shell opens the live site instead of a bundled copy, and web changes need
// no store release. `webDir` holds only the page shown when the site cannot be reached.
// Set CAPACITOR_SERVER_URL to point a phone or emulator at a local dev server.
const serverUrl = process.env.CAPACITOR_SERVER_URL ?? "https://www.stackchips.app";

const config: CapacitorConfig = {
  appId: "app.stackchips.mobile",
  appName: "StackChips",
  webDir: "native-web",
  server: {
    url: serverUrl,
    errorPath: "index.html",
    cleartext: serverUrl.startsWith("http://"),
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
