// Plays StackAcres on this computer with a stocked practice farm and no database.
// Run: pnpm practice           (this computer)
//      pnpm practice --phone   (a phone on the same Wi-Fi too)
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const phone = process.argv.includes("--phone");
const port = process.env.PORT ?? "3000";
const env = { ...process.env };

// Next.js reads the .env files itself, but never over a name that is already set. So every name they hold is set
// to nothing first, and nothing real (the database, Stripe, Redis) can be reached from a practice farm.
for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) {
  const path = `${root}/${file}`;
  if (!existsSync(path)) continue;
  for (const [, name] of readFileSync(path, "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)) env[name] = "";
}
for (const name of Object.keys(env)) if (/SUPABASE|STRIPE|UPSTASH/.test(name)) env[name] = "";
Object.assign(env, {
  STACKACRES_PRACTICE: "1",
  STACKACRES_DEV_BYPASS_ACCESS: "1",
  CHRONO_DELOREAN_MODE: "1",
  NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED: "1",
  ADMIN_SECRET: randomBytes(24).toString("hex"),
});

const open = "/api/dev/practice-farm";
console.log(`\nWhen it says Ready, open http://localhost:${port}${open}`);
if (phone) {
  const hosts = Object.values(networkInterfaces()).flat().filter((at) => at?.family === "IPv4" && !at.internal).map((at) => at.address);
  // Next.js turns away a development page opened from an address it was not told about.
  env.STACKACRES_PRACTICE_HOSTS = hosts.join(",");
  for (const host of hosts) console.log(`On a phone on the same Wi-Fi: http://${host}:${port}${open}`);
}
console.log("Each visit to that address makes a new farm. Stopping the server throws them all away.\n");

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", "--port", port, "--hostname", phone ? "0.0.0.0" : "localhost"], { cwd: root, env, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
