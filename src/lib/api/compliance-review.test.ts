import { describe, expect, it } from "vitest";
import { complianceReviewOf, honestBody, type ComplianceReview } from "./compliance-review";

const review = (lines: string[], rewrite: Record<string, string>): ComplianceReview => ({
  status: "quality",
  findings: lines.map((line) => ({ class: "proof", line, reason: "No proof.", blocks: false })),
  rewrite,
  mayOverride: true,
  minReason: 5,
  correct: "",
});

describe("compliance review", () => {
  it("is only read from the gate's own refusal", () => {
    const data = { code: "compliance_review", details: { status: "quality", findings: [], may_override: true, min_reason: 5 } };
    expect(complianceReviewOf({ response: { status: 409, data } })).toMatchObject({ status: "quality", mayOverride: true, rewrite: {} });
    expect(complianceReviewOf({ response: { status: 409, data: { code: "conflict" } } })).toBeNull();
    expect(complianceReviewOf({ response: { status: 400, data } })).toBeNull();
    expect(complianceReviewOf(new Error("x"))).toBeNull();
    // Without a word on it, a refusal is the strict kind.
    expect(complianceReviewOf({ response: { status: 409, data: { code: "compliance_review" } } })).toMatchObject({ status: "blocked", mayOverride: false });
  });

  it("puts the honest wording where the request carries the line", () => {
    const boost = { message: "Best ever", headline: "Hi", daily: 5 };
    expect(honestBody(boost, review(["ad text"], { "ad text": "Good" }))).toEqual({ message: "Good", headline: "Hi", daily: 5 });
    expect(boost.message).toBe("Best ever");
    expect(honestBody({ email_subject: "a", email_body: "b" }, review(["email subject", "email"], { "email subject": "x", email: "y" }))).toEqual({
      email_subject: "x",
      email_body: "y",
    });
    const steps = { steps: [{ subject: "a" }, { subject: "b", body: "c" }], metadata: { headline: "h" } };
    expect(honestBody(steps, review(["message 2 body", "headline"], { "message 2 body": "z", headline: "H" }))).toEqual({
      steps: [{ subject: "a" }, { subject: "b", body: "z" }],
      metadata: { headline: "H" },
    });
    expect(honestBody(steps, review(["block 1 cta text"], { "block 1 cta text": "z" }))).toBeNull();
  });

  it("is not offered when one line has none or is not in the request", () => {
    expect(honestBody({ caption: "a" }, review(["caption", "headline"], { caption: "b", headline: "c" }))).toBeNull();
    expect(honestBody({ caption: "a" }, review(["caption"], {}))).toBeNull();
    expect(honestBody({}, review(["headline"], { headline: "c" }))).toBeNull();
    expect(honestBody({ caption: "a" }, review([], {}))).toBeNull();
  });
});
