import { describe, expect, it } from "vitest";
import { describeRule, firstCondition, maxScore, scoringProblems, type ScoringRule } from "./lead-scoring";

const booked: ScoringRule = { name: "Booked a call", conditions: { field: "source", op: "eq", value: "booking" }, score_delta: 35 };
const phone: ScoringRule = { name: "Gave a phone number", conditions: { field: "phone", op: "exists" }, score_delta: 15 };

describe("lead scoring rules", () => {
  it("describes a rule in plain words", () => {
    expect(describeRule(booked)).toBe("Where it came from is booking: +35");
    expect(describeRule(phone)).toBe("Phone is given: +15");
    expect(describeRule({ ...phone, score_delta: -5, conditions: { field: "phone", op: "missing" } })).toBe("Phone is missing: -5");
  });

  it("reads the first condition of either shape", () => {
    expect(firstCondition({ ...booked, conditions: { conditions: [{ field: "gclid", op: "exists" }] } }).field).toBe("gclid");
    expect(firstCondition(booked).field).toBe("source");
  });

  it("refuses what the API refuses", () => {
    expect(scoringProblems([booked, phone])).toEqual([]);
    expect(scoringProblems([{ ...booked, name: " " }])).toContain("Rule 1 needs a name.");
    expect(scoringProblems([{ ...booked, score_delta: 0 }])[0]).toMatch(/between -100 and 100/);
    expect(scoringProblems([{ ...booked, score_delta: 150 }])[0]).toMatch(/between -100 and 100/);
    expect(scoringProblems([{ ...booked, conditions: { field: "source", op: "eq", value: "" } }])[0]).toMatch(/needs a value/);
  });

  it("caps the top score at 100", () => {
    expect(maxScore([booked, phone])).toBe(50);
    expect(maxScore([booked, booked, booked, phone])).toBe(100);
  });
});
