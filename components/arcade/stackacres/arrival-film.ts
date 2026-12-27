/** Camera and blocking in a 640 × 360 world. The soundtrack is the master clock. */
export interface ArrivalCast {
  valley: HTMLImageElement;
  coach: HTMLImageElement;
  farmer: HTMLImageElement;
  ray: HTMLImageElement;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function drawArrival(c: CanvasRenderingContext2D, cast: ArrivalCast, t: number) {
  const beat = (from: number, to: number) => clamp((t - from) / (to - from));
  const ease = (from: number, to: number) => {
    const u = beat(from, to);
    return u * u * (3 - 2 * u);
  };
  const w = c.canvas.width;
  const h = c.canvas.height;
  c.save();
  c.scale(w / 640, h / 360);
  c.fillStyle = "#100e1a";
  c.fillRect(0, 0, 640, 360);
  c.save();
  // Cut to the steps, hold on the new arrival, then reverse to Ray and pull wide.
  const camera = (x: number, y: number, z: number) => {
    c.translate(320, 180);
    c.scale(z, z);
    c.translate(-Math.max(320 / z, Math.min(x, 640 - 320 / z)), -Math.min(y, 360 - 180 / z));
  };
  if (t < 3.3) camera(314, 191, 1.03 + t * 0.035);
  else if (t < 6.9) camera(233, 244 + 39 * ease(4, 6.7), 3.5 - 0.4 * beat(3.3, 6.9));
  else if (t < 9.7) camera(274 + 40 * ease(7, 9.7), 260, 2.15 - 0.35 * beat(7, 9.7));
  else if (t < 12.2) camera(415, 285, 3.8 + 0.4 * beat(9.7, 12.2));
  else {
    const pull = ease(14.4, 18.6);
    camera(351 - 31 * pull, 277 - 97 * pull, mix(2.25, 1, pull));
  }
  c.imageSmoothingEnabled = true;
  c.drawImage(cast.valley, 0, 0, 640, 360);
  const shadow = (x: number, y: number, rx: number, ry: number) => {
    c.fillStyle = "#341a3380";
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  };
  const departure = beat(7.1, 10);
  const coach = -154 - 364 * (1 - beat(0, 3.1)) ** 2 + 850 * departure ** 2;
  const door = coach + 388;
  const axle = 296 + Math.sin(beat(2.8, 3.4) * Math.PI) * 2;
  if (coach < 640) {
    shadow(coach + 253, 295, 242, 9);
    c.drawImage(cast.coach, coach, axle - 160, 480, 160);
  }
  c.imageSmoothingEnabled = false;
  // Physical cells in the two 18-column sheets. Their tagged frame indices differ.
  const actor = (image: HTMLImageElement, cell: number, x: number, y: number, size: number) => {
    c.drawImage(image, cell % 18 * 80 + 24, Math.floor(cell / 18) * 80 + 24, 32, 32,
      x - 16 * size, y - 32 * size, size * 32, size * 32);
  };
  const walk = Math.floor(t * 8) % 6;
  const idle = Math.floor(t * 3) % 4;
  const x = 234 + 106 * beat(10.9, 14.1);
  const ray = 446 - 56 * beat(11.1, 13.3);
  const y = 262 + 11 * ease(4.1, 4.45) + 10 * ease(4.6, 4.92) + 17 * ease(5, 5.38) + 15 * ease(5.4, 6.35);
  // Folding door leaves retract to expose the farmer on the top step.
  const closed = 1 - ease(3.28, 3.95) + ease(6.35, 6.88);
  const drawDoors = () => {
    for (const side of [-1, 1]) {
      c.save();
      c.translate(door + side * 21, axle - 109);
      c.scale(-side * closed, 1);
      c.fillStyle = "#241e30";
      c.fillRect(0, 0, 21, 96);
      c.fillStyle = "#e9bb82";
      c.fillRect(1, 1, 19, 52);
      c.fillStyle = "#074755";
      c.fillRect(1, 53, 19, 42);
      c.fillStyle = "#193451";
      c.fillRect(3, 4, 15, 37);
      c.fillRect(3, 57, 15, 34);
      c.fillStyle = "#e36b23";
      c.fillRect(1, 45, 19, 4);
      c.restore();
    }
  };
  if (closed > 0 && t >= 5) drawDoors();
  if (t >= 3.35) {
    if (t > 5.1) shadow(x + 5, y, 21, 4);
    c.globalAlpha = ease(3.35, 3.85);
    const pose = t < 4.1 ? idle : t < 6.35 ? 152 + walk : t < 8.35 ? idle :
      t >= 15.7 ? 4 + idle : t >= 10.9 && t < 14.1 ? 170 + walk : 12 + idle;
    actor(cast.farmer, pose, x, y, 2.05 + 0.42 * ease(4.8, 6.35));
    c.globalAlpha = 1;
  }
  if (closed > 0 && t < 5) drawDoors();
  shadow(ray + 6, 314, 21, 4);
  const rayPose = t >= 15.15 ? 4 + idle : t >= 9.7 && t < 11.1 ? idle : t >= 11.1 && t < 13.3 ? 28 + walk : 8 + idle;
  actor(cast.ray, rayPose, ray, 314, 2.48);
  // Autumn leaves at different depths and sunlit road dust.
  for (let i = 0; i < 62; i++) {
    const px = (i * 117 + t * (6 + i % 14)) % 650;
    const py = (i * 53 + t * (i < 9 ? 14 : 2) + 6 * Math.sin(i + t)) % 340;
    c.fillStyle = i < 9 ? "#da681d" : "#ffed9bab";
    c.fillRect(px, py, i < 9 ? 4 : 1, i < 9 ? 1.7 + Math.sin(t * 4 + i) : 1);
  }
  c.restore();
  const shade = c.createRadialGradient(320, 175, 140, 320, 175, 380);
  shade.addColorStop(0, "#35132b00");
  shade.addColorStop(1, "#1b102a73");
  c.fillStyle = shade;
  c.fillRect(0, 0, 640, 360);
  c.fillStyle = "#100e17";
  c.fillRect(0, 0, 640, 21);
  c.fillRect(0, 339, 640, 21);
  if (t >= 9.8 && t < 13.5) {
    c.globalAlpha = ease(9.8, 10.15) * (1 - ease(13, 13.5));
    c.textAlign = "center";
    c.shadowColor = "#190d18";
    c.shadowBlur = 6;
    c.shadowOffsetY = 2;
    c.font = "bold 11px sans-serif";
    c.fillStyle = "#ffdb8d";
    c.fillText("G R A N D D A D D Y   R A Y", 320, 297);
    c.font = "bold 19px Georgia, serif";
    c.fillStyle = "#fff7df";
    c.fillText("“Welcome home, kiddo.”", 320, 321);
    c.shadowBlur = c.shadowOffsetY = 0;
  }
  c.globalAlpha = 1 - ease(0, 0.75) + ease(17.75, 18.95);
  c.fillStyle = "#000";
  c.fillRect(0, 0, 640, 360);
  c.restore();
}
