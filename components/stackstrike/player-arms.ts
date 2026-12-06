import type * as Phaser from "phaser";
import { PEOPLE_SCALE, type ArmPose, type HeldArms } from "@/lib/stackstrike/people";
import type { Vec } from "@/lib/stackstrike/types";

/** Each piece is drawn pointing down and turns about a point near its top. */
const PIVOT = { upper: { x: 0.5, y: 1 / 10 }, fore: { x: 0.5, y: 1 / 6 }, fist: { x: 0.5, y: 0.5 } };

interface ArmImages {
  upper: Phaser.GameObjects.Image;
  fore: Phaser.GameObjects.Image;
  fist: Phaser.GameObjects.Image;
}

/** The survivor's two arms. The sheet has none, so they are placed every frame from shoulder to hand (people.ts works out the bend). */
export class PlayerArms {
  private readonly arms: ArmImages[];

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.arms = [0, 1].map(() => ({
      upper: scene.add.image(0, 0, "arm-upper").setOrigin(PIVOT.upper.x, PIVOT.upper.y),
      fore: scene.add.image(0, 0, "arm-fore").setOrigin(PIVOT.fore.x, PIVOT.fore.y),
      fist: scene.add.image(0, 0, "arm-fist").setOrigin(PIVOT.fist.x, PIVOT.fist.y),
    }));
    layer.add(this.arms.flatMap((arm) => [arm.upper, arm.fore, arm.fist]));
  }

  setVisible(visible: boolean): void {
    for (const arm of this.arms) for (const image of [arm.upper, arm.fore, arm.fist]) image.setVisible(visible);
  }

  /** Puts both arms on the body at `at`. A hurt survivor flashes like the body does. */
  place(held: HeldArms, at: Vec, depth: number, hurt: boolean): void {
    this.piece(this.arms[0], held.rear, at, depth, held.allBehind ? "back" : "near", hurt);
    this.piece(this.arms[1], held.front, at, depth, held.allBehind ? "back" : held.frontBehind ? "far" : "near", hurt);
  }

  private piece(arm: ArmImages, pose: ArmPose, at: Vec, depth: number, side: "near" | "far" | "back", hurt: boolean): void {
    // Far arm: behind the body. Near arm: sleeve over the body, fist over the gun (at depth + 0.5). From behind: sleeves over the back, fists hidden.
    const sleeve = depth + (side === "far" ? -0.2 : 0.3);
    const fist = depth + (side === "near" ? 0.6 : -0.1);
    const stretch = pose.stretch * pose.scale;
    arm.upper.setPosition(at.x + pose.shoulder.x, at.y + pose.shoulder.y).setRotation(pose.upperAngle).setScale(PEOPLE_SCALE, PEOPLE_SCALE * stretch).setDepth(sleeve);
    arm.fore.setPosition(at.x + pose.elbow.x, at.y + pose.elbow.y).setRotation(pose.foreAngle).setScale(PEOPLE_SCALE, PEOPLE_SCALE * stretch).setDepth(sleeve);
    arm.fist.setPosition(at.x + pose.hand.x, at.y + pose.hand.y).setRotation(pose.foreAngle).setScale(PEOPLE_SCALE).setDepth(fist);
    for (const image of [arm.upper, arm.fore, arm.fist]) {
      if (hurt) image.setTintFill(0xff8080);
      else image.clearTint();
    }
  }
}
