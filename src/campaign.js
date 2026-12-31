// Video settings in order. Routes and objectives extend the visible shots;
// these are playable reconstructions, not recovered original level files.
export const CHAPTERS = [
  {
    id: "meadow",
    name: "The meadow",
    subtitle: "Every adventure starts close to home.",
    tag: "Wildflowers & warm breezes",
    symbol: "❀",
    alt: 2.7,
    length: 300,
    objective: "Follow the cottage lane and gather the wind charms.",
    route: [[0,0,2.7],[100,.6,3],[210,-.7,4.4],[300,0,8]]
  },
  {
    id: "railway",
    name: "The old railway",
    subtitle: "Race the steam. Follow the valley.",
    tag: "A little race with the train",
    symbol: "⌁",
    alt: 23,
    length: 320,
    objective: "Follow the train, then dive beside the trestle.",
    route: [[0,-1.8,23],[100,-3.2,21],[205,-11,10],[320,-2,27]]
  },
  {
    id: "forest",
    name: "The whispering woods",
    subtitle: "There is magic between the trees.",
    tag: "Giant roots & luminous wings",
    symbol: "♧",
    alt: 7,
    length: 320,
    objective: "Thread the root corridor and follow the glowing wings.",
    route: [[0,0,7],[100,-3,9.5],[205,2.4,6],[320,0,10]]
  },
  {
    id: "highlands",
    name: "The flowering highlands",
    subtitle: "The world opens into sunlight.",
    tag: "Pink flowers across the hills",
    symbol: "✿",
    alt: 5,
    length: 320,
    objective: "Skim the flower banks and climb toward the coast.",
    route: [[0,0,5],[95,-3,7],[195,3,9],[320,0,22]]
  },
  {
    id: "coast",
    name: "Beyond the coast",
    subtitle: "Salt in the air. Nothing but possibility.",
    tag: "Cliffs, liners & open water",
    symbol: "≈",
    alt: 24,
    length: 360,
    objective: "Dive past the cliffs and weave through the shipping lane.",
    route: [[0,0,24],[90,-5,8],[180,3,5],[280,-2,30],[360,0,20]]
  },
  {
    id: "storm",
    name: "Through the storm",
    subtitle: "Hold your course. There is light above.",
    tag: "Rain, rough seas & crosswinds",
    symbol: "ϟ",
    alt: 10,
    length: 340,
    objective: "Counter the crosswind, then climb above the rain.",
    route: [[0,0,10],[90,-3,12],[175,4,22],[260,-2,45],[340,0,68]]
  },
  {
    id: "clouds",
    name: "An ocean of clouds",
    subtitle: "Somewhere between a daydream and the sky.",
    tag: "Sunlight above the weather",
    symbol: "☁",
    alt: 30,
    length: 340,
    objective: "Trace the sunlit cloud corridor toward the distant city.",
    route: [[0,0,30],[100,-5,36],[210,6,26],[340,0,38]]
  },
  {
    id: "city",
    name: "The moonlit harbor",
    subtitle: "A thousand lights along the water.",
    tag: "Skyline, marina & fireworks",
    symbol: "☾",
    alt: 44,
    length: 320,
    objective: "Cross the rooftops and descend toward the waterfront circuit.",
    route: [[0,0,44],[90,-3,50],[190,2,34],[320,0,18]]
  },
  {
    id: "race",
    name: "The midnight circuit",
    subtitle: "One last race before the journey home.",
    tag: "Racing cars & a golden portal",
    symbol: "⚑",
    alt: 5,
    length: 320,
    width: 7,
    objective: "Overtake the cars and climb into the golden portal.",
    route: [[0,0,5],[80,-3,5],[160,3,6],[240,-2,7],[320,0,14]]
  },
  {
    id: "homecoming",
    name: "Home by moonlight",
    subtitle: "A warm window. A familiar path.",
    tag: "Lanterns & a final delivery",
    symbol: "⌂",
    alt: 22,
    length: 280,
    objective: "Follow the lanterns. Descend into the cottage landing circle.",
    route: [[0,0,22],[80,-2,16],[170,1,8],[240,0,4],[280,0,3.5]]
  },
];
export const CHARMS_PER_CHAPTER = 4;
export const TOTAL_CHARMS = CHAPTERS.length * CHARMS_PER_CHAPTER;
export const TOTAL_DISTANCE = CHAPTERS.reduce((sum, chapter) => sum + chapter.length, 0);
export const START_Z = 85;

export function routePose(chapterIndex, travel) {
  const chapter = CHAPTERS[chapterIndex] || CHAPTERS[0];
  const distance = Math.max(0, Math.min(chapter.length, travel));
  const route = chapter.route;
  const end = route.findIndex(point => point[0] >= distance);
  if (end <= 0) return { x: route[0][1], y: route[0][2] };
  const a = route[end - 1], b = route[end];
  const t = (distance - a[0]) / (b[0] - a[0]);
  const smooth = t * t * t * (t * (t * 6 - 15) + 10);
  return { x: a[1] + (b[1] - a[1]) * smooth, y: a[2] + (b[2] - a[2]) * smooth };
}

export function charmRoute(chapterIndex) {
  const chapter = CHAPTERS[chapterIndex];
  return [50, chapter.length * .35, chapter.length * .6, chapter.length * .82].map((travel, index) => {
    const pose = routePose(chapterIndex, travel);
    return { id: chapterIndex * CHARMS_PER_CHAPTER + index, travel, x: pose.x, y: pose.y + 1.2, z: START_Z - travel };
  });
}

export function journeyProgress(chapterIndex, travel) {
  const previous = CHAPTERS.slice(0, chapterIndex).reduce((sum, chapter) => sum + chapter.length, 0);
  return Math.min(1, (previous + Math.min(CHAPTERS[chapterIndex].length, travel)) / TOTAL_DISTANCE);
}

// Swept checks prevent boost from tunneling through thin scene obstacles.
export function intersectsObstacle(from, to, obstacle, radius = .55) {
  const minimum = obstacle.min || { x: obstacle.minX, y: obstacle.minY, z: obstacle.minZ };
  const maximum = obstacle.max || { x: obstacle.maxX, y: obstacle.maxY, z: obstacle.maxZ };
  let enter = 0, exit = 1;
  for (const axis of ["x", "y", "z"]) {
    const low = minimum[axis] - radius, high = maximum[axis] + radius;
    if (!Number.isFinite(low) || !Number.isFinite(high)) return false;
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-8) {
      if (from[axis] < low || from[axis] > high) return false;
    } else {
      const a = (low - from[axis]) / delta, b = (high - from[axis]) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) return false;
    }
  }
  return true;
}

export function intersectsSphere(from, to, sphere, riderRadius = .5) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  const dot = (sphere.x - from.x) * dx + (sphere.y - from.y) * dy + (sphere.z - from.z) * dz;
  const t = lengthSquared ? Math.max(0, Math.min(1, dot / lengthSquared)) : 0;
  return Math.hypot(from.x + dx * t - sphere.x, from.y + dy * t - sphere.y, from.z + dz * t - sphere.z) < sphere.radius + riderRadius;
}
