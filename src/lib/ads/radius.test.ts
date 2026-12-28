import { describe, expect, it } from "vitest";
import { radiusOptions } from "./radius";

describe("radiusOptions", () => {
  it("goes from 25 to 65 km in steps of 5", () => {
    expect(radiusOptions(undefined, 45)).toEqual([25, 30, 35, 40, 45, 50, 55, 60, 65]);
  });

  it("follows the server's limits and keeps a distance already set", () => {
    expect(radiusOptions({ min: 30, max: 42 }, 42)).toEqual([30, 35, 40, 42]);
    expect(radiusOptions(undefined, 17)).toEqual([17, 25, 30, 35, 40, 45, 50, 55, 60, 65]);
  });
});
