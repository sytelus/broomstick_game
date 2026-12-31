import { MathUtils } from "three";

// Follow-camera composition changes with the environment's scale. Height and
// lookHeight are relative to the saddle; distance/lookAhead are route distances.
export const CAMERA_PROFILES = [
  { height: 3.05, distance: 9.6, lookHeight: -1.5, lookAhead: 15, fov: 54 },
  { height: 4.7, distance: 10.5, lookHeight: -2, lookAhead: 14, fov: 58 },
  { height: 2.2, distance: 9.2, lookHeight: 1, lookAhead: 14, fov: 59 },
  { height: 4.6, distance: 12, lookHeight: -1, lookAhead: 16, fov: 60 },
  { height: 2.4, distance: 10.5, lookHeight: 1, lookAhead: 18, fov: 58 },
  { height: 5, distance: 11, lookHeight: -2, lookAhead: 18, fov: 58 },
];

// World-space guide poses along each 270m chapter. Manual flight remains free.
// Heights follow the scenery: railway deck20m, sea0m, city rooftops35–55m.
const routes = [
  [
    [0, 0, 2.7],
    [80, 0.6, 3.0],
    [180, -0.7, 4.4],
    [270, 0, 8],
  ],
  [
    [0, -1.8, 23],
    [85, -3.2, 21],
    [170, -11, 10],
    [270, -2, 27],
  ],
  [
    [0, 0, 7],
    [85, -3, 9.5],
    [170, 2.4, 6],
    [270, 0, 10],
  ],
  [
    [0, 0, 24],
    [65, -5, 8],
    [130, 3, 5],
    [210, -2, 30],
    [270, 0, 45],
  ],
  [
    [0, 0, 30],
    [80, -5, 36],
    [170, 6, 26],
    [270, 0, 38],
  ],
  [
    [0, 0, 44],
    [60, -6, 48],
    [125, 1, 21],
    [158, -2, 7.5],
    [195, 0, 7.5],
    [230, 2, 10],
    [270, 0, 18],
  ],
];

export function cinematicPose(chapter, travel) {
  const route = routes[chapter] || routes[0];
  const distance = MathUtils.clamp(travel, 0, 270);
  const end = route.findIndex((point) => point[0] >= distance);
  if (end <= 0) return { x: route[0][1], y: route[0][2] };
  const a = route[end - 1];
  const b = route[end];
  const blend = MathUtils.smootherstep(distance, a[0], b[0]);
  return {
    x: MathUtils.lerp(a[1], b[1], blend),
    y: MathUtils.lerp(a[2], b[2], blend),
  };
}
