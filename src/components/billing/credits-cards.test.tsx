import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { CreditSnapshot, UsageSummary } from "@/lib/api/billing";

// hadia on 2026-12-05: 51 left, 139 used this month, the plan's 20 included credits all used.
const hadia: CreditSnapshot = {
  service: "ai_credits", label: "AI credits", exempt: false, covered: true, bundle_balance: 51, quota_balance: 0,
  unlimited: false, overage_pending_kes: 0, overage_cap_kes: 0, unit_price_kes: 10, bundles: [],
  used_this_period: 139, added_this_period: 170,
};
const usage: UsageSummary = {
  metrics: [{ name: "AI credits included in your plan", key: "ai_credits_monthly", used: 20, limit: 20, unit: "credits", resetDate: "" }],
  billingPeriod: { start: "2026-12-01T00:00:00Z", end: "2026-12-31T00:00:00Z" },
};
const fetchNextPage = vi.fn();
const history = { pages: [{ data: Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, action: "deduction", tokens: -1, new_balance: 0, created_at: "2026-12-05T10:00:00Z" })), total: 14, offset: 0 }] };

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "hadia" }) }));
vi.mock("@/store/auth-store", () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { tenantSlug: "hadia", isPlatformOwner: false } }),
}));
vi.mock("@/hooks/use-subscription", () => ({ useSubscription: () => ({ isSubscriptionExempt: false }) }));
vi.mock("@/hooks/use-billing", () => ({
  useCredits: () => ({ data: [hadia], isLoading: false, isError: false }),
  useUsage: () => ({ data: usage, isLoading: false, isError: false }),
  useTenantSubscription: () => ({ data: { plan_code: "starter", plan_name: "Starter", status: "ACTIVE" }, isLoading: false, isError: false }),
  useLegacyWallet: () => ({ data: null }),
  useCreditHistory: () => ({ data: history, isLoading: false, isError: false, hasNextPage: true, isFetchingNextPage: false, fetchNextPage }),
  usePurchaseIssues: () => ({ data: issues }),
}));
let issues: { intent_id: string; status: string; attempts: number; first_seen_at: string; support_alerted?: boolean }[] = [];
vi.mock("./add-credits", () => ({
  AddCreditsButton: ({ children }: { children?: React.ReactNode }) => <button type="button">{children ?? "Add credits"}</button>,
  useAddCredits: () => ({ buy: vi.fn(), buying: null, buyError: null }),
}));
vi.mock("@/components/billing/add-credits", () => ({
  AddCreditsButton: ({ children }: { children?: React.ReactNode }) => <button type="button">{children ?? "Add credits"}</button>,
  useAddCredits: () => ({ buy: vi.fn(), buying: null, buyError: null }),
}));
vi.mock("@/components/billing/usage-card", () => ({ UsageCard: () => <div>usage card</div> }));

import { CreditsSummaryCard, creditsRingState } from "./credits-ring";
import { CreditHistory, CreditPanel, WhatsAppPanel } from "./credit-panels";
import BillingPage from "@/app/[orgSlug]/settings/billing/page";

afterEach(cleanup);

describe("AI credits everywhere", () => {
  it("the account menu card shows Left, Used this month and the plan line, with no Total", () => {
    render(<CreditsSummaryCard state={creditsRingState(hadia, usage.metrics[0])} workspace="hadia" />);
    expect(screen.getByText("27% left")).toBeInTheDocument();
    expect(screen.getByText("Left").nextSibling).toHaveTextContent("51");
    expect(screen.getByText("Used this month").nextSibling).toHaveTextContent("139");
    expect(screen.getByText("Included in your plan: 20 of 20 used")).toBeInTheDocument();
    expect(screen.queryByText("Total")).toBeNull();
    expect(screen.queryByText("Balance")).toBeNull();
  });

  it("the billing page's AI credits card shows the same numbers", () => {
    render(<CreditPanel snap={hadia} onBuy={vi.fn()} buying={null} />);
    expect(screen.getByText("Left").nextSibling).toHaveTextContent("51");
    expect(screen.getByText("Used this month").nextSibling).toHaveTextContent("139");
    expect(screen.getByText("Included in your plan: 20 of 20 used")).toBeInTheDocument();
  });

  it("shows owed credits on the account menu card and the billing page card (decision 267)", () => {
    const owing = { ...hadia, bundle_balance: 0, owed_units: 12 };
    const line = "12 credits owed for work already delivered. Your next bundle pays them first.";
    render(<CreditsSummaryCard state={creditsRingState(owing, usage.metrics[0])} workspace="hadia" />);
    expect(screen.getByText(line)).toBeInTheDocument();
    cleanup();
    render(<CreditPanel snap={owing} onBuy={vi.fn()} buying={null} />);
    expect(screen.getByText(line)).toBeInTheDocument();
    cleanup();
    render(<CreditPanel snap={hadia} onBuy={vi.fn()} buying={null} />);
    expect(screen.queryByText(/owed for work/)).toBeNull();
  });

  it("the WhatsApp card says a bundle tops up the other kinds, only when the server does that", () => {
    const updates = { ...hadia, service: "whatsapp_utility", label: "WhatsApp updates", group: "whatsapp", bundles: [{ code: "bundle_500", units: 500, price_kes: 500 }] };
    const { rerender } = render(<WhatsAppPanel snaps={[{ ...updates, starting_units: 20 }]} onBuy={vi.fn()} buying={null} />);
    expect(screen.getByText(/also tops up any kind that has run low/)).toBeInTheDocument();
    rerender(<WhatsAppPanel snaps={[updates]} onBuy={vi.fn()} buying={null} />);
    expect(screen.queryByText(/also tops up any kind/)).toBeNull();
  });

  it("the billing page says when a paid purchase is still being added or gave up", () => {
    issues = [{ intent_id: "i1", status: "retrying", attempts: 1, first_seen_at: "2026-12-06T08:00:00Z" }];
    render(<BillingPage />);
    expect(screen.getByText(/credits are being added/)).toBeInTheDocument();
    cleanup();
    // No alert recorded (or an older server): never claims support knows.
    const alerted = { intent_id: "i1", status: "failed", attempts: 8, first_seen_at: "2026-12-06T08:00:00Z", support_alerted: true };
    issues = [alerted, { ...alerted, intent_id: "i2", support_alerted: undefined }];
    render(<BillingPage />);
    expect(screen.getByText(/contact support with payment reference i2; you do not need to pay again/)).toBeInTheDocument();
    expect(screen.queryByText(/Support has been alerted/)).toBeNull();
    cleanup();
    issues = [alerted];
    render(<BillingPage />);
    expect(screen.getByText(/Support has been alerted/)).toBeInTheDocument();
    issues = [];
  });

  it("recent activity scrolls and Show more loads the next page", () => {
    render(<CreditHistory service="ai_credits" />);
    fireEvent.click(screen.getByRole("button", { name: /recent activity/i }));
    const list = screen.getByRole("list", { name: "Recent activity" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    expect(list.className).toContain("overflow-y-auto");
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(fetchNextPage).toHaveBeenCalledOnce();
  });

  it("the billing page stacks Plan and This period, each the full width", () => {
    render(<BillingPage />);
    const stack = screen.getByTestId("plan-and-period");
    expect(stack.className).not.toMatch(/grid-cols/);
    const titles = within(stack).getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(["Plan", "This period"]);
  });
});
