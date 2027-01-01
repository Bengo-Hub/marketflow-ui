import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactMessageChoices } from "./contact-message-choices";

afterEach(cleanup);

describe("ContactMessageChoices", () => {
  it("says a customer who was never asked gets greetings only", () => {
    render(<ContactMessageChoices basis={{ email: "default", phone: "default" }} value={{}} onChange={() => {}} />);
    expect(screen.getByText(/Gets holiday and birthday greetings now/)).toBeTruthy();
    expect(screen.getAllByRole("switch").map((s) => s.getAttribute("aria-checked"))).toEqual(["false", "false", "false"]);
  });

  it("stops everything with one switch", () => {
    const onChange = vi.fn();
    const value = { subscribed_email: true, subscribed_sms: false };
    const { rerender } = render(<ContactMessageChoices basis={{ email: "agreed", phone: "default" }} value={value} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: /No messages at all/ }));
    expect(onChange).toHaveBeenCalledWith({ ...value, opted_out: true });
    rerender(<ContactMessageChoices basis={{ email: "agreed", phone: "default" }} value={{ ...value, opted_out: true }} onChange={onChange} />);
    expect(screen.getByRole("switch", { name: /Offers by email/ }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/No offers and no greetings/)).toBeTruthy();
  });

  it("does not offer to stop messages twice", () => {
    render(<ContactMessageChoices basis={{ email: "turned_off", phone: "turned_off" }} value={{}} onChange={() => {}} />);
    expect(screen.queryByRole("switch", { name: /No messages at all/ })).toBeNull();
    expect(screen.getByText(/asked for no messages/)).toBeTruthy();
  });
});
