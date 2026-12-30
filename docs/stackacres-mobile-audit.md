# StackAcres mobile and input audit

December 2026. Measured in Chromium with emulated touch. No physical phone, no WebKit and no Firefox were
available, so nothing here says how Safari or a real handset behaves. See the
[device checklist](stackacres-physical-device-checklist.md) and [regression notes](stackacres-mobile-regression.md).

## How input works

| Input | Handled by |
| --- | --- |
| Touch or mouse mode | `use-input-mode.ts` sets `data-sa-input` on `<html>`. A coarse pointer starts in touch, and the last pointer used wins |
| Thumb stick | `joystick.tsx`: DOM pointer events with capture. Lets go on lift, cancel, lost capture, blur, a hidden page, or a screen coming up over it |
| Use key | `use-key.tsx`: hold to work, same release rules, plus a short guard so quick presses don't reach the ground |
| Taps on the world | Listeners in `scene.ts` on the map's host: tap to walk or act, drag to pan, two fingers to zoom |
| Keys around the map | Ordinary buttons. `use-second-finger-tap.ts` covers a second finger |
| Mouse | Hover marks the square in front, left click uses, right click cancels |
| Keyboard | `desktop-controls.tsx` and `lib/stackacres-td/keyboard-controls.ts`: WASD or arrows, Space to use, number keys for tools, rebindable |
| Ghost clicks | `world-tap-guard.ts` drops the mouse events a world tap would send to a panel it just opened |
| Orientation | Portrait shows the turn-sideways screen. The installed web app asks for landscape, and the native build locks it |

## What was wrong, and what changed

P1 is serious friction, P2 a quality problem, P3 a refinement. No P0 (unplayable) defect was found.

| # | Severity | Defect | Before | After |
| --- | --- | --- | --- | --- |
| 1 | P1 | Holding the stick while the menu, map or turn-sideways screen came up left the farmer walking behind it | Moved 12 px behind the menu, 6 behind the map, 103 behind the rotate screen | Stops at once. The Use key lets go the same way |
| 2 | P1 | Restaurant, bakery, grocery, lounge and gym were drawn too small on small phones | 8 CSS px to a tile at 568 × 320 (grocery also 8 at 844 × 390) | At least 16. The farmhouse is unchanged |
| 3 | P2 | The Map key hung off the top of the screen on every size tried | Top edge at −6 px (−4 on 1024 × 768) | 8 px |
| 4 | P2 | A second finger could not press any key around the map while the first held the stick | Nothing happened | Bag, belt, map, clock, menu and hunt keys answer. Nothing that spends Gold was added to the list |
| 5 | P2 | The swipe-to-buy label sat under the thumb at the start of the swipe | Words hidden | Words clear of the thumb |
| 6 | P3 | Small touch targets | Map, clock and menu keys 40 px; animal names in the barn 34 px | 44 px (hit area) |
| 7 | P3 | A touch whose lift was lost (a call, an app switch) could make the next tap read as half a pinch | By reading the code, not reproduced | The next first finger clears it |

Pictures (before on the left, after on the right, 568 × 320): [keys](screenshots/stackacres-mobile-polish/hud.png),
[restaurant](screenshots/stackacres-mobile-polish/restaurant.png), [gym](screenshots/stackacres-mobile-polish/gym.png),
[swipe](screenshots/stackacres-mobile-polish/swipe.png).

One trade-off from fix 2: on the smallest phones a big room no longer fits whole on screen. The camera follows the
farmer, and a pinch still shows the whole floor.

## Device matrix

Chromium only. "Keys" means the keys around the map were inside the screen and did not overlap.

| Screen | Result |
| --- | --- |
| Landscape phones 568 × 320, 667 × 375, 844 × 390, 852 × 393, 915 × 412, 932 × 430 | Keys fine, no sideways scroll, taps land where aimed, farmer creator's Start button in view |
| Portrait phones 320 × 568 to 430 × 932 (seven sizes) | Turn-sideways screen, no sideways scroll |
| Tablets 768 × 1024, 820 × 1180 | Turn-sideways screen |
| Tablets 1024 × 768, 1180 × 820 | Keys fine, turning upright and back keeps play |
| Pixel densities 2.625 (915 × 412) and 3 (844 × 390) | Keys fine, taps land where aimed, also after turning |
| Desktop 1280 × 720 to 2560 × 1440 | Desktop layout with no touch controls, `d` walks and stops on release, clicks land where aimed, no page errors |

Also checked at 568 × 320 with no layout faults: the farm menu's five tabs, the restaurant, seed, market, general
store, sale barn, supply board, elevator, lounge, workshop, signpost and map screens, house arranging, the build
bar, fishing setup and the start of a restaurant shift. These screens were checked before #1050 and #1051 merged.

## Known limitations, not changed

- Page zoom is off for the whole site (`app/layout.tsx`). That is shared with StackChips and is an accessibility
  cost. No accessibility conformance is claimed.
- The bag at 568 × 320 shows about 160 px of 415 px and scrolls.
- The hunting guide card only closes with "Keep exploring" at the bottom, and on touch still says "press C".
- Some hints mention keyboard keys to touch players (Use and arranging).
- `tests/e2e/farm.ts` finds the title's Play button by name, which also matches the site's bottom bar on the
  smallest phones. The new spec avoids it.
- In headless Chromium, walking slows as the pixel count rises (large desktop windows, tablets, 3× phones).
  Software rendering is the likely cause; it needs timing on real hardware.
