import { describe, expect, it } from "vitest";
import type { ScriptScene } from "@/lib/api/video-ads";
import { MAX_SCENES, addScene, canMoveScene, canRemoveScene, moveScene, removeScene } from "./scene-list";

const scene = (id: string, shot: ScriptScene["shot"] = "b_roll"): ScriptScene => ({ id, shot, voiceover: id, caption: id, sfx: `${id} sound` });

describe("scene list", () => {
  const list = [scene("a"), scene("b"), scene("c"), scene("end", "end_card")];

  it("reorders scenes but never moves the end card", () => {
    expect(moveScene(list, 0, 1).map((s) => s.id)).toEqual(["b", "a", "c", "end"]);
    expect(moveScene(list, 2, 1)).toBe(list);
    expect(canMoveScene(list, 0, -1)).toBe(false);
    expect(canMoveScene(list, 3, -1)).toBe(false);
  });

  it("removes a scene but keeps two and the end card", () => {
    expect(removeScene(list, 1).map((s) => s.id)).toEqual(["a", "c", "end"]);
    expect(canRemoveScene(list, 3)).toBe(false);
    expect(canRemoveScene([scene("a"), scene("end", "end_card")], 0)).toBe(false);
  });

  it("keeps each scene's own fields, sound included", () => {
    expect(moveScene(list, 0, 1)[1].sfx).toBe("a sound");
  });
});

describe("adding a scene", () => {
  it("goes just before the end card, up to the limit", () => {
    const list = [scene("a"), scene("end", "end_card")];
    expect(addScene(list, "n").map((s) => s.id)).toEqual(["a", "n", "end"]);
    expect(addScene([scene("a")], "n").map((s) => s.id)).toEqual(["a", "n"]);
    const full = Array.from({ length: MAX_SCENES }, (_, i) => scene(`s${i}`));
    expect(addScene(full, "n")).toBe(full);
  });
});
