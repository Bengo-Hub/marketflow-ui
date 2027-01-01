import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProductFocus } from "./product-focus";

afterEach(cleanup);

const show = (product: Parameters<typeof ProductFocus>[0]["product"]) =>
  render(<ProductFocus product={product} business="Amani Aloe" tagline="" shopHref="https://shop.foreverliving.com/x" />);

describe("ProductFocus", () => {
  it("shows today's price, and says when the shop has run out", () => {
    show({ name: "Aloe Vera Gel", price_label: "KES 2,374", out_of_stock: true });
    expect(screen.getByText("KES 2,374")).toBeTruthy();
    expect(screen.getByText(/Out of stock in the shop today/)).toBeTruthy();
  });

  it("says nothing about stock or price it does not know", () => {
    show({ name: "Aloe Vera Gel" });
    expect(screen.queryByText(/KES/)).toBeNull();
    expect(screen.queryByText(/Out of stock/)).toBeNull();
  });
});
