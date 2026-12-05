import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UploadPostQuote } from "@/lib/api/publishing";

const uploadQuote = vi.fn<() => Promise<UploadPostQuote>>();
const startUpload = vi.fn();

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-billing", () => ({ useCredits: () => ({ data: [], isLoading: false }) }));
vi.mock("@/lib/api/publishing", () => ({ publishingApi: { uploadQuote: () => uploadQuote() } }));
vi.mock("@/lib/api/studio-extras", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/studio-extras")>()),
  studioExtrasApi: { startUpload: (...a: unknown[]) => startUpload(...a), completeUpload: vi.fn() },
}));

import { UploadVideoForm } from "./upload-video-form";

const quote = (q: Partial<UploadPostQuote>): UploadPostQuote => ({
  credits_per_platform: 1, included: false, platforms: [], credits: 0, balance: 5, enough: true, upgrade_path: "/settings/billing", ...q,
});

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UploadVideoForm onDone={() => {}} />
    </QueryClientProvider>,
  );
}

const pick = (file: File) => fireEvent.change(screen.getByLabelText("Video or poster"), { target: { files: [file] } });

beforeEach(() => {
  uploadQuote.mockReset();
  startUpload.mockReset();
});
// This project runs vitest without globals, so Testing Library cannot unmount on its own.
afterEach(cleanup);

describe("UploadVideoForm", () => {
  it("takes a video or a poster picture", () => {
    uploadQuote.mockResolvedValue(quote({}));
    open();
    const accept = (screen.getByLabelText("Video or poster") as HTMLInputElement).accept;
    expect(accept).toContain("video/*");
    expect(accept).toContain("image/jpeg");
    expect(accept).toContain("image/png");
  });

  it("says what posting costs before anything is sent", async () => {
    uploadQuote.mockResolvedValue(quote({}));
    open();
    expect(await screen.findByTestId("upload-price")).toHaveTextContent("1 AI credit for each platform");
    expect(screen.queryByText("Buy AI credits")).toBeNull();
  });

  it("says posting is included on a plan that has it", async () => {
    uploadQuote.mockResolvedValue(quote({ included: true }));
    open();
    expect(await screen.findByTestId("upload-price")).toHaveTextContent("included in your plan");
  });

  it("shows the Buy AI credits button when credits are low", async () => {
    uploadQuote.mockResolvedValue(quote({ balance: 0 }));
    open();
    expect(await screen.findByText("Buy AI credits")).toBeInTheDocument();
  });

  it("refuses a picture that is too big or of another type with a plain next step", async () => {
    uploadQuote.mockResolvedValue(quote({}));
    open();
    pick(new File([new Uint8Array(6 * 1024 * 1024)], "big.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Save it smaller");
    pick(new File(["gif"], "a.gif", { type: "image/gif" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("JPEG, PNG or WebP"));
    pick(new File(["doc"], "a.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Choose a video, or a poster picture"));
    expect(startUpload).not.toHaveBeenCalled();
  });
});
