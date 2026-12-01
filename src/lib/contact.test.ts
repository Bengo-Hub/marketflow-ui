import { describe, expect, it } from "vitest";
import { contactProblem, validEmail, validPhone, withContactFields } from "./contact";

describe("validPhone", () => {
  it("accepts Kenyan and international numbers", () => {
    for (const p of ["0712345678", "0712 345 678", "0110-123-456", "+254712345678", "+254 712 345 678", "254712345678", "+1 (415) 555-0100", "712345678"]) {
      expect(validPhone(p), p).toBe(true);
    }
  });
  it("refuses short, long and lettered numbers", () => {
    for (const p of ["", "071234567", "07123456789", "12ab", "+12345678", "+1234567890123456", "++254712345678"]) {
      expect(validPhone(p), p).toBe(false);
    }
  });
});

describe("contactProblem", () => {
  it("asks for whatever is missing or wrong", () => {
    expect(contactProblem("", "")).toMatch(/email address and phone/);
    expect(contactProblem("a@b.co", "")).toBe("Enter your phone number.");
    expect(contactProblem("", "0712345678")).toBe("Enter your email address.");
    expect(contactProblem("a@localhost", "0712345678")).toMatch(/valid email/);
    expect(contactProblem("a@b.co", "0712")).toMatch(/valid phone/);
    expect(contactProblem(" a@b.co ", "+254 712 345 678")).toBeNull();
    expect(validEmail("Ann <a@b.co>")).toBe(false);
  });
});

describe("withContactFields", () => {
  it("adds a missing phone after the name and makes both required", () => {
    const got = withContactFields([
      { key: "first_name", label: "Name", required: true },
      { key: "email", label: "Email" },
      { key: "interest", label: "Interest" },
    ]);
    expect(got.map((f) => f.key)).toEqual(["first_name", "phone", "email", "interest"]);
    expect(got.find((f) => f.key === "email")?.required).toBe(true);
    expect(got.find((f) => f.key === "phone")).toMatchObject({ type: "tel", required: true });
  });
  it("adds both first when there is no name field", () => {
    expect(withContactFields([{ key: "interest", label: "Interest" }]).map((f) => f.key)).toEqual(["email", "phone", "interest"]);
  });
});
