import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { InternalAxiosRequestConfig } from "axios";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CorrectionNote } from "@/components/studio/correction-note";
import { apiClient } from "@/lib/api/client";
import type { CreativeVersion } from "@/lib/api/creative";
import { apiErrorMessage } from "@/lib/api/errors";
import { ComplianceReviewWindow } from "./review-window";

/** The server: refuses the first words with these details, takes what comes next. */
function server(details: Record<string, unknown>, then: unknown = { ok: true }, status = 200) {
  const sent: Record<string, unknown>[] = [];
  const urls: string[] = [];
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    sent.push(config.data ? JSON.parse(config.data as string) : {});
    urls.push(config.url ?? "");
    const first = sent.length === 1;
    const code = first ? 409 : status;
    const response = {
      data: first ? { error: '"best in Kenya": There is no proof for this.', code: "compliance_review", details } : then,
      status: code,
      statusText: "",
      headers: {},
      config,
    };
    if (code >= 400) throw Object.assign(new Error(String(code)), { config, response, isAxiosError: true });
    return response;
  };
  return { sent, urls };
}

/** The window as the shell mounts it. */
function open(more?: React.ReactNode) {
  const client = new QueryClient();
  const refreshed = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <ComplianceReviewWindow />
      {more}
    </QueryClientProvider>,
  );
  return refreshed;
}

const doubt = {
  status: "quality",
  findings: [{ class: "proof", line: "caption", quote: "best in Kenya", reason: "There is no proof for this.", fix: "Say what makes it good.", blocks: false }],
  rewrite: { caption: "Fresh butter, made this morning." },
  may_override: true,
  min_reason: 5,
};

const route = "/creative/versions/v1/correct";

describe("ComplianceReviewWindow", () => {
  const adapter = apiClient.defaults.adapter;
  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });
  afterEach(() => {
    apiClient.defaults.adapter = adapter;
    vi.restoreAllMocks();
  });

  it("sends the honest wording in place of the flagged one", async () => {
    const { sent } = server(doubt);
    open();
    const post = apiClient.post("/posts", { caption: "The best in Kenya", when: "now" });
    fireEvent.click(await screen.findByRole("button", { name: "Use the honest wording" }));
    await expect(post).resolves.toMatchObject({ status: 200 });
    expect(sent[1]).toEqual({ caption: "Fresh butter, made this morning.", when: "now" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("goes on with a reason, once it says something", async () => {
    const { sent } = server({ ...doubt, rewrite: {} });
    open();
    const approve = apiClient.post("/versions/1/approve");
    const go = await screen.findByRole("button", { name: "Go on with this reason" });
    expect(go).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Let my team correct it" })).toBeNull();
    fireEvent.change(screen.getByLabelText("If the words are right, say why"), { target: { value: " We won the award " } });
    fireEvent.click(go);
    await expect(approve).resolves.toMatchObject({ status: 200 });
    expect(sent[1]).toEqual({ override_reason: "We won the award" });
  });

  it("offers no way past what is never allowed, and hands the refusal back", async () => {
    const { sent } = server({
      status: "blocked",
      findings: [{ class: "banned", line: "headline", quote: "cures", reason: "Your brand settings list this as a claim you never make.", blocks: true }],
      rewrite: null,
      may_override: false,
    });
    open();
    const approve = apiClient.post("/versions/1/approve").catch((e: { response: { status: number } }) => e.response.status);
    expect(await screen.findByText("A claim you never make")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Go on with this reason" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Use the honest wording" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go back and edit" }));
    await expect(approve).resolves.toBe(409);
    expect(sent).toHaveLength(1);
  });

  it("has the team correct an ad and shows the corrected version", async () => {
    const good = vi.spyOn(toast, "success");
    const { urls } = server({ ...doubt, correct: route }, { id: "v2", brief_id: "b1", version_no: 2, kind: "poster" }, 202);
    const refreshed = open();
    const approve = apiClient.post("/versions/1/approve").catch((e: unknown) => apiErrorMessage(e, "Could not approve"));
    fireEvent.click(await screen.findByRole("button", { name: "Let my team correct it" }));
    await expect(approve).resolves.toBe("Nothing went out yet. Go on with the corrected version.");
    expect(urls[1]).toBe(`/api/v1${route}`);
    expect(good).toHaveBeenCalledWith("Your team corrected the words. Version 2 is ready in about a minute.");
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ["creative-brief", "b1"] });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("stays open when the team finds no honest wording", async () => {
    const bad = vi.spyOn(toast, "error");
    server({ ...doubt, correct: route }, { error: "Your team found no honest wording for this.", code: "conflict" }, 409);
    open();
    const approve = apiClient.post("/versions/1/approve").catch((e: { response: { status: number } }) => e.response.status);
    fireEvent.click(await screen.findByRole("button", { name: "Let my team correct it" }));
    await waitFor(() => expect(bad).toHaveBeenCalledWith("Your team found no honest wording for this."));
    fireEvent.click(screen.getByRole("button", { name: "Go back and edit" }));
    await expect(approve).resolves.toBe(409);
  });

  it("leaves the window it was opened from as it is", async () => {
    server(doubt);
    function Form() {
      const [shown, setShown] = useState(true);
      return (
        <Dialog open={shown} onOpenChange={setShown}>
          <DialogContent>
            <DialogTitle>Boost this video</DialogTitle>
            <input aria-label="Ad text" defaultValue="The best in Kenya" />
            <button onClick={() => void apiClient.post("/ads/boosts", { caption: "The best in Kenya" }).catch(() => undefined)}>Boost</button>
          </DialogContent>
        </Dialog>
      );
    }
    open(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Boost" }));
    const back = await screen.findByRole("button", { name: "Go back and edit" });
    fireEvent.pointerDown(back);
    fireEvent.click(back);
    await waitFor(() => expect(screen.queryByText("Please check these words first")).toBeNull());
    expect(screen.getByLabelText("Ad text")).toHaveValue("The best in Kenya");
  });
});

describe("CorrectionNote", () => {
  const version = (metadata: CreativeVersion["metadata"]) => ({ id: "v2", status: "ready", metadata }) as CreativeVersion;

  it("shows each corrected line before and after", () => {
    render(<CorrectionNote version={version({ correction: { of: "v1", changes: [{ line: "headline", before: "The best butter", after: "Fresh butter" }] } })} />);
    expect(screen.getByText("Your team corrected 1 line")).toBeInTheDocument();
    expect(screen.getByText("The best butter").tagName).toBe("DEL");
    expect(screen.getByText("Fresh butter")).toBeInTheDocument();
  });

  it("is not there for an ad nobody corrected", () => {
    const { container } = render(<CorrectionNote version={version({})} />);
    expect(container).toBeEmptyDOMElement();
  });
});
