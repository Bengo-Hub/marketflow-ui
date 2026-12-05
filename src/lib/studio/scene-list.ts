import type { ScriptScene } from "@/lib/api/video-ads";

/**
 * Scene order and removal in the script editor. A script keeps at least two scenes (the API
 * refuses fewer) and the end card stays last, so the ad always closes on it.
 */
export const MIN_SCENES = 2;

export function canRemoveScene(scenes: ScriptScene[], i: number): boolean {
  return scenes.length > MIN_SCENES && i >= 0 && i < scenes.length && scenes[i].shot !== "end_card";
}

export function removeScene(scenes: ScriptScene[], i: number): ScriptScene[] {
  return canRemoveScene(scenes, i) ? scenes.filter((_, j) => j !== i) : scenes;
}

/** Whether scene i can move by step (-1 up, 1 down) without passing the end card. */
export function canMoveScene(scenes: ScriptScene[], i: number, step: -1 | 1): boolean {
  const j = i + step;
  if (i < 0 || i >= scenes.length || j < 0 || j >= scenes.length) return false;
  return scenes[i].shot !== "end_card" && scenes[j].shot !== "end_card";
}

export function moveScene(scenes: ScriptScene[], i: number, step: -1 | 1): ScriptScene[] {
  if (!canMoveScene(scenes, i, step)) return scenes;
  const out = [...scenes];
  [out[i], out[i + step]] = [out[i + step], out[i]];
  return out;
}
