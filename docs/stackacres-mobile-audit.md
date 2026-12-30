# StackAcres mobile and input audit

For every control as it now stands, see [the controls reference](stackacres-controls.md).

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
| Controller | `lib/stackacres-td/gamepad-controls.ts` reads it, `gamepad-controls.tsx` plays the farm and `use-gamepad-menus.ts` steers menus. One poll for both (`gamepad-poll.ts`), running only while a controller is connected |
| Keyboard | `desktop-controls.tsx` and `lib/stackacres-td/keyboard-controls.ts`: WASD or arrows, E or Space to use, number keys for tools, Q, M and J for the kit, map and farm menu, + and - to zoom, F for full screen, rebindable |
| Full screen | `use-fullscreen.ts`, offered where there is a mouse or trackpad and the browser allows it |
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
| 8 | P2 | A PC player had no way to fill the screen from inside the game | Browser viewport only | A key by the farm menu, a row in Settings, and F |
| 9 | P3 | The bag showed two rows on a short phone | 415 px of content in 141 | 281 px in 141, about three rows, targets still 44 px or more |
| 10 | P3 | The hunting guide told touch players to "press C" | Shown on touch | Hidden on touch |
| 11 | P2 | On PC, Space after clicking the kit key pressed that key again instead of farming (there before this work, and found while reviewing full screen) | Kit closed, or full screen left | The mouse click hands focus back. Keyboard users keep theirs |
| 12 | P2 | A mouse or keyboard had no way to zoom the map; only two fingers could | No zoom on PC | The wheel, a trackpad pinch, or + and - (rebindable) zoom a whole step at a time |
| 13 | P2 | iPhone and iPad ignore the site's no-zoom setting, so a pinch over a menu would zoom the whole page with no way to pan back | By research, not reproduced: [WebKit's iOS 10 notes](https://webkit.org/?p=7367) | Blocked on the farm and its title only, by `touch-action` and Safari's gesture event. The map's own pinch is unchanged |
| 14 | P2 | The thumb stick steered at any angle, so a thumb a few degrees off slid the farmer a square sideways for every seven walked along a row | Found by reading `stickVector`; 8° off is 14% drift | Within 15° of a row or column he walks dead straight, within 6° of a diagonal he holds it, and angles between still turn smoothly (`assistHeading`). A feel change for Kayo to judge |
| 15 | P2 | A phone with rotation lock on was told to go and change a system setting | Text only | Where the browser can do it (Chrome on Android), a "Turn it for me" button goes full screen and turns the farm. iPhone has no such ability and keeps the text. Full screen entered this way can be left from Settings |
| 16 | P2 | The stick was fixed on the left and the action key on the right, which suits one hand only | No choice | Settings has "Thumb stick: Left side / Right side" on any device with a touch screen. The keys, the drawer and the bag cross over with it, and the choice is kept on the browser. Fishing and hunting panels keep their own layout |
| 17 | P2 | Tab walked out of an open menu into the keys behind it, and Escape left the keyboard focused on nothing | Measured on the farm menu and the map | Tab stays in the open sheet and focus returns to the key that opened it, for every sheet (`use-dialog-focus.ts`). The clock, settings rows and close cross take the 3 px focus ring |
| 18 | P1 on a phone, unproven | "Name your farm" sits at the bottom of a sideways phone, under where the keyboard comes up. Nothing made room for it | Field at 266 to 310 px of 320 | The open sheet lifts just enough to show the field, and goes back after (`use-keyboard-room.ts`). Shown with a simulated keyboard only: real keyboards need a phone |
| 19 | P2 | A controller did nothing, on a PC, a tablet or a phone clipped into one | No support | The whole farm plays by controller, menus included. [What each button does](stackacres-controls.md#controller). What was played that way is under "Played by controller" below |
| 20 | P2 | On a PC the kit, the map and the farm menu could only be clicked | No keys | Q, M and J open them, M and J shut what they opened, and all three can be rebound. Their tooltips name the key. A save that already uses one of those keys keeps it |
| 21 | P3 | Button hints named Xbox buttons whatever the controller | A, B, X, Y only | PlayStation and Nintendo pads are named from the controller's own id, on the keys and in Settings. By position, so a Nintendo pad's lower button is B |
| 22 | P3 | Nothing told a touch player what a drag, a pinch or a second thumb does | No reference | Settings lists the touch gestures first on a device with a touch screen, then the keys, then the controller |
| 23 | P2 | One size of key for every hand and every pair of eyes | 40 to 44 px keys, 84 to 100 px stick | Settings has "Button size: Normal / Large" on a touch screen. Large is 48 to 52 px keys and a 100 to 120 px stick, with the drawer and the room round them grown to match. Checked whole and apart at 568 × 320 |
| 24 | P2 | The stick's middle never moves, so a thumb that lands a little off it walks him at once | Always a push | Settings has "Stick centre: Stays put / Follows your thumb". Following, the stick slides under the thumb, reads nothing until it moves, and glides home |
| 25 | P3 | The buzz of a tool landing could not be turned off | Always on | "Vibration: On / Off" in Settings, for a phone's buzz and a controller's rumble |
| 26 | P2, unproven | Waiting for a bite or watching the kitchen takes no touches, so a phone set to lock after half a minute would go dark mid-wait | By reasoning, not reproduced | The screen is held awake while the farm is showing and was pressed in the last three minutes (`use-wake-lock.ts`). A phone put down still sleeps. Needs a real phone |
| 27 | P3 | After zooming or looking round, nothing put the view back until the area changed | No reset | A "Back to the farmer" key appears between the thumbs once the view is off him, and goes when it is back. Also 0 on the keyboard, and pressing a controller's right stick in |
| 28 | P3 | The lower face button always confirmed, which is backwards to anyone raised on Nintendo's pads | Fixed | "Confirm button" under Controller in Settings changes the two over, names included |
| 29 | P3 | Installed on Android, the farm kept the phone's status bar on an already short screen | By reading the manifest | Both farm manifests ask for the whole screen and fall back to an app window. iPhone is unchanged. Needs a real phone |

Pictures (before on the left, after on the right, 568 × 320): [keys](screenshots/stackacres-mobile-polish/hud.png),
[restaurant](screenshots/stackacres-mobile-polish/restaurant.png), [gym](screenshots/stackacres-mobile-polish/gym.png),
[swipe](screenshots/stackacres-mobile-polish/swipe.png).

One trade-off from fix 2: on the smallest phones a big room no longer fits whole on screen. The camera follows the
farmer, and a pinch still shows the whole floor.

## Full screen on PC

It takes the whole page, so menus and sheets still draw. It stays on when you go back to the farm's title and ends
when you leave the farm. In Chrome and Edge, a tap of Escape still closes menus and holding it leaves full screen.
Firefox and Safari leave full screen on the first Escape. Phones are not offered it: the home screen icon does that
job, and iPhone Safari has no full screen. F stands aside at the stove, where it turns the pan.

## Input stress and mixed input

Local, emulated, at 844 × 390: 60 rapid taps on the map, 8 three-finger bursts, 10 cancelled pushes, 10 quick map
openings and 6 rotations under a held stick left no stuck movement, stray dialog or page error. A 1366 × 768
touchscreen with a mouse switched layout with whichever was used last, and the keyboard worked after a touch.
Hoeing, sowing and watering by touch each reached the server. Harvest is covered by `stackacres-harvest`.

## Played by controller

No controller was plugged in. The page was handed a pretend one in the browser's standard layout, and these were
played through with nothing else touched:

- The title, the save picker and the farmer creator, into the farm.
- Walking, zooming, looking round, changing tool, the kit, the bag, the map and the farm menu.
- Fishing from the dock: rod from the bumpers, aim, charge, cast, strike and a perch landed.
- A practice shot on the Far Field: Hunt and its guide from the direction pad, aim with the stick, fire with A.
- The bakery: a paid shift, the manager, the prep board, building the recipe, a flavour, and holding A to pour.

Not played: the stove, a whole shift through to wages, a real hunt with a tag, placing a building, and any of it
on a real controller. The browser's layout puts every maker's buttons in the same places, so an Xbox, PlayStation
or Nintendo pad should behave alike, but that is the layout's promise and not something seen here.

## Independent reviews

Four other agents read the branch cold at different points, each asked for concrete faults and not opinions. They
found, and this branch fixed:

1. Space after clicking the full screen key pressed it again instead of farming.
2. A trackpad swipe ran the zoom to its limit, a slow wheel notch did nothing, Safari's trackpad pinch was
   swallowed, and the account sheet sat outside the page zoom guard.
3. A controller's A, still down from closing a sheet, swung the tool. Unplugging a controller left him walking. A
   wheel or flight stick was read as a controller.
4. A in Settings rebound a key to Space. A player's saved key could be taken by a newer action. A thumb stick
   caught mid-glide was drawn off the thumb.

Each fix has a test where a browser can show it.

## Written for browsers that were not run

Only Chromium ran here, so these parts are written not to depend on its behaviour:

- **Second finger.** Browsers differ on whether a finger that is not the first one down makes a click. The key is
  pressed once either way: by the helper if no click comes, and a late click from the browser is then dropped.
- **Full screen.** Falls back to Safari's older names (before 16.4, and some iPads), and copes with a browser that
  returns no promise. It reappears if a mouse is plugged into a tablet.
- **Lost lifts.** A touch whose lift never arrived is cleared when the phone's own touch list shows one finger down.
  It does not rely on how a browser numbers fingers.
- **Wheel.** A click of a real wheel is a step. A trackpad swipe, slow or fast and with its second of coasting,
  is one step, and a sideways swipe is ignored. A pinch adds up. Safari on a Mac sends a trackpad pinch as its own events, which the map also reads.
- **Page zoom.** Blocked on the farm, its title and the account sheet. The shop window and legal pages keep it.

Two further agents read the branch for Safari and Firefox behaviour. It found the trackpad, slow-notch, Safari pinch and
account sheet problems above before they shipped. Still unproven without hardware: on an iPad with a trackpad, full
screen is offered and iPadOS draws its own exit control over the top left of the screen. A notched wheel that
sends under 50 pixels a click (very high display scaling) steps once per quick run of clicks, not once per click.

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
- The bag still scrolls on a short phone.
- The hunting guide closes from its Hunt key or "Keep exploring"; it has no close cross.
- `tests/e2e/farm.ts` finds the title's Play button by name, which also matches the site's bottom bar on the
  smallest phones. The new spec avoids it.
- In headless Chromium, walking slows as the pixel count rises (large desktop windows, tablets, 3× phones).
  Software rendering is the likely cause; it needs timing on real hardware.
