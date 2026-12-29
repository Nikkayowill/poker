import { BARRELS, PERKS } from "@/lib/stackdead/content";
import { bloodSpots } from "@/lib/stackdead/hitfx";
import { recordEscape, saveProgress } from "@/lib/stackdead/progress";
import { currentWeapon, enemyDef } from "@/lib/stackdead/sim";
import type { PickupKind, SimEvent } from "@/lib/stackdead/types";
import { isHoundRound } from "@/lib/stackdead/waves";
import { type SceneShared, COLORS, PICKUP_COLORS } from "./shared";

const DENIALS = { points: "NOT ENOUGH POINTS", power: "NEEDS POWER", fuses: "NEEDS ALL THE FUSES", owner: "NOT YOUR GUN", full: "ALREADY FULL", spinning: "STILL SPINNING" };
const BLOOD = 0x8f1d22;
const KILL_COLOR: Record<string, number> = { bloater: 0x9fb23a, spitter: 0x6fa83a };
const PICKUP_NAMES: Record<PickupKind, string> = { instakill: "INSTA-KILL", nuke: "KABOOM", double: "DOUBLE POINTS", maxammo: "MAX AMMO", carpenter: "CARPENTER" };

/** What each thing the sim reports looks and feels like: particles, camera shake, banners and vibration. */
export function react(scene: SceneShared, event: SimEvent): void {
  switch (event.type) {
    case "shot":
      scene.effects.burst(event.pos.x, event.pos.y, 3, 0xffe066, 60, 0.08);
      if (event.player !== scene.localPlayer) break;
      scene.gunFx.shot();
      scene.buzz(currentWeapon(scene.me).id === "shotgun" ? 30 : currentWeapon(scene.me).id === "pistol" ? 14 : 0);
      break;
    case "hit":
      if (event.target === "player") {
        const at = (scene.sim.players[event.player ?? scene.localPlayer] ?? scene.me).pos;
        scene.effects.sprayAt(at, Math.atan2(at.y - event.pos.y, at.x - event.pos.x), 9, 0xc01820, 200, 0.35);
        if (event.player !== scene.localPlayer) break;
        scene.personFx.hurt(at, event.pos);
        scene.cameras.main.shake(90, 0.004);
        scene.buzz(28);
        break;
      }
      scene.effects.markHit(event.pos, event.precision ? 0xffd34d : 0xffffff, event.precision ? 7 : 5, 0.14);
      if (event.angle !== undefined) {
        const blood = event.precision ? 0x9c1f26 : BLOOD;
        scene.effects.sprayAt(event.pos, event.angle, event.precision ? 18 : 12, blood, event.precision ? 280 : 230, 0.55, 1.7);
        scene.effects.burst(event.pos.x, event.pos.y, event.precision ? 7 : 4, blood, 90, 0.3);
        for (const spot of bloodSpots(event.angle, scene.lowQuality ? 1 : event.precision ? 3 : 2, event.precision ? 70 : 50, Math.random)) scene.effects.addDrop(event.pos.x + spot.dx, event.pos.y + spot.dy, spot.r, blood);
        if (event.precision) scene.effects.burst(event.pos.x, event.pos.y, 3, 0xffd34d, 120, 0.18);
      } else {
        scene.effects.burst(event.pos.x, event.pos.y, event.precision ? 8 : 5, event.precision ? 0xffd34d : 0xc8ffb8, event.precision ? 170 : 120, 0.25);
      }
      break;
    case "wall":
      scene.effects.burst(event.pos.x, event.pos.y, 3, 0x9fb0c8, 80, 0.2);
      break;
    case "melee":
      if (event.player === scene.localPlayer) scene.personFx.knife();
      if (event.hit) {
        scene.effects.burst(event.pos.x + Math.cos(event.aim) * 26, event.pos.y + Math.sin(event.aim) * 26, 9, 0xe8eef7, 140, 0.18);
        scene.cameras.main.shake(60, 0.003);
      }
      break;
    case "bite":
      scene.personFx.bite(event.id, event.pos, event.angle, event.hit);
      break;
    case "kill": {
      scene.effects.markHit(event.pos, 0xff4a3a, 10, 0.3);
      const color = KILL_COLOR[event.defId] ?? BLOOD;
      const def = enemyDef(event.defId);
      if (event.angle !== undefined) scene.effects.sprayAt(event.pos, event.angle, 14, color, 260, 0.55);
      else scene.effects.burst(event.pos.x, event.pos.y, 12, color, 200, 0.5);
      const ahead = event.angle === undefined ? 0 : def.radius * 0.8;
      scene.effects.addSplat(event.pos.x + Math.cos(event.angle ?? 0) * ahead, event.pos.y + Math.sin(event.angle ?? 0) * ahead, def.radius * 1.2, color, 0.3, 7);
      scene.people.dropCorpse(event.id, event.defId, event.pos, event.angle);
      if (event.points > 0 && (event.by === null || event.by === scene.localPlayer)) scene.hud.popup(event.pos, `+${event.points}`, event.points > def.score ? "#ffe9a8" : "#d9ffcf", 14);
      break;
    }
    case "barrel":
      scene.effects.burst(event.pos.x, event.pos.y, 50, 0xff8a3d, 460, 0.65);
      scene.effects.addSplat(event.pos.x, event.pos.y, BARRELS.blastRadius * 0.45, 0x0b0b0b, 0.55, 14);
      scene.cameras.main.shake(220, 0.008);
      scene.buzz(70);
      break;
    case "throw":
      scene.buzz(12);
      break;
    case "spitwind":
      scene.effects.burst(event.pos.x + Math.cos(event.angle) * 14, event.pos.y + Math.sin(event.angle) * 14, 5, 0xb6ff5a, 50, 0.4);
      break;
    case "spit":
      scene.effects.burst(event.pos.x + Math.cos(event.angle) * 16, event.pos.y + Math.sin(event.angle) * 16, 6, 0xb6ff5a, 130, 0.3);
      break;
    case "spitburst":
      scene.effects.burst(event.pos.x, event.pos.y, event.hit ? 12 : 6, 0x8fd13a, event.hit ? 170 : 110, 0.35);
      scene.effects.addSplat(event.pos.x, event.pos.y, event.hit ? 12 : 9, 0x6fa83a, 0.35, 6);
      break;
    case "blast":
      scene.effects.burst(event.pos.x, event.pos.y, scene.lowQuality ? 24 : 60, 0xffa04a, 520, 0.7);
      scene.effects.burst(event.pos.x, event.pos.y, scene.lowQuality ? 8 : 18, 0xfff1a8, 260, 0.35);
      scene.effects.addSplat(event.pos.x, event.pos.y, event.radius * 0.4, 0x0b0b0b, 0.5, 14);
      scene.cameras.main.shake(260, 0.009);
      scene.buzz(80);
      break;
    case "burst":
      scene.effects.burst(event.pos.x, event.pos.y, scene.lowQuality ? 14 : 30, 0xb7e05a, 300, 0.55);
      scene.effects.addSplat(event.pos.x, event.pos.y, event.radius * 0.5, 0x9fd13a, 0.32, 9);
      scene.cameras.main.shake(120, 0.005);
      break;
    case "waveclear":
      scene.banner = { text: event.flawless ? `ROUND ${event.number} OVER\nFLAWLESS  +${event.flawless}` : `ROUND ${event.number} OVER`, left: 2.4, size: 26 };
      break;
    case "pickup":
      scene.effects.burst(event.pos.x, event.pos.y, 14, PICKUP_COLORS[event.kind], 150, 0.6);
      scene.hint = { text: PICKUP_NAMES[event.kind], left: 1.8 };
      break;
    case "wave":
      scene.banner = { text: event.finale ? `ROUND ${event.number}\nTHE MAYOR` : isHoundRound(event.number) ? `ROUND ${event.number}\nSPRINTERS` : `ROUND ${event.number}`, left: 2.4, size: 30 };
      break;
    case "board":
      if (event.kind !== "fix") scene.personFx.tear(event.pos, scene.sim.enemies);
      scene.effects.burst(event.pos.x, event.pos.y, event.kind === "gone" ? 18 : 7, COLORS.wood, event.kind === "gone" ? 240 : 130, 0.45);
      if (event.kind === "gone") scene.cameras.main.shake(100, 0.004);
      break;
    case "buy":
      if (event.player !== scene.localPlayer) break;
      scene.hint = { text: event.what === "door" ? "DOOR OPENED" : event.what === "gun" ? "NEW GUN" : event.what === "grenade" ? "FRAG" : "AMMO", left: 1.4 };
      scene.buzz(25);
      break;
    case "portal":
      scene.effects.burst(event.from.x, event.from.y, 30, 0x8a6aff, 300, 0.6);
      scene.cameras.main.flash(260, 150, 110, 255);
      scene.hint = { text: event.inside ? "THE SECRET ROOM" : "BACK IN THE LAIR", left: 2 };
      scene.buzz(40);
      scene.effects.burst(event.to.x, event.to.y, 30, 0x9fe8ff, 300, 0.6);
      break;
    case "boxspin":
      scene.hint = { text: "MYSTERY BOX", left: event.seconds };
      break;
    case "boxland":
      scene.effects.burst(event.pos.x, event.pos.y - 40, 26, 0xfff0a0, 300, 0.6);
      scene.hint = { text: event.name.toUpperCase(), left: 2.4 };
      scene.buzz(30);
      break;
    case "boxtake":
      if (event.player !== scene.localPlayer) break;
      if (event.taken) {
        scene.effects.burst(event.pos.x, event.pos.y - 40, 40, 0xb583ff, 360, 0.7);
        scene.hint = { text: `${event.name.toUpperCase()} TAKEN`, left: 1.8 };
      } else scene.hint = { text: "IT GOT AWAY", left: 1.6 };
      break;
    case "shatter":
      scene.effects.burst(event.pos.x, event.pos.y, 14, 0xc9f4ff, 280, 0.5);
      break;
    case "pack":
      if (event.player !== scene.localPlayer) break;
      scene.effects.burst(event.pos.x, event.pos.y, 40, 0xb583ff, 380, 0.7);
      scene.cameras.main.flash(160, 190, 150, 255);
      scene.hint = { text: event.name.toUpperCase(), left: 2.2 };
      scene.buzz(60);
      break;
    case "power":
      scene.effects.burst(event.pos.x, event.pos.y, 40, 0xffe066, 380, 0.7);
      scene.cameras.main.flash(220, 255, 240, 160);
      scene.cameras.main.shake(160, 0.006);
      scene.hint = { text: "THE MACHINES HAVE POWER", left: 3 };
      scene.buzz(70);
      break;
    case "log":
      scene.reading = { title: event.title, text: event.text, left: event.first ? 14 : 10 };
      break;
    case "fuse":
      scene.effects.burst(event.pos.x, event.pos.y, 18, 0xffe066, 220, 0.5);
      scene.hint = { text: `FUSE ${event.have}/${event.of}`, left: 2.2 };
      scene.buzz(40);
      break;
    case "lockdown":
      scene.cameras.main.shake(300, 0.01);
      scene.banner = { text: "LOCKDOWN\nHOLD OUT", left: 3, size: 32 };
      scene.buzz(120);
      break;
    case "eggdone":
      scene.effects.burst(event.pos.x, event.pos.y, 70, 0xffe066, 520, 0.8);
      scene.cameras.main.flash(260, 255, 240, 170);
      scene.cameras.main.shake(260, 0.01);
      scene.banner = { text: "SYSTEM RESET\nGUNS UPGRADED", left: 3.5, size: 28 };
      scene.buzz(160);
      break;
    case "bossrise":
      scene.cameras.main.shake(500, 0.008);
      scene.banner = { text: `${event.title} IS WAITING\nIN THE EAST YARD`, left: 4, size: 24 };
      scene.buzz(160);
      break;
    case "bosswake":
      scene.effects.burst(event.pos.x, event.pos.y, 60, 0x8f1d22, 420, 0.8);
      scene.cameras.main.shake(700, 0.012);
      scene.banner = { text: `${event.title}\nIS COMING`, left: 3.5, size: 30 };
      scene.buzz(240);
      break;
    case "rage":
      scene.bossFx.rage(event.pos, event.phase);
      scene.effects.burst(event.pos.x, event.pos.y, 50, 0xff3b30, 380, 0.7);
      scene.cameras.main.flash(180, 255, 80, 60);
      scene.cameras.main.shake(600, 0.011);
      scene.buzz(200);
      break;
    case "roar":
      scene.cameras.main.shake(500, 0.009);
      scene.effects.burst(event.pos.x, event.pos.y, 22, 0x6b1b1f, 260, 0.6);
      scene.hint = { text: "IT ROARS", left: 1.6 };
      scene.buzz(120);
      break;
    case "charge":
      scene.hint = { text: "CHARGE: MOVE SIDEWAYS", left: 1.2 };
      break;
    case "leapwind":
      scene.hint = { text: "LEAP: MOVE SIDEWAYS", left: 1.2 };
      break;
    case "scream":
      scene.cameras.main.shake(260, 0.006);
      scene.effects.burst(event.pos.x, event.pos.y, 20, 0xe9a8ff, event.radius, 0.5);
      scene.hint = { text: "SCREAM: THEY ARE FASTER", left: 1.6 };
      break;
    case "puddle":
      scene.effects.addSplat(event.pos.x, event.pos.y, event.radius * 0.7, 0x6fc23a, 0.35, 8);
      break;
    case "slamwind":
      scene.hint = { text: "SLAM: GET OUT OF THE RING", left: 1.2 };
      break;
    case "slam":
      scene.bossFx.slam(event.pos, event.radius);
      scene.cameras.main.shake(320, 0.012);
      scene.effects.burst(event.pos.x, event.pos.y, 40, 0x6b4a2a, event.radius * 2.2, 0.5);
      scene.buzz(140);
      break;
    case "town":
      scene.prefetchTown();
      scene.progress = recordEscape(scene.progress);
      saveProgress(scene.progress);
      break;
    case "bossdown":
      if (event.last) scene.prefetchTown();
      scene.bossFx.down(event.pos);
      scene.effects.burst(event.pos.x, event.pos.y, 90, 0xb0262d, 560, 0.9);
      scene.effects.addSplat(event.pos.x, event.pos.y, 70, 0x8f1d22, 0.4, 16);
      scene.cameras.main.flash(300, 255, 235, 200);
      scene.cameras.main.shake(500, 0.012);
      scene.banner = { text: event.goesOn ? `${event.title} IS DOWN` : event.last ? `${event.title} IS DOWN\nTHE BUS IS WAITING` : `${event.title} IS DOWN\nTAKE THE FUSE`, left: 4, size: 28 };
      scene.buzz(260);
      break;
    case "perk":
      scene.effects.burst(event.pos.x, event.pos.y, event.player === scene.localPlayer ? 28 : 14, PERKS[event.perk].color, event.player === scene.localPlayer ? 300 : 160, event.player === scene.localPlayer ? 0.6 : 0.4);
      if (event.player !== scene.localPlayer) break;
      scene.hint = { text: event.name.toUpperCase(), left: 2.2 };
      scene.buzz(50);
      break;
    case "denied":
      if (event.player !== scene.localPlayer) break;
      scene.hint = { text: DENIALS[event.reason ?? "points"], left: 1.4 };
      break;
    case "maxammo":
      scene.hint = { text: "MAX AMMO", left: 1.8 };
      break;
    case "carpenter":
      scene.hint = { text: "CARPENTER", left: 1.8 };
      break;
    case "nuke":
      scene.effects.burst(event.pos.x, event.pos.y, 60, 0xffb347, 520, 0.7);
      scene.cameras.main.shake(260, 0.01);
      scene.cameras.main.flash(180, 255, 220, 160);
      scene.buzz(90);
      break;
    case "dead":
      scene.cameras.main.shake(300, 0.012);
      scene.buzz(220);
      break;
    case "reload":
      if (event.player === scene.localPlayer) scene.gunFx.reload();
      break;
    case "down":
      if (scene.sim.players.length > 1) scene.hint = { text: event.player === scene.localPlayer ? "YOU'RE DOWN" : `${scene.nameOf(event.player)} IS DOWN`, left: 2 };
      if (event.player === scene.localPlayer) scene.buzz(120);
      break;
    case "revive":
      scene.hint = { text: event.target === scene.localPlayer ? "YOU'RE BACK UP" : `${scene.nameOf(event.target)} IS BACK UP`, left: 2 };
      scene.effects.burst(event.pos.x, event.pos.y, 20, 0x7dff3c, 180, 0.5);
      break;
    case "bleedout":
      scene.hint = { text: event.player === scene.localPlayer ? "YOU BLED OUT" : `${scene.nameOf(event.player)} BLED OUT`, left: 2.2 };
      break;
    case "respawn":
      scene.hint = { text: event.player === scene.localPlayer ? "YOU'RE BACK" : `${scene.nameOf(event.player)} IS BACK`, left: 2 };
      scene.effects.burst(event.pos.x, event.pos.y, 20, 0xffffff, 160, 0.5);
      break;
  }
}
