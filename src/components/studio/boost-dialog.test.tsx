import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Opts = { onSuccess?: (d: unknown) => void; onError?: (e: unknown) => void };
const launch = vi.fn<(body: Record<string, unknown>, o: Opts) => void>();
const sendOtp = vi.fn<(body: Record<string, unknown>, o: Opts) => void>();
// Tips the boost review returns (empty unless a test sets them).
let reviewTips: { code: string; message: string; apply?: Record<string, unknown> }[] = [];
// What the preset adds or replaces (the business's own city, the goal, the privacy link).
let presetMore: Record<string, unknown> = {};
// What the interests request answers, and what a connected ad account adds.
let audience: { applies: boolean; interests: { id: string; name: string }[] | null } | undefined;
let accountMore: Record<string, unknown> = {};
const findCities = vi.fn(async () => [{ key: "99", name: "Kakamega", region: "Kakamega County", country_code: "KE" }]);

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "shop" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-access", () => ({ useIsRestricted: () => true, useAdminLocked: () => false }));
vi.mock("@/hooks/use-billing", () => ({ useCredits: () => ({ data: [], isLoading: false }) }));
vi.mock("@bengo-hub/shared-ui-lib/search", () => ({ useDebouncedValue: (v: unknown) => v }));
vi.mock("@/hooks/use-publishing", () => ({
  usePublishAccounts: () => ({ data: [{ id: "pg1", platform: "facebook", display_name: "Shop Page" }] }),
}));
vi.mock("@/hooks/use-ads", () => ({
  useAdAccounts: () => ({ isSuccess: true, data: [{ connected_account_id: "a1", name: "Shop Ads", currency: "KES", active: true, ...accountMore }] }),
  useBoostPreset: () => ({
    data: { objective: "whatsapp", days: 7, budgets: { a1: 60000 }, message: "Fresh bread daily", link: "", privacy_url: "", ...presetMore },
  }),
  useAdQuote: () => ({
    isError: false,
    data: { currency: "KES", budget: 60000, days: 7, balance: 0, shortfall: 0, funding: "card", launch_credits: 0, blockers: [], account_name: "Shop Ads", ad_account_id: "act_1" },
  }),
  useBoost: () => ({ data: undefined }),
  useBoostAction: () => ({ mutate: vi.fn(), isPending: false }),
  useLaunchBoost: () => ({ mutate: launch, isPending: false }),
  useBoostOtp: () => ({ mutate: sendOtp, isPending: false }),
  useBoostReview: () => ({ data: reviewTips }),
  useBoostAudience: () => ({ isLoading: false, data: audience }),
}));

import { adsApi, type Boost } from "@/lib/api/ads";
import { BoostDialog, BoostProgress, codeErrorText } from "./boost-dialog";

vi.spyOn(adsApi, "cities").mockImplementation(findCities);

const apiErr = (status: number, data: Record<string, unknown>) => ({ response: { status, data } });

function open() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
}

beforeEach(() => {
  launch.mockReset();
  sendOtp.mockReset();
  presetMore = {};
  audience = undefined;
  accountMore = {};
});
// This project runs vitest without globals, so Testing Library cannot unmount on its own.
afterEach(cleanup);

