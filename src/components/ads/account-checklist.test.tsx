import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AccountChecklist } from "./account-checklist";
import { adsSetupApi, groupItems, summary, type SetupChecklist, type SetupItem } from "@/lib/api/ads-setup";

vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useParams: () => ({ orgSlug: "shop" }) }));

const account = { connected_account_id: "a1", platform: "google", external_id: "1", name: "Shop", status: "active" };
const call: SetupItem = {
  key: "google.call", title: "Phone number on your ads", status: "warning", detail: "No number.",
  fix: { label: "Add the number", changes: ["Add this phone number."], token: "t1", fields: [{ key: "phone", label: "Phone number", value: "0700", required: true }] },
};
const ok: SetupItem = { key: "google.account", title: "Account", status: "ok", detail: "Fine." };
const list = (can_fix = true): SetupChecklist => ({ account, items: [ok, call], checked_at: "", can_fix });

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AccountChecklist account={account} />
    </QueryClientProvider>,
  );

describe("AccountChecklist", () => {
  beforeEach(() => {
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue(list());
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the changes first and runs the fix only on confirm, with the edited value", async () => {
    const fix = vi.spyOn(adsSetupApi, "fix").mockResolvedValue(list());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add the number" }));
    expect(await screen.findByText("Add this phone number.")).toBeTruthy();
    expect(fix).not.toHaveBeenCalled();
    const input = screen.getByLabelText(/Phone number/, { selector: "input" });
    fireEvent.change(input, { target: { value: "" } });
    const confirm = () => screen.getAllByRole("button", { name: "Add the number" }).at(-1) as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    fireEvent.change(input, { target: { value: "0711" } });
    fireEvent.click(confirm());
    await waitFor(() => expect(fix).toHaveBeenCalledWith("a1", "google.call", "t1", { phone: "0711" }));
  });

  it("reads the account again when the owner comes back from a step's own page", async () => {
    const terms: SetupItem = { key: "meta.leadform", title: "Lead form", status: "action", detail: "Accept the terms.", link: { label: "Accept the terms", url: "https://fb.example/tos" } };
    const read = vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({ ...list(), items: [terms] });
    show();
    const link = await screen.findByRole("link", { name: /Accept the terms/ });
    fireEvent.focus(window);
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValue({ ...list(), items: [{ ...terms, status: "ok", detail: "Ready." }] });
    fireEvent.click(link);
    fireEvent.focus(window);
    await waitFor(() => expect(read).toHaveBeenCalledWith("a1", true));
    expect(await screen.findByText("Ready.")).toBeTruthy();
    fireEvent.focus(window);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("shows pictures cut to their shape, unticked, and sends only the ticked one", async () => {
    const pic = (key: string): NonNullable<SetupItem["fix"]>["fields"] => [
      { key, label: "Landscape picture", value: "", picture: { url: `https://img.example/${key}`, source: "Your brand pictures", ratio: 1.91 } },
    ];
    const item: SetupItem = { ...call, fix: { ...call.fix!, label: "Add pictures", fields: [...pic("a")!, ...pic("b")!] } };
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({ ...list(), items: [item] });
    const fix = vi.spyOn(adsSetupApi, "fix").mockResolvedValue(list());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
    const ticks = await screen.findAllByRole("checkbox");
    expect(ticks.every((t) => !(t as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(ticks[1]);
    fireEvent.click(screen.getAllByRole("button", { name: "Add pictures" }).at(-1)!);
    await waitFor(() => expect(fix).toHaveBeenCalledWith("a1", "google.call", "t1", { a: "", b: "yes" }));
  });

  it("shows a refusal and keeps the dialog open", async () => {
    vi.spyOn(adsSetupApi, "fix").mockRejectedValue({ response: { data: { error: "Google refused: bad number" } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add the number" }));
    await screen.findByText("Add this phone number.");
    fireEvent.click(screen.getAllByRole("button", { name: "Add the number" }).at(-1)!);
    expect((await screen.findByRole("alert")).textContent).toContain("bad number");
  });

  it("opens a MarketFlow page in the same tab and a provider page in a new one", async () => {
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({
      ...list(),
      items: [
        { ...ok, status: "action", link: { label: "Reconnect Google Ads", url: "/shop/settings/integrations" } },
        { ...call, link: { label: "Open assets", url: "https://ads.google.com/aw" } },
      ],
    });
    show();
    const inside = await screen.findByRole("link", { name: "Reconnect Google Ads" });
    expect(inside.getAttribute("href")).toBe("/shop/settings/integrations");
    expect(inside.getAttribute("target")).toBeNull();
    expect(screen.getByRole("link", { name: /Open assets/ }).getAttribute("target")).toBe("_blank");
  });

  it("puts the button to each page under its own step", async () => {
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({
      ...list(),
      items: [{
        ...ok, status: "action", key: "meta.facebook_hold", steps: ["Open Ads Manager.", "Press Start authentication."],
        link: { label: "Open Ads Manager", url: "https://ads.example/m" },
        links: [{ label: "Open Ads Manager", url: "https://ads.example/m", step: 1 }, { label: "Watch it done", url: "https://video.example", step: 2 }, { label: "Connect Meta again", page: "settings/integrations" }],
      }],
    });
    show();
    const open = await screen.findByRole("link", { name: "Open Ads Manager" }); // once, not a second time as the card's own link
    expect(open.closest("li")?.textContent).toContain("Open Ads Manager.");
    expect(screen.getByRole("link", { name: "Watch it done" }).closest("li")?.textContent).toContain("Press Start authentication.");
    expect(screen.getByRole("link", { name: "Connect Meta again" }).getAttribute("href")).toBe("/shop/settings/integrations");
  });

  it("numbers the manual steps, keeps the platform's words apart and folds what is done", async () => {
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({
      ...list(),
      items: [{ ...ok, status: "unknown", key: "x", steps: ["Open it", "Save"], support: "RAW" }, ok],
    });
    show();
    expect((await screen.findByText("Open it")).closest("ol")).toBeTruthy();
    expect(screen.getByText("RAW").closest("details")?.open).toBe(false);
    expect(screen.getByText("Done (1)").closest("details")?.open).toBe(false);
  });

  it("says what MarketFlow does by itself, and asks again while it is at it", async () => {
    const pixel: SetupItem = { ...call, key: "meta.pixel", title: "Pixel", status: "action", detail: "None yet.", auto: { state: "applying", text: "MarketFlow is setting this up now." } };
    const goal: SetupItem = { ...call, key: "google.goals", title: "Goals", auto: { state: "manual", text: "It was refused five times." }, fix: { ...call.fix!, label: "Add goals" } };
    const read = vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({ ...list(), items: [pixel, goal], applying: true });
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      show();
      expect((await screen.findByText("MarketFlow is setting this up now.")).closest("[role=status]")).toBeTruthy();
      expect(screen.getByText("MarketFlow is on it (1)")).toBeTruthy();
      expect(screen.getByText("Setting up")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Add the number" })).toBeNull();
      expect(screen.getByRole("button", { name: "Add goals" })).toBeTruthy();
      read.mockResolvedValue({ ...list(), items: [{ ...pixel, status: "ok", fix: undefined, auto: { state: "done", text: "MarketFlow did this for you on 31 December 2026." } }, goal], applying: false });
      vi.advanceTimersByTime(5_000);
      expect(await screen.findByText("MarketFlow did this for you on 31 December 2026.")).toBeTruthy();
      vi.advanceTimersByTime(60_000);
      expect(read).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the owner tick a point nobody can read, and take it back", async () => {
    const balance: SetupItem = { key: "meta.balance", title: "Balance", status: "info", detail: "Look at it now and then.", confirm: true };
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue({ ...list(), items: [balance] });
    const confirm = vi.spyOn(adsSetupApi, "confirm").mockResolvedValue({ ...list(), items: [{ ...balance, status: "ok", confirmed_at: "2026-12-30T22:30:00Z" }] });
    show();
    fireEvent.click(await screen.findByText("I have done this"));
    // 22:30 in UTC is past midnight in Nairobi.
    expect(await screen.findByText("Marked as done on 31 December 2026.")).toBeTruthy();
    expect(confirm).toHaveBeenLastCalledWith("a1", "meta.balance", true);
    fireEvent.click(screen.getByText("Not done after all"));
    await waitFor(() => expect(confirm).toHaveBeenLastCalledWith("a1", "meta.balance", false));
  });

  it("offers no fix to a member who may not change it", async () => {
    vi.spyOn(adsSetupApi, "checklist").mockResolvedValue(list(false));
    show();
    expect(await screen.findByText("The account owner or an admin can fix this.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add the number" })).toBeNull();
  });
});

describe("ads setup helpers", () => {
  it("puts problems first and sums up", () => {
    expect(groupItems([ok, call]).map((g) => g.key)).toEqual(["warning", "ok"]);
    expect(summary([ok, call])).toBe("1 to improve");
    expect(summary([ok])).toBe("Everything is set up");
    const daily: SetupItem = { ...call, auto: { state: "daily", text: "The daily check adds it." } };
    expect(groupItems([ok, daily]).map((g) => g.key)).toEqual(["auto", "ok"]);
    expect(summary([call, daily])).toBe("1 being done by MarketFlow, 1 to improve");
  });
});
