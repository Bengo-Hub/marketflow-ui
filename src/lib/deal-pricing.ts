import type { Deal, DealLineItem, DealPricingMode, PriceOption } from "@/lib/api/deals";

/**
 * The deal form's pricing, mirroring marketflow-api deals/pricing.go so the form shows the total
 * the API will save: linked lines sum unit price times quantity; a custom quote is typed.
 */

const round2 = (v: number) => Math.round(v * 100) / 100;

/** A line's total, or null while it has no price. */
export function lineAmount(l: Pick<DealLineItem, "unit_price" | "quantity">): number | null {
  if (l.unit_price == null) return null;
  return round2(l.unit_price * (l.quantity > 0 ? l.quantity : 1));
}

/** The sum of the priced lines. */
export function linesTotal(lines: DealLineItem[]): number {
  return round2(lines.reduce((s, l) => s + (lineAmount(l) ?? 0), 0));
}

/** The value the API will save for this pricing. */
export function dealAmount(mode: DealPricingMode, lines: DealLineItem[], custom: number | null): number | null {
  if (mode === "linked" && lines.length > 0) return linesTotal(lines);
  return custom;
}

/** True when there is no amount yet, or a linked line still needs a price. */
export function pricingNeedsQuote(mode: DealPricingMode, lines: DealLineItem[], custom: number | null): boolean {
  if (mode === "linked" && lines.length > 0) return lines.some((l) => l.unit_price == null) || linesTotal(lines) === 0;
  return custom == null || custom <= 0;
}

/** A deal still to be quoted: flagged by the API, or (older deals) no value at all. */
export function dealNeedsQuote(d: Pick<Deal, "value" | "metadata">): boolean {
  if (typeof d.metadata?.needs_quote === "boolean") return d.metadata.needs_quote;
  return d.value == null || d.value <= 0;
}

/** A catalogue option as a deal line of one, at its price in the deal currency. */
export function lineFromOption(o: PriceOption): DealLineItem {
  return {
    source: o.source,
    source_id: o.source_id,
    kind: o.kind,
    name: o.name,
    tier: o.tier || undefined,
    quantity: 1,
    unit_price: o.unit_price,
    catalog_price: o.catalog_price,
    catalog_currency: o.catalog_currency,
  };
}

/** A typed line that is not in any catalogue (custom work). */
export function manualLine(name: string): DealLineItem {
  return { source: "manual", name: name.trim(), quantity: 1, unit_price: null };
}

/** The pricing a deal starts its form with. */
export function pricingOf(d?: Pick<Deal, "value" | "metadata"> | null): { mode: DealPricingMode; lines: DealLineItem[]; custom: number | null } {
  const lines = Array.isArray(d?.metadata?.line_items) ? d!.metadata!.line_items! : [];
  const mode: DealPricingMode = d?.metadata?.pricing === "custom" || lines.length === 0 ? "custom" : "linked";
  return { mode, lines, custom: d?.value ?? null };
}
