import { CHAPTERS, TOTAL_CHARMS, MAX_ALTITUDE } from "./campaign.js";

export const SAVE_KEY = "broomstick-journey-v1";
const bounded = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

/** Validate local saves before they can become camera coordinates or scores. */
export function parseProgress(raw) {
  try {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return null;
    const chapter = CHAPTERS.findIndex(item => item.id === data.chapter);
    if (chapter < 0) return null;
    const ids = Array.isArray(data.collected) ? data.collected : [];
    const completed = Array.isArray(data.completed) ? data.completed : [];
    return {
      chapter,
      travel: bounded(data.travel, 0, 0, CHAPTERS[chapter].length),
      x: bounded(data.x, 0, -(CHAPTERS[chapter].width || 48), CHAPTERS[chapter].width || 48),
      y: bounded(data.y, CHAPTERS[chapter].alt, 1.7, MAX_ALTITUDE),
      elapsed: bounded(data.elapsed, 0, 0, 1e7),
      bumps: Math.floor(bounded(data.bumps, 0, 0, 1e6)),
      collected: new Set(ids.filter(id => Number.isInteger(id) && id >= 0 && id < TOTAL_CHARMS)),
      completed: new Set(completed.filter(id => CHAPTERS.some(chapter => chapter.id === id))),
      finished: data.finished === true,
    };
  } catch { return null; }
}

export function serializeProgress(state, finished = false) {
  return JSON.stringify({
    version: 1, chapter: CHAPTERS[state.chapter].id, travel: state.travel,
    x: state.x, y: state.y, elapsed: state.elapsed, bumps: state.bumps,
    collected: [...state.collected], completed: [...state.completed], finished,
  });
}
