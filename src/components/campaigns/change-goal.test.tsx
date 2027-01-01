import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import type { Boost } from "@/lib/api/ads";

const push = vi.fn();
const get = vi.fn();
const changeGoal = vi.fn();
const setup = vi.fn();
const linkLeadPage = vi.fn();

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "shop" }), useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/api/ads", async (orig) => {
  const real = await orig<typeof import("@/lib/api/ads")>();
  return { ...real, adsApi: { ...real.adsApi, get: (id: string) => get(id), changeGoal: (id: string, b: unknown) => changeGoal(id, b) } };
});
vi.mock("@/lib/api/campaign-setup", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/campaign-setup")>()),
  campaignSetupApi: { get: () => setup(), linkLeadPage: (a: string, c: string) => linkLeadPage(a, c) },
}));

import { ChangeGoal } from "./change-goal";
import { CampaignSetupPanel } from "./campaign-setup-panel";

const show = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const failed: Boost = {
  id: "c1", name: "Toothgel", status: "failed", budget: 3250, currency: "KES", goal: "whatsapp", message: "Send us a WhatsApp message", launch: { stage: "failed" },
};

beforeEach(() => {
  for (const f of [push, get, changeGoal, setup, linkLeadPage]) f.mockReset();
});
afterEach(cleanup);

