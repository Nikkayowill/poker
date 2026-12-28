# StackDead

The top-down zombie survival game at `/stackdead`. It runs in the browser with Phaser. Solo play needs no server;
a party shares one run over Supabase Realtime.

## Where things are

| Folder | What is in it |
| --- | --- |
| `lib/stackdead/` | Rules, maps, tuning and maths. No Phaser and no React, so it is all unit tested. |
| `lib/stackdead/sim/` | The fight itself, one file per topic. Import from `lib/stackdead/sim`. |
| `lib/stackdead/net/` | Party play. |
| `components/stackdead/` | React screens (menu, loading, party lobby) and the Phaser scene. |
| `components/stackdead/scene/` | What the scene draws, reads and plays, one file each. |
| `public/stackdead/` | Art and sound. `audio/CREDITS.md` says which script builds each sound. |

## How a frame works

1. `scene/controls.ts` turns keys, mouse and touch into a `PlayerInput`.
2. `step(state, inputs)` in `sim/index.ts` advances the run by 1/60 s. It changes `state` in place and lists what
   happened in `state.events`.
3. `scene/reactions.ts` shows each event and `scene/sound-feed.ts` plays it.
4. `stackdead-scene.ts` then redraws from `state`.

The sim never draws and the scene never decides an outcome.

## Changing things

- **Numbers** (guns, zombies, perks, prices): `content.ts`. Round make-up: `waves.ts`.
- **Sim tests** sit beside the code in `sim/`, one file per topic, with shared arenas in `sim/test-kit.ts`.
- **Maps:** each is an `Arena`: the farm is `ARENA` in `farm.ts` (its ground polygons are `arena-map.ts`), the town is
  `TOWN_ARENA` in `town.ts` (generated blocks and props are `town-map.ts`).
- **A new event:** add it to `SimEvent` in `types.ts`, emit it in `sim/`, show it in `scene/reactions.ts`, and give
  it a sound in `audio.ts`.
- **Maps and drawn art** name generator scripts under `art/stackdead/` that were never committed, so for now those
  files can only be edited by hand or the scripts recovered.
- **Determinism:** a seed plus the same inputs must always give the same run. Do not reorder random rolls, the
  calls inside `step`, or the order ids are handed out.

## Party play

The host's tab runs the sim and sends snapshots. A guest only sends its input, and draws what comes back, moving its
own player early so it does not feel the delay (`scene/party-link.ts`). Every message is signed by the
device that sent it (`net/signed-transport.ts`), so party play needs an https page or localhost. `net/protocol.ts`
explains the channels and what signing does not protect against.

## Checking a change

```sh
npx vitest run lib/stackdead
npx tsc --noEmit -p .
npx playwright test stackdead.spec.ts --trace off
```

Outside production builds the scene puts `window.__stackdead` on the page. The browser tests drive the game through
it, so renaming what they use there breaks them.
