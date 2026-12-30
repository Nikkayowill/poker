# StackAcres controls

Every way to play, and where each is handled. For what was wrong before and how it was measured, see the
[mobile and input audit](stackacres-mobile-audit.md). Keep this true when a control changes.

The farm switches layout to whatever was used last: a touch shows the thumb controls, a mouse puts them away, and
a controller adds its button names to the keys. Nothing has to be chosen.

## Touch

| Do this | And this happens |
| --- | --- |
| Push the thumb stick | Walk. A nearly straight push walks dead straight |
| Press the action key | Do what it shows: Dig, Plant, Water, Chop. Hold it to keep working |
| Tap the ground or a thing | Walk there, or use it |
| Drag the map | Look round. Walking brings the view back |
| Pinch | Zoom, a whole step at a time |
| Tap the key that appears between the thumbs | Put the view back on him, at the zoom the place opened with |
| A second thumb on a key | Works while the first holds the stick |
| Tap the kit key | Tools, seeds and the bag |

The farm plays sideways. Upright it shows a turn-your-phone screen, with a "Turn it for me" button where the
browser can turn a full screen page itself (Chrome on Android).

## Keyboard and mouse

Every key can be changed in Settings. A save that already used one of the newer keys keeps its own.

| Key | Does |
| --- | --- |
| W A S D, or the arrows | Walk |
| E, or Space | Use |
| 1 to 9 | Tools: hand, hoe, can, seeds, fence, sprinkler, paths, rod, net |
| Q | Kit |
| M | Map, and again to shut it |
| J | Farm menu, and again to shut it |
| + and - | Zoom |
| 0 | Put the view back: on him, at the zoom the place opened with |
| F | Full screen |
| Escape | Cancel, or close what is open |
| Tab and the arrows, in a menu | Move through its buttons. Tab stays inside the menu |
| Left click | Use, or walk there |
| Right click | Cancel |
| Drag | Look round |
| Wheel, or a trackpad pinch | Zoom |

On a hunt, C whistles and Shift holds a breath. At the stove, F turns the pan.

## Controller

Any controller in the browser's standard layout. Buttons are named below as an Xbox pad names them; the screen and
Settings use PlayStation's shapes or Nintendo's letters when that is the controller in the hand.

| Button | Does |
| --- | --- |
| Left stick, or the direction pad | Walk. In a menu, move to the nearest button that way |
| Direction pad, with the kit, the bag or a placing bar open | Choose from it. The stick still walks |
| A | Use. In a menu, press the lit button |
| B | Cancel, or close |
| X | Kit. At the stove, turn the pan |
| Y | Map. On a hunt, whistle |
| Right stick | Look round. Press it in to put the view back |
| Bumpers | Change tool. By the water, the rod and the net too |
| Triggers | Zoom. On a hunt, hold the left one to hold a breath |
| Start | Farm menu |

In a menu A is the Space key to whatever is lit: down on the press, up and a click on the release. So a button
that is held (pouring, heating) and one that is tapped both work, and a fish is fought the same way. In the
kitchen's timed games the cursor stays on the key being worked, and left and right are the two keys where a dish
is chopped or kneaded.

## Settings

| Setting | Shown | Does |
| --- | --- | --- |
| Full screen | With a mouse or trackpad | Fills the screen. Also the key by the farm menu, and F |
| Thumb stick: Left side / Right side | On a touch screen | Which thumb walks him. The keys cross to the other side |
| Stick centre: Stays put / Follows your thumb | On a touch screen | Whether the stick comes to where the thumb lands |
| Button size: Normal / Large | On a touch screen | Grows the keys, the stick and the drawer together |
| Vibration: On / Off | Everywhere | A phone's buzz and a controller's rumble |
| Confirm button | Under Controller | Which face button presses things: the lower one, or the right-hand one as Nintendo has it. The other cancels |
| Keyboard controls | With a keyboard | Change any key. Reset puts them back |

Each choice is kept on the browser it was made in.

## Where the code is

| Part | File |
| --- | --- |
| Touch or mouse layout | `components/arcade/stackacres-td/use-input-mode.ts` |
| Thumb stick, action key | `joystick.tsx`, `use-key.tsx` |
| Taps, drags, pinch, wheel | `scene.ts`, with the arithmetic in `lib/stackacres-td/camera.ts` and `movement.ts` |
| Keys | `desktop-controls.tsx`, `lib/stackacres-td/keyboard-controls.ts` |
| Controller | `lib/stackacres-td/gamepad-controls.ts`, `gamepad-poll.ts`, `gamepad-controls.tsx`, `use-gamepad-menus.ts` |
| Focus in menus | `focus-moves.ts`, `components/arcade/stackacres/use-dialog-focus.ts` |
| Settings kept on the browser | `page-pref.ts`, `control-prefs.ts`, drawn by `controls-settings.tsx` |
| Full screen, turning the phone | `components/arcade/stackacres/use-fullscreen.ts` |
| Phone keyboard | `components/arcade/stackacres/use-keyboard-room.ts` |
| What stops the controls | `input-blocked.ts` |
