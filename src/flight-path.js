import { CHAPTERS, routePose } from "./campaign.js";

// Camera and route use the same stable chapter keys as scenery and saved games.
const profiles = {
  meadow: { height: 3.05, distance: 9.6, lookHeight: -1.5, lookAhead: 15, fov: 54 },
  railway: { height: 4.7, distance: 10.5, lookHeight: -2, lookAhead: 14, fov: 58 },
  forest: { height: 2.2, distance: 9.2, lookHeight: 1, lookAhead: 14, fov: 59 },
  highlands: { height: 3.8, distance: 10.5, lookHeight: -.6, lookAhead: 18, fov: 58 },
  coast: { height: 4.6, distance: 12, lookHeight: -1, lookAhead: 16, fov: 60 },
  storm: { height: 2.6, distance: 10, lookHeight: 1.2, lookAhead: 18, fov: 60 },
  clouds: { height: 2.4, distance: 10.5, lookHeight: 1, lookAhead: 18, fov: 58 },
  city: { height: 5, distance: 11, lookHeight: -2, lookAhead: 18, fov: 58 },
  race: { height: 2.8, distance: 9.8, lookHeight: .8, lookAhead: 19, fov: 61 },
  homecoming: { height: 3.05, distance: 9.6, lookHeight: -1, lookAhead: 15, fov: 54 },
};
export const CAMERA_PROFILES = CHAPTERS.map(chapter => profiles[chapter.id]);
export const cinematicPose = routePose;
