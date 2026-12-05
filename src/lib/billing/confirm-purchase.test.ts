import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmDelay, confirmPurchase, rememberPendingPurchase, takePendingPurchase, type ConfirmRetry } from "./confirm-purchase";

const r: ConfirmRetry = { attempts: 4, baseMs: 1000, capMs: 3000 };
const noSleep = vi.fn(async () => undefined);
const httpErr = (status: number) => Object.assign(new Error(String(status)), { response: { status } });

afterEach(() => {
  noSleep.mockClear();
  sessionStorage.clear();
});

describe("confirmDelay", () => {
  it("doubles from the base, stays under the cap and is jittered in its upper half", () => {
    expect(confirmDelay(1, r, () => 0)).toBe(500);
    expect(confirmDelay(1, r, () => 1)).toBe(1000);
    expect(confirmDelay(2, r, () => 1)).toBe(2000);
    expect(confirmDelay(5, r, () => 1)).toBe(3000);
    expect(confirmDelay(5, r, () => 0)).toBe(1500);
  });
});

describe("confirmPurchase", () => {
  it("asks again while the payment settles and stops once it is granted", async () => {
    const ask = vi.fn().mockResolvedValueOnce("pending").mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce("granted");
    expect(await confirmPurchase(ask, r, noSleep, () => 0.5)).toBe("granted");
    expect(ask).toHaveBeenCalledTimes(3);
    expect(noSleep).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last attempt and leaves the grant to the payment event", async () => {
    const ask = vi.fn().mockResolvedValue("pending");
    expect(await confirmPurchase(ask, r, noSleep)).toBe("pending");
    expect(ask).toHaveBeenCalledTimes(4);
    expect(noSleep).toHaveBeenCalledTimes(3);
  });

  it("stops at once for a payment that will never grant, or a server without the route", async () => {
    expect(await confirmPurchase(vi.fn().mockRejectedValue(httpErr(409)), r, noSleep)).toBe("failed");
    expect(await confirmPurchase(vi.fn().mockRejectedValue(httpErr(404)), r, noSleep)).toBe("pending");
    expect(noSleep).not.toHaveBeenCalled();
  });
});

describe("pending purchase across a card redirect", () => {
  it("is taken once, and only by the same business", () => {
    rememberPendingPurchase({ intentId: "i-1", slug: "acme", label: "AI credits" });
    expect(takePendingPurchase("boi")).toBeNull();
    expect(takePendingPurchase("acme")?.intentId).toBe("i-1");
    expect(takePendingPurchase("acme")).toBeNull();
  });
});
