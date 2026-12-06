import { describe, expect, it } from "vitest";
import { isUuid } from "./utils";

describe("isUuid", () => {
  it("accepts a record id", () => {
    expect(isUuid("4414b8d9-6b00-4ad1-a0b4-3094cbc5e398")).toBe(true);
  });

  it("rejects route segments and empty values", () => {
    for (const v of ["live", "", null, undefined, "4414b8d9-6b00-4ad1-a0b4"]) expect(isUuid(v)).toBe(false);
  });
});
