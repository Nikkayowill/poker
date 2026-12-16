/**
 * Every person's frame (art/stackacres-td/limezu/characters.py): an 80 x 80 cell with the LimeZu body's 16 x 32
 * standing in the middle, feet 56 px down, so an axe swing or a fishing line has room around them.
 */
export const CHARACTER_CELL = 80;
/** How far down the cell the feet stand. */
export const CHARACTER_FEET_Y = 56;
/** The sprite origin that puts a person's feet on their map point. */
export const CHARACTER_ORIGIN_Y = CHARACTER_FEET_Y / CHARACTER_CELL;
