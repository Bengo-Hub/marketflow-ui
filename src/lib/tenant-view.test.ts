import { beforeEach, describe, expect, it } from "vitest";
import { rememberViewTenant, tenantPathFor, viewTenantId } from "./tenant-view";

describe("platform owner viewing a tenant", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the page when switching tenants, without another tenant's record ids", () => {
    expect(tenantPathFor("/acme/settings/billing", "boi")).toBe("/boi/settings/billing");
    expect(tenantPathFor("/acme/leads/1b7f3c2a-9d1e-4f6b-8a2c-3e4d5f6a7b8c", "boi")).toBe("/boi/leads");
    expect(tenantPathFor("/acme/studio/42", "boi")).toBe("/boi/studio");
    expect(tenantPathFor("/platform/billing", "boi")).toBe("/boi/dashboard");
    expect(tenantPathFor("/acme", "boi")).toBe("/boi/dashboard");
  });

  it("sends the picked tenant's id only on that tenant's pages", () => {
    rememberViewTenant({ slug: "boi", id: "tenant-1" });
    expect(viewTenantId("boi")).toBe("tenant-1");
    expect(viewTenantId("acme")).toBe("");
    expect(viewTenantId(undefined)).toBe("");
  });
});
