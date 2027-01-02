/** The valley local. Draw the coachwork once at sprite resolution, then move the
 * hubs and folding doors independently of the passenger. */
type Context = CanvasRenderingContext2D;
const ink = "#362536";
const rubber = "#241f30";
const cream = "#ffe5ab";
const light = "#fff2cd";
const gold = "#ffb54d";
const orange = "#d45932";
const teal = "#247777";
const shade = "#1c4958";
const steel = "#a49a99";
const DOOR = 98;
const HALF = 12;
const WHEELS = [29, 124];

export function doorGap(closed: number) {
  return 2 * (HALF - Math.round(HALF * closed));
}

function paint(c: Context) {
  return (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
}

function coachwork() {
  const canvas = document.createElement("canvas");
  canvas.width = 154;
  canvas.height = 70;
  const c = canvas.getContext("2d")!;
  const box = paint(c);
  // Leather cases and a rolled blanket on the roof rack.
  for (const [x, y, w, color] of [[19, 4, 19, "#b15635"], [39, 2, 23, "#994735"], [63, 5, 15, teal]] as const) {
    box(ink, x + 6, y - 2, 6, 3);
    box(ink, x, y + 1, w, 10);
    box(ink, x + 1, y, w - 2, 10);
    box(color, x + 1, y + 1, w - 2, 8);
    box("#ee9b5a", x + 2, y + 1, w - 4, 1);
    for (const strap of [x + 3, x + w - 5]) {
      box(ink, strap, y, 2, 10);
      box(gold, strap, y + 3, 2, 1);
    }
  }
  box(ink, 14, 8, 70, 3);
  box(steel, 15, 9, 68, 1);
  for (const x of [14, 32, 65, 82]) box(ink, x, 8, 2, 6);

  // Rounded enamel body and the stepped nose below the windscreen.
  box(ink, 9, 11, 126, 54);
  box(ink, 5, 13, 134, 51);
  box(ink, 3, 16, 138, 46);
  box(ink, 2, 21, 141, 40);
  box(cream, 9, 12, 125, 44);
  box(cream, 6, 14, 132, 44);
  box(cream, 4, 17, 136, 42);
  box(light, 10, 12, 123, 2);
  box("#db9a67", 5, 16, 134, 1);
  for (let i = 0; i < 6; i++) {
    box(ink, 139 + i, 19 + i * 4, 4, 7);
    box(cream, 138 + i, 19 + i * 4, 3, 7);
  }
  box(ink, 139, 41, 11, 22);
  box(ink, 141, 44, 10, 15);
  box(cream, 139, 42, 9, 13);
  box(teal, 4, 46, 145, 14);
  box(shade, 4, 58, 144, 4);
  box("#50ada0", 4, 46, 144, 2);
  box(orange, 4, 41, 139, 3);
  box(gold, 4, 41, 137, 1);
  box(light, 4, 44, 142, 1);
  box(ink, 5, 62, 142, 3);

  // Reflected sky, trees, seat backs and the driver's profile.
  for (const x of [6, 26, 46, 66, 112]) {
    const w = x === 112 ? 26 : 18;
    box(ink, x, 20, w, 18);
    box(ink, x + 1, 19, w - 2, 20);
    box("#324265", x + 1, 21, w - 2, 15);
    box("#6e7290", x + 1, 24, w - 2, 7);
    box("#eba36c", x + 1, 29, w - 2, 3);
    for (let i = 1; i < w - 1; i++) {
      const y = 30 + Math.round(2 * Math.sin((x + i) * 0.43));
      box("#424368", x + i, y, 1, 35 - y);
    }
    box("#22283f", x + 1, 34, w - 2, 3);
    box("#22283f", x + 2, 31, 5, 4);
    box(steel, x + 1, 37, w - 2, 1);
    for (let i = 0; i < 7; i++) box("#fff7dc40", x + 11 - i, 20 + i * 2, 3, 2);
  }
  // Low morning sun in the rear pane.
  box("#ffc566", 11, 28, 6, 2);
  box(light, 13, 27, 2, 4);
  box(rubber, 122, 25, 6, 7);
  box(rubber, 121, 25, 10, 2);
  box(rubber, 123, 24, 4, 1);
  box(rubber, 119, 32, 10, 5);
  box(rubber, 128, 34, 6, 2);
  box(ink, 138, 23, 8, 1);
  box(ink, 145, 22, 4, 8);
  box(steel, 146, 23, 2, 6);

  // Luggage hatches, grille, running lights and chrome bumpers.
  for (const x of [43, 63]) {
    box(shade, x, 49, 19, 11);
    box(teal, x + 1, 50, 17, 9);
    box(cream, x + 8, 51, 4, 1);
  }
  for (let i = 0; i < 4; i++) box(shade, 6, 49 + 2 * i, 10, 1);
  for (const x of [0, 137]) {
    box(ink, x, 58, 16, 6);
    box(steel, x + 1, 59, 14, 3);
    box(light, x + 1, 59, 14, 1);
  }
  for (const x of [9, 49, 81, 114, 134]) box(orange, x, 14, 3, 2);
  box(ink, 143, 46, 8, 9);
  box(gold, 144, 47, 6, 7);
  box(light, 145, 48, 5, 4);
  box("#fa5930", 2, 49, 3, 6);

  // Recessed entry. The three treads are 22, 14 and 6 film pixels above the tyres.
  box(ink, DOOR - HALF - 1, 18, 26, 48);
  box(rubber, DOOR - HALF, 19, 24, 46);
  box("#41334a", DOOR - 10, 22, 20, 37);
  for (const y of [59, 63]) {
    box(ink, DOOR - HALF, y, 24, 3);
    box(steel, DOOR - 11, y, 22, 1);
    box(cream, DOOR - 10, y, 20, 1);
  }
  // Tyres and chrome rims. Only the hub bolts turn.
  for (const x of WHEELS) {
    for (const [radius, color] of [[12, ink], [10, rubber], [7, "#62505b"], [6, steel], [4, "#77616a"], [2, cream]] as const) {
      for (let dy = -radius; dy < radius; dy++) {
        const dx = Math.round(Math.sqrt(radius ** 2 - (dy + 0.5) ** 2));
        box(color, x - dx, 60 + dy, dx * 2, 1);
      }
    }
    box(light, x - 3, 54, 6, 1);
    box(gold, x - 2, 61, 4, 1);
    box("#766471", x - 4, 49, 8, 1);
  }
  // A warm rim on the sunny side and a cooler shadow under the sill.
  box("#ffe39769", 4, 18, 1, 39);
  box("#42193845", 4, 57, 12, 1);
  box("#ffe39759", 5, 14, 2, 3);
  return canvas;
}

let body: HTMLCanvasElement | undefined;
export function drawCoach(c: Context, door: number, ground: number, closed: number) {
  c.save();
  c.translate(door - DOOR * 2, ground - 140);
  c.scale(2, 2);
  c.imageSmoothingEnabled = false;
  c.drawImage(body ??= coachwork(), 0, 0);
  const box = paint(c);
  for (const x of WHEELS) {
    for (let i = 0; i < 5; i++) {
      const angle = door / 20 + i * 2 * Math.PI / 5;
      box(ink, x + Math.round(Math.cos(angle) * 5), 60 + Math.round(Math.sin(angle) * 5), 1, 1);
    }
  }
  // Retract from the centre. The passenger is clipped to the same aperture.
  const width = HALF - doorGap(closed) / 2;
  if (width < HALF) {
    box(ink, DOOR - HALF, 66, 24, 3);
    box(cream, DOOR - 11, 67, 22, 1);
  }
  if (width) for (const side of [-1, 1]) {
    c.save();
    c.translate(DOOR + side * HALF, 19);
    c.scale(-side, 1);
    box(ink, 0, 0, width, 47);
    if (width > 2) {
      box(cream, 1, 0, width - 2, 27);
      box("#334060", 1, 1, width - 2, 18);
      box("#586182", 1, 7, width - 2, 9);
      box("#dbc09b", 1, 12, width - 2, 1);
      box(orange, 1, 22, width - 2, 3);
      box(teal, 1, 27, width - 2, 17);
      box(shade, 1, 39, width - 2, 5);
      box(gold, width - 2, 25, 1, 5);
    }
    c.restore();
  }
  c.restore();
}