describe("ChangeGoal", () => {
  it("changes a failed engagement ad to leads and opens its record", async () => {
    get.mockResolvedValue({ ...failed, message: "" });
    changeGoal.mockResolvedValue({ ...failed, status: "launching", goal: "leads" });
    show(<ChangeGoal campaignId="c1" status="failed" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change goal" }));
    expect(screen.getByText("WhatsApp chats", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Leads" })).toBeChecked();
    // Pasted from a formatted page: the lines and the list stay, the bold goes.
    const pasted: Record<string, string> = { "text/html": "<p><b>Fill the form</b> ✅</p><ul><li>Free trial</li></ul>", "text/plain": "Fill the form" };
    fireEvent.paste(await screen.findByLabelText("Ad text"), { clipboardData: { getData: (type: string) => pasted[type] ?? "" } });
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Change goal" }).at(-1)).toBeEnabled());
    fireEvent.click(screen.getAllByRole("button", { name: "Change goal" }).at(-1)!);
    await waitFor(() => expect(changeGoal).toHaveBeenCalledWith("c1", { objective: "leads", start: true, message: "Fill the form ✅\n\n\u2022 Free trial" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/shop/campaigns/c1"));
  });

  it("starts on Website visits for a Page without a WhatsApp number, and shows the way out of a refusal", async () => {
    get.mockResolvedValue({
      ...failed,
      remedy: { code: "PAGE_WITHOUT_WHATSAPP", title: "Your Page has no WhatsApp number linked", text: "Link it.", links: [{ label: "Link WhatsApp", url: "https://business.example/wa" }] },
    });
    changeGoal.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: "facebook hold", code: "facebook_needs_you",
          details: { remedy: { code: "FACEBOOK_NEEDS_YOU", title: "Facebook wants to know it is you", text: "It refuses new ads.", steps: ["Press Start authentication."], links: [{ label: "Open Ads Manager", url: "https://ads.example/edit" }] } },
        },
      },
    });
    show(<ChangeGoal campaignId="c1" status="failed" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change goal" }));
    expect(screen.getByRole("radio", { name: "Website visits" })).toBeChecked();
    fireEvent.click(screen.getAllByRole("button", { name: "Change goal" }).at(-1)!);
    expect(await screen.findByText("Press Start authentication.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Ads Manager" })).toHaveAttribute("href", "https://ads.example/edit");
    expect(screen.queryByText("facebook hold")).toBeNull();
  });

  it("shows where to accept Meta's terms when a form is refused, and offers Sales", async () => {
    get.mockResolvedValue({ ...failed, status: "paused" });
    const url = "https://www.facebook.com/ads/leadgen/tos";
    changeGoal.mockRejectedValueOnce({ response: { status: 409, data: { error: "Accept the terms first.", code: "lead_terms_required", details: { url } } } });
    show(<ChangeGoal campaignId="c1" status="paused" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change goal" }));
    const go = () => fireEvent.click(screen.getAllByRole("button", { name: "Change goal" }).at(-1)!);
    // Its text asks for a WhatsApp message, so it starts on Sales, where the text still fits.
    expect(screen.getByRole("radio", { name: "Sales" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Leads" }));
    go();
    expect(await screen.findByRole("alert")).toHaveTextContent("Accept the terms first.");
    expect(screen.getByRole("link", { name: "Accept Meta's lead ads terms" })).toHaveAttribute("href", url);
    changeGoal.mockResolvedValue(failed);
    fireEvent.click(screen.getByRole("radio", { name: "Sales" }));
    go();
    // A paused ad waits for the owner's Resume.
    await waitFor(() => expect(changeGoal).toHaveBeenLastCalledWith("c1", expect.objectContaining({ objective: "sales", start: false })));
  });

  it("is not offered for an ended ad or one MarketFlow did not launch", async () => {
    show(<ChangeGoal campaignId="c1" status="completed" />);
    expect(get).not.toHaveBeenCalled();
    get.mockResolvedValue({ ...failed, goal: undefined });
    show(<ChangeGoal campaignId="c2" status="paused" />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Change goal" })).toBeNull();
  });
});

describe("Make and link a lead page", () => {
  const items = [{ key: "campaign.lead_page", title: "Lead page or funnel", status: "action", detail: "No lead page yet." }];

  it("makes the page, shows it and what Google refused", async () => {
    setup.mockResolvedValue({ campaign_id: "7", items });
    linkLeadPage.mockResolvedValue({ page: "https://app.example/f/toothgel", linked: 1, refused: ["Second group: not eligible"] });
    show(<CampaignSetupPanel accountId="a1" campaignId="7" canEdit />);
    fireEvent.click(await screen.findByRole("button", { name: "Make and link a lead page" }));
    expect(await screen.findByRole("link", { name: "https://app.example/f/toothgel" })).toBeInTheDocument();
    expect(screen.getByText("Second group: not eligible")).toBeInTheDocument();
    expect(linkLeadPage).toHaveBeenCalledWith("a1", "7");
    expect(screen.queryByRole("button", { name: "Make and link a lead page" })).toBeNull();
  });

  it("says the work goes on when Google takes longer, and shows the page once it is linked", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setup.mockResolvedValue({ campaign_id: "7", items });
      linkLeadPage.mockResolvedValue({ page: "", linked: 0, refused: null, working: true });
      show(<CampaignSetupPanel accountId="a1" campaignId="7" canEdit />);
      fireEvent.click(await screen.findByRole("button", { name: "Make and link a lead page" }));
      expect(await screen.findByText(/MarketFlow goes on by itself/)).toBeInTheDocument();
      expect(screen.queryByText(/The page is ready/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Make and link a lead page" })).toBeNull();

      setup.mockResolvedValue({ campaign_id: "7", items: [{ ...items[0], status: "ok", detail: "Your ads open the page." }] });
      await act(() => vi.advanceTimersByTimeAsync(31_000));
      expect(await screen.findByText("Your ads open the page.")).toBeInTheDocument();
      expect(screen.queryByText(/MarketFlow goes on by itself/)).toBeNull();
      const looks = setup.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(90_000));
      expect(setup.mock.calls.length).toBe(looks);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives the button back when nothing arrived after five minutes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setup.mockResolvedValue({ campaign_id: "7", items });
      linkLeadPage.mockResolvedValue({ page: "", linked: 0, refused: null, working: true });
      show(<CampaignSetupPanel accountId="a1" campaignId="7" canEdit />);
      fireEvent.click(await screen.findByRole("button", { name: "Make and link a lead page" }));
      await screen.findByText(/MarketFlow goes on by itself/);
      await act(() => vi.advanceTimersByTimeAsync(301_000));
      expect(screen.getByText(/The page is not linked yet/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Make and link a lead page" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("is hidden from people who cannot change ads and once the page is linked", async () => {
    setup.mockResolvedValue({ campaign_id: "7", items });
    show(<CampaignSetupPanel accountId="a1" campaignId="7" />);
    expect(await screen.findByText("No lead page yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make and link a lead page" })).toBeNull();
  });
});
