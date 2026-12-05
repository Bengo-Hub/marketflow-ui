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

/** The most scenes a script may have in the editor. */
export const MAX_SCENES = 12;

/** A new empty scene just before the end card (or last when there is none). */
export function addScene(scenes: ScriptScene[], id: string): ScriptScene[] {
  if (scenes.length >= MAX_SCENES) return scenes;
  const end = scenes.findIndex((s) => s.shot === "end_card");
  const at = end === -1 ? scenes.length : end;
  const fresh: ScriptScene = { id, shot: "b_roll", voiceover: "", caption: "" };
  return [...scenes.slice(0, at), fresh, ...scenes.slice(at)];
}
