import { rand } from "./chapter-utils.js";
import { CITY_FLOOR_HEIGHT } from "./city-facades.js";

/** Bounded close-range geometry: distant towers retain their cheap atlas.
 * Relief is only 8 cm outside the original wall, preserving the flight canyon.
 * A separate seed prevents detail changes from moving buildings or boats. */
export function addCityArchitectureDetail(batch, building, materials) {
  const { x, z, w, d, h, index, near, rounded } = building;
  const { roof, cornice, darkMetal, silver, glass, warm, vegetation } = materials;
  const random = rand(12013 + index * 7919);
  const detailed = !rounded && (near || (x > -105 && z > -190));
  if (!rounded) {
    // Low coping and a sunken roof deck replace the silhouette of a solid lid.
    for (const sign of [-1, 1]) {
      batch.add("box", cornice, x + sign * (w * .5 - .16), h + .62, z, .24, .76, d - .12);
      batch.add("box", cornice, x, h + .62, z + sign * (d * .5 - .16), w - .12, .76, .24);
    }
  }
  if (detailed) {
    // Slender metal fins catch glancing light without becoming thick columns.
    // On the side walls their 2.4 m spacing matches the physical atlas pitch.
    for (const sign of [-1, 1]) {
      for (let along = 2.4; along < d - .5; along += 2.4)
        batch.add("box", darkMetal, x + sign * (w * .5 + .025), h * .5, z - d * .5 + along, .10, h, .055);
      for (let along = 2.4; along < w - .5; along += 2.4)
        batch.add("box", darkMetal, x - w * .5 + along, h * .5, z + sign * (d * .5 + .025), .055, h, .10);
      for (let level = CITY_FLOOR_HEIGHT; level < h - .4; level += CITY_FLOOR_HEIGHT) {
        batch.add("box", cornice, x + sign * (w * .5 + .025), level - .06, z, .12, .11, d);
        batch.add("box", cornice, x, level - .06, z + sign * (d * .5 + .025), w, .11, .12);
      }
    }
    // Roof machinery has housings, cooling fins, fans and service conduits.
    for (let unit = 0; unit < 3; unit++) {
      const ux = x + (unit - 1) * w * .19;
      const uz = z + (random() - .5) * d * .34;
      batch.add("box", silver, ux, h + 1.02, uz, 1.7, 1.24, 2.7);
      batch.add("box", darkMetal, ux, h + 1.67, uz, 1.6, .08, 2.56);
      for (const offset of [-.64,.64]) {
        batch.add("cyl", darkMetal, ux, h + 1.75, uz + offset, .46, .08, .46);
        for (let fin = 0; fin < 5; fin++)
          batch.add("box", roof, ux - .73 + fin * .36, h + .94, uz + offset * 2.08, .055, .83, .055);
      }
      batch.add("box", silver, ux, h + .46, z, .12, .12, d * .46);
    }
    batch.add("box", roof, x - w * .23, h + 1.35, z + d * .24, w * .22, 2.25, d * .25);
    batch.add("box", darkMetal, x - w * .23, h + 1.22, z + d * .365 + .015, .82, 1.8, .04);
    batch.add("box", warm, x - w * .23, h + 2.1, z + d * .365 + .04, .42, .08, .06);
    // Rooftop terraces stay within the original building footprint.
    if (near) {
      for (let planter = 0; planter < 4; planter++) {
        const pz = z - d * .32 + planter * d * .20;
        batch.add("box", cornice, x + w * .34, h + .74, pz, 1, .64, 1.9);
        batch.add("ball", vegetation, x + w * .34, h + 1.2, pz, .65, .55, 1.05);
      }
      batch.add("box", glass, x + w * .1, h + .66, z - d * .21, w * .22, .12, d * .27, -.16);
    }
  }
}
