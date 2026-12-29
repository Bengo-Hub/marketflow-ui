import { describe, expect, it } from "vitest";
import { splitTaskNotes } from "./task-message";

describe("splitTaskNotes", () => {
  it("cuts the ready message out of a follow-up task's notes", () => {
    expect(splitTaskNotes("No contact for 9 days.\n\nMessage to send:\nHabari Amina,\nshall I keep one?")).toEqual({
      notes: "No contact for 9 days.",
      message: "Habari Amina,\nshall I keep one?",
    });
    expect(splitTaskNotes("Message to send:\nHello")).toEqual({ notes: "", message: "Hello" });
  });

  it("leaves other notes as they are", () => {
    expect(splitTaskNotes("Ask for the Message to send: on Monday")).toEqual({ notes: "Ask for the Message to send: on Monday", message: "" });
    expect(splitTaskNotes(null)).toEqual({ notes: "", message: "" });
  });
});