describe("BoostDialog WhatsApp code", () => {
  it("asks for a code over the limit, allows three tries, then a new code", () => {
    launch.mockImplementationOnce((_b, o) => o.onError?.(apiErr(428, { error: "otp_required", threshold_kes: 50000 })));
    sendOtp.mockImplementation((_b, o) =>
      o.onSuccess?.({ otp_id: "otp1", expires_at: "2026-11-16T10:10:00Z", channel: "whatsapp", to_masked: "+2547****321" }),
    );
    open();

    expect(sendOtp).toHaveBeenCalledTimes(1);
    const body = sendOtp.mock.calls[0][0];
    expect(body).toMatchObject({ asset_id: "v1", message: "Fresh bread daily" });
    expect(body).not.toHaveProperty("otp_id");
    expect(screen.getByText(/We sent a 6-digit code to your WhatsApp/)).toBeInTheDocument();
    expect(screen.getByText("+2547****321")).toBeInTheDocument();

    const input = screen.getByLabelText("Code from WhatsApp");
    launch.mockImplementation((_b, o) => o.onError?.(apiErr(403, { error: "That code is not right" })));
    for (let i = 0; i < 3; i++) {
      fireEvent.change(input, { target: { value: "12a3456" } });
      fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    }
    expect(launch).toHaveBeenCalledTimes(4);
    expect(launch.mock.calls[1][0]).toEqual({ ...body, otp_id: "otp1", otp_code: "123456" });
    expect(screen.getByRole("alert")).toHaveTextContent("That code is not right. Ask for a new code to try again.");
    expect(input).toBeDisabled();
    expect(screen.getByRole("button", { name: "Confirm and launch" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(sendOtp).toHaveBeenCalledTimes(2);
    expect(sendOtp.mock.calls[1][0]).toEqual(body);
    expect(screen.getByLabelText("Code from WhatsApp")).not.toBeDisabled();
  });

  it("launches once the code is right", () => {
    launch.mockImplementationOnce((_b, o) => o.onError?.(apiErr(428, { error: "otp_required", threshold_kes: 50000 })));
    sendOtp.mockImplementation((_b, o) => o.onSuccess?.({ otp_id: "otp1", expires_at: "", channel: "whatsapp", to_masked: "+2547****321" }));
    open();
    launch.mockImplementationOnce((_b, o) => o.onSuccess?.({ id: "b1", status: "launching" }));
    fireEvent.change(screen.getByLabelText("Code from WhatsApp"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[1][0]).toMatchObject({ otp_id: "otp1", otp_code: "654321" });
    expect(screen.queryByLabelText("Code from WhatsApp")).toBeNull();
  });

  it("tells the owner to add a verified WhatsApp number", () => {
    launch.mockImplementationOnce((_b, o) => o.onError?.(apiErr(428, { error: "otp_required", threshold_kes: 50000 })));
    sendOtp.mockImplementation((_b, o) => o.onError?.(apiErr(409, { error: "no_verified_phone" })));
    open();
    expect(screen.getByRole("alert")).toHaveTextContent(/no verified WhatsApp number/);
    expect(screen.getByRole("link", { name: "Open account settings" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Code from WhatsApp")).toBeNull();
  });
});

describe("BoostDialog review tips", () => {
  it("shows a tip and sends its fix with the boost once applied", () => {
    reviewTips = [
      { code: "local", message: "Show it near Kisumu", apply: { cities: [{ key: "1234", name: "Kisumu", radius_km: 25 }] } },
      { code: "adults", message: "A form is for adults", apply: { age_min: 18 } },
    ];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Before you boost")).toBeInTheDocument();
    for (const b of screen.getAllByRole("button", { name: "Use this" })) fireEvent.click(b);
    expect(screen.getByText(/Shows in Kisumu and 25 km around it/)).toBeInTheDocument();
    launch.mockImplementationOnce(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[0][0]).toMatchObject({ cities: [{ key: "1234", name: "Kisumu", radius_km: 25 }], age_min: 18 });
    reviewTips = [];
  });

  it("has the written headline in the form from the start and keeps what the owner types", () => {
    reviewTips = [{ code: "headline", message: "Add a headline", apply: { headline: "Coding class for kids 6-10 in Kisumu" } }];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" />
      </QueryClientProvider>,
    );
    const headline = screen.getByLabelText("Headline");
    expect(headline).toHaveValue("Coding class for kids 6-10 in Kisumu");
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[0][0]).toMatchObject({ headline: "Coding class for kids 6-10 in Kisumu" });

    // Emptied by the owner, it stays empty until they take the tip again.
    fireEvent.change(headline, { target: { value: "" } });
    expect(headline).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Use this" }));
    expect(headline).toHaveValue("Coding class for kids 6-10 in Kisumu");
    reviewTips = [];
  });
});

describe("BoostDialog area and goal", () => {
  const kisumu = { key: "1234", name: "Kisumu", country_code: "KE", radius_km: 45 };
  const show = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" />
      </QueryClientProvider>,
    );
  const go = () => fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));

  it("starts near the business's own city with its radius and sends it", () => {
    presetMore = { cities: [kisumu] };
    show();
    expect(screen.getByRole("tab", { name: "Near my places" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/Shows in Kisumu and 45 km around it/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Everyone 18 and over" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Uganda/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("How far around"), { target: { value: "60" } });
    go();
    expect(launch.mock.calls[0][0]).toMatchObject({ cities: [{ ...kisumu, radius_km: 60 }], age_min: 18 });
  });

  it("adds a town with the same radius", async () => {
    presetMore = { cities: [kisumu] };
    show();
    fireEvent.change(screen.getByLabelText("Add a town or city"), { target: { value: "Kaka" } });
    fireEvent.click(await screen.findByRole("button", { name: /Kakamega/ }));
    expect(findCities).toHaveBeenCalledWith("a1", "Kaka", "KE");
    go();
    expect((launch.mock.calls[0][0].cities as { name: string; radius_km: number }[]).map((c) => [c.name, c.radius_km])).toEqual([["Kisumu", 45], ["Kakamega", 45]]);
  });

  it("sends no city for the whole country, and waits for a place when near has none", () => {
    presetMore = { cities: [kisumu] };
    show();
    fireEvent.click(screen.getByRole("tab", { name: "Whole country" }));
    go();
    expect(launch.mock.calls[0][0]).not.toHaveProperty("cities");
    fireEvent.click(screen.getByRole("tab", { name: "Near my places" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Kisumu" }));
    expect(screen.getByRole("button", { name: "Confirm and launch" })).toBeDisabled();
  });

  it("offers 25 to 65 km", () => {
    presetMore = { cities: [kisumu], radius_km: 45, radius_min_km: 25, radius_max_km: 65 };
    show();
    const select = screen.getByLabelText("How far around") as HTMLSelectElement;
    expect(select.value).toBe("45");
    expect(Array.from(select.options).map((o) => Number(o.value))).toEqual([25, 30, 35, 40, 45, 50, 55, 60, 65]);
  });

  it("starts near a town Meta gave no answer for, with the town already searched", async () => {
    presetMore = { cities: [], place: "Kakamega" };
    show();
    expect(screen.getByRole("tab", { name: "Near my places" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Add a town or city")).toHaveValue("Kakamega");
    expect(screen.getByRole("button", { name: "Confirm and launch" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("How far around"), { target: { value: "30" } });
    fireEvent.click(await screen.findByRole("button", { name: /Kakamega, Kakamega County/ }));
    go();
    expect(launch.mock.calls[0][0]).toMatchObject({ cities: [{ key: "99", radius_km: 30 }] });
  });

  it("covers the whole country when the business has no city", () => {
    show();
    expect(screen.getByRole("tab", { name: "Whole country" })).toHaveAttribute("aria-selected", "true");
  });

  it("starts on Sales with the reason while Meta would refuse a form, and the owner can still switch", () => {
    const terms = "https://www.facebook.com/ads/leadgen/tos";
    presetMore = { objective: "sales", goal_note: "Meta runs form ads only after its terms are accepted.", lead_terms_url: terms };
    show();
    expect(screen.getByText("Goal of this ad")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Sales" })).toBeChecked();
    expect(screen.getByText(/only after its terms are accepted/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Accept Meta's lead ads terms" })).toHaveAttribute("href", terms);
    go();
    expect(launch.mock.calls[0][0]).toMatchObject({ objective: "sales" });
    fireEvent.click(screen.getByRole("radio", { name: "Website visits" }));
    fireEvent.change(screen.getByLabelText("Link"), { target: { value: "https://shop.example" } });
    go();
    expect(launch.mock.calls[1][0]).toMatchObject({ objective: "traffic", link: "https://shop.example" });
  });

  it("starts on Leads and says when the privacy link is not the business's own", () => {
    presetMore = { objective: undefined, privacy_url: "https://platform.example/privacy", privacy_prompt: "Add your own privacy policy link." };
    show();
    expect(screen.getByRole("radio", { name: "Leads" })).toBeChecked();
    expect(screen.getByText(/Add your own privacy policy link/)).toBeInTheDocument();
    go();
    expect(launch.mock.calls[0][0]).toMatchObject({ objective: "leads", privacy_url: "https://platform.example/privacy" });
  });
});

describe("BoostDialog interests and account login", () => {
  const show = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostDialog open onOpenChange={() => {}} assetId="v1" versionId="ver1" defaultText="Fresh bread daily" />
      </QueryClientProvider>,
    );
  const sent = () => {
    launch.mockReset();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    return launch.mock.calls[0][0];
  };

  it("shows the interests found, sends them and lets the owner remove them", () => {
    audience = { applies: true, interests: [{ id: "1", name: "Baking" }, { id: "2", name: "Bread" }] };
    show();
    expect(sent()).toMatchObject({ interests: [{ id: "1", name: "Baking" }, { id: "2", name: "Bread" }] });
    fireEvent.click(screen.getByRole("button", { name: "Remove the interest Baking" }));
    expect(sent()).toMatchObject({ interests: [{ id: "2", name: "Bread" }] });
    fireEvent.click(screen.getByRole("button", { name: "Remove the interest Bread" }));
    expect(sent()).toMatchObject({ interests: [] });
    expect(screen.getByText(/Meta finds the people itself/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Put back what MarketFlow found" }));
    expect(sent()).toMatchObject({ interests: [{ id: "1" }, { id: "2" }] });
  });

  it("leaves the interests to the launch when they were not found now or do not apply", () => {
    audience = { applies: true, interests: null };
    show();
    expect(screen.getByText(/looks again when you launch/)).toBeInTheDocument();
    expect(sent()).not.toHaveProperty("interests");
    cleanup();
    audience = { applies: false, interests: null };
    show();
    expect(screen.queryByText("Interests to start from")).toBeNull();
    expect(sent()).not.toHaveProperty("interests");
  });

  it("links to connecting Meta again when Meta ended the login", () => {
    accountMore = { active: false, reconnect: true, problem: "Meta ended this login." };
    show();
    expect(screen.getByText(/Meta ended the login behind Shop Ads/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connect Meta again" })).toHaveAttribute("href", "/shop/settings/integrations");
  });
});

describe("BoostDialog on an account Facebook locked", () => {
  it("says what the owner has to do and still lets them launch", () => {
    accountMore = {
      ad_account_id: "act_315", locked_at: "2026-12-28T15:39:00Z",
      hold: { code: "FACEBOOK_NEEDS_YOU", title: "Facebook wants to know it is you", text: "It refuses new ads.", steps: ["Press Start authentication."], links: [{ label: "Open Meta billing", url: "https://business.example/billing" }] },
    };
    open();
    expect(screen.getByText("Facebook wants to know it is you (Shop Ads)")).toBeInTheDocument();
    expect(screen.getByText("Press Start authentication.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Meta billing/ })).toHaveAttribute("href", "https://business.example/billing");
    // The ad that stopped is tried again, not made a second time.
    expect(screen.getByRole("link", { name: "Campaigns" })).toHaveAttribute("href", "/shop/campaigns");
    expect(launch).toHaveBeenCalledTimes(1);
  });
});

describe("BoostProgress of a launch that failed", () => {
  const show = (more: Partial<Boost>) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostProgress boost={{ id: "c1", name: "Bread", status: "failed", budget: 1, currency: "KES", launch: { stage: "failed", error: "meta ad: 200 (code 31)" }, ...more }} onPaid={() => {}} paying={false} />
      </QueryClientProvider>,
    );

  it("shows the cause, the steps and the page, not the raw error", () => {
    show({
      retryable: true,
      remedy: { code: "FACEBOOK_NEEDS_YOU", title: "Facebook wants to know it is you", text: "It refuses new ads.", steps: ["Press Start authentication."], links: [{ label: "Open Ads Manager", url: "https://ads.example/edit" }] },
    });
    expect(screen.getByText("Press Start authentication.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Ads Manager" })).toHaveAttribute("href", "https://ads.example/edit");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText(/code 31/)).toBeNull();
  });

  it("falls back to the error while the server sends no steps", () => {
    show({});
    expect(screen.getByRole("alert")).toHaveTextContent("code 31");
  });
});

describe("BoostDialog budget per day", () => {
  it("sends a daily budget, and a boost with no end date only after the owner confirms", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Per day" }));
    expect(screen.getByLabelText("Budget per day")).toBeInTheDocument();
    launch.mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    // The preset total of 60,000 over 7 days becomes 8,572 a day.
    expect(launch.mock.calls[0][0]).toMatchObject({ budget_mode: "daily", budget: 8572, days: 7, no_end_date: false });

    fireEvent.click(screen.getByLabelText(/No end date/));
    expect(screen.getByRole("button", { name: "Confirm and launch" })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/I understand this spends/));
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[1][0]).toMatchObject({ budget_mode: "daily", no_end_date: true, confirm_no_end: true });
  });
});

describe("codeErrorText", () => {
  it("shows the API reason and the tries left", () => {
    expect(codeErrorText("That code is not right", 2)).toBe("That code is not right. You can try 2 more times.");
    expect(codeErrorText("invalid_otp", 1)).toBe("That code did not work. You can try 1 more time.");
    expect(codeErrorText("", 0)).toBe("That code did not work. Ask for a new code to try again.");
  });
});
