import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPublicLead } from "@/lib/api/public";
import { FunnelForm } from "./funnel-form";

vi.mock("@/lib/api/public", () => ({ createPublicLead: vi.fn() }));

const send = vi.mocked(createPublicLead);

function open() {
  render(
    <FunnelForm
      tenantSlug="demo-aloe"
      funnelSlug="aloe-gel"
      title="Ask about Aloe Vera Gel"
      ctaText="Contact me"
      businessName="Demo Aloe"
      prominent
      // A form made before email and phone were both asked for.
      fields={[{ key: "first_name", label: "Your name", required: true }]}
    />,
  );
}

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("FunnelForm", () => {
  afterEach(() => {
    cleanup();
    send.mockReset();
  });

  it("sends the visitor's details as a lead of this page and thanks them", async () => {
    send.mockResolvedValue(undefined);
    open();
    type(/your name/i, "Test Visitor");
    type(/email/i, "visitor@example.com");
    type(/phone/i, "0712 345 678");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/By sending, you agree that Demo Aloe may contact you/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Contact me" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Demo Aloe will be in touch"));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      "demo-aloe",
      expect.objectContaining({
        first_name: "Test Visitor",
        email: "visitor@example.com",
        phone: "0712 345 678",
        source: "funnel",
        funnel_slug: "aloe-gel",
        whatsapp_consent: true,
        whatsapp_preselected: true,
      }),
    );
  });

  it("sends an unticked WhatsApp box as a no", async () => {
    send.mockResolvedValue(undefined);
    open();
    type(/your name/i, "Test Visitor");
    type(/email/i, "visitor@example.com");
    type(/phone/i, "0712 345 678");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Contact me" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send).toHaveBeenCalledWith("demo-aloe", expect.objectContaining({ whatsapp_consent: false, whatsapp_preselected: true }));
  });

  it("says what is missing and sends nothing", () => {
    open();
    type(/your name/i, "Test Visitor");
    type(/phone/i, "0712 345 678");
    fireEvent.submit(screen.getByRole("button", { name: "Contact me" }).closest("form")!);
    expect(screen.getByRole("alert").textContent).toBe("Enter your email address.");
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the details on screen when sending fails, so they can be sent again", async () => {
    send.mockRejectedValue(new Error("Could not send your details. Try again."));
    open();
    type(/your name/i, "Test Visitor");
    type(/email/i, "visitor@example.com");
    type(/phone/i, "0712 345 678");
    fireEvent.click(screen.getByRole("button", { name: "Contact me" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Try again"));
    expect((screen.getByLabelText(/email/i) as HTMLInputElement).value).toBe("visitor@example.com");
  });
});
