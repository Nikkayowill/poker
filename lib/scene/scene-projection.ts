import { CAMERA_ELEVATION_DEG, type Camera, project as projectPerspective } from "./table-anchors";
import { type Vec3 } from "./scene-config";

export interface ProjectedPoint {
  x: number;
  y: number;
  depth: number;
}

export interface SceneProjection {
  project(point: Vec3): ProjectedPoint;
  scaleAt(point: Vec3): number;
  readonly groundSquash: number;
}

const PERSPECTIVE_GROUND_SQUASH = Math.sin((CAMERA_ELEVATION_DEG * Math.PI) / 180);

/** The depth guard matters: before layout a zero-height frame gives a focal length of 0. */
export function perspectiveProjection(camera: Camera): SceneProjection {
  return {
    project: (point) => projectPerspective(camera, point),
    scaleAt: (point) => {
      const { depth } = projectPerspective(camera, point);
      return depth > 1e-6 ? camera.focal / depth : 0;
    },
    groundSquash: PERSPECTIVE_GROUND_SQUASH,
  };
}

export function scaledProjection(inner: SceneProjection, scale: number): SceneProjection {
  const toInner = (point: Vec3): Vec3 => ({
    x: point.x * scale,
    y: point.y * scale,
    z: point.z * scale,
  });
  return {
    project: (point) => inner.project(toInner(point)),
    scaleAt: (point) => inner.scaleAt(toInner(point)) * scale,
    groundSquash: inner.groundSquash,
  };
}
