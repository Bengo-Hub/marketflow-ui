import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { ComplianceReviewWindow } from "./review-window";

/** The server: refuses the first words with these details, takes what comes next. */
function server(details: Record<string, unknown>) {
  const sent: Record<string, unknown>[] = [];
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    sent.push(config.data ? JSON.parse(config.data as string) : {});
    const refuse = sent.length === 1;
    const response = {
      data: refuse ? { error: '"best in Kenya": There is no proof for this.', code: "compliance_review", details } : { ok: true },
      status: refuse ? 409 : 200,
      statusText: "",
      headers: {},
      config,
    };
    if (refuse) throw Object.assign(new Error("409"), { config, response, isAxiosError: true });
    return response;
  };
  return sent;
}

const doubt = {
  status: "quality",
  findings: [{ class: "proof", line: "caption", quote: "best in Kenya", reason: "There is no proof for this.", fix: "Say what makes it good.", blocks: false }],
  rewrite: { caption: "Fresh butter, made this morning." },
  may_override: true,
  min_reason: 5,
};

describe("ComplianceReviewWindow", () => {
  const adapter = apiClient.defaults.adapter;
  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });
  afterEach(() => {
    apiClient.defaults.adapter = adapter;
  });

  it("sends the honest wording in place of the flagged one", async () => {
    const sent = server(doubt);
    render(<ComplianceReviewWindow />);
    const post = apiClient.post("/posts", { caption: "The best in Kenya", when: "now" });
    fireEvent.click(await screen.findByRole("button", { name: "Use the honest wording" }));
    await expect(post).resolves.toMatchObject({ status: 200 });
    expect(sent[1]).toEqual({ caption: "Fresh butter, made this morning.", when: "now" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("goes on with a reason, once it says something", async () => {
    const sent = server({ ...doubt, rewrite: {} });
    render(<ComplianceReviewWindow />);
    const approve = apiClient.post("/versions/1/approve");
    const go = await screen.findByRole("button", { name: "Go on with this reason" });
    expect(go).toBeDisabled();
    fireEvent.change(screen.getByLabelText("If the words are right, say why"), { target: { value: " We won the award " } });
    fireEvent.click(go);
    await expect(approve).resolves.toMatchObject({ status: 200 });
    expect(sent[1]).toEqual({ override_reason: "We won the award" });
  });

  it("offers no way past what is never allowed, and hands the refusal back", async () => {
    const sent = server({
      status: "blocked",
      findings: [{ class: "banned", line: "headline", quote: "cures", reason: "Your brand settings list this as a claim you never make.", blocks: true }],
      rewrite: null,
      may_override: false,
    });
    render(<ComplianceReviewWindow />);
    const approve = apiClient.post("/versions/1/approve").catch((e: { response: { status: number } }) => e.response.status);
    expect(await screen.findByText("A claim you never make")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Go on with this reason" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Use the honest wording" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go back and edit" }));
    await expect(approve).resolves.toBe(409);
    expect(sent).toHaveLength(1);
  });

  it("leaves the window it was opened from as it is", async () => {
    server(doubt);
    function Form() {
      const [open, setOpen] = useState(true);
      return (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Boost this video</DialogTitle>
            <input aria-label="Ad text" defaultValue="The best in Kenya" />
            <button onClick={() => void apiClient.post("/ads/boosts", { caption: "The best in Kenya" }).catch(() => undefined)}>Boost</button>
          </DialogContent>
        </Dialog>
      );
    }
    render(
      <>
        <ComplianceReviewWindow />
        <Form />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Boost" }));
    const back = await screen.findByRole("button", { name: "Go back and edit" });
    fireEvent.pointerDown(back);
    fireEvent.click(back);
    await waitFor(() => expect(screen.queryByText("Please check these words first")).toBeNull());
    expect(screen.getByLabelText("Ad text")).toHaveValue("The best in Kenya");
  });
});
