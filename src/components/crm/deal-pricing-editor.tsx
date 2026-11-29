"use client";

import { useRef } from "react";
import { Trash2 } from "lucide-react";
import { SearchableCombobox, type ComboboxOption } from "@bengo-hub/shared-ui-lib/combobox";
import { MoneyInput } from "@bengo-hub/shared-ui-lib/payments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field, ToneBadge } from "@/components/ui-kit";
import { usePriceOptions } from "@/hooks/use-deals";
import { dealsApi, type DealLineItem, type DealPricingMode, type PriceOption } from "@/lib/api/deals";
import { dealAmount, lineAmount, lineFromOption, manualLine, pricingNeedsQuote } from "@/lib/deal-pricing";
import { formatMoney } from "@/lib/money";

export interface DealPricingState {
  mode: DealPricingMode;
  lines: DealLineItem[];
  /** The typed amount of a custom quote. */
  custom: number | null;
}

const MODES = [
  { value: "linked", label: "From what you sell" },
  { value: "custom", label: "Custom quote" },
] as const;

const KIND_LABEL: Record<string, string> = {
  PLAN: "Plan",
  CREDIT_BUNDLE: "Credit bundle",
  CREDIT_TIER: "Credit plan",
  COURSE: "Course",
  SERVICE: "Service",
  PRODUCT: "Product",
  GOODS: "Product",
  RECIPE: "Menu item",
  PROMOTION: "Promotion",
};

const keyOf = (o: Pick<PriceOption, "source" | "source_id" | "tier">) => `${o.source}:${o.source_id}:${o.tier ?? ""}`;

function priceHint(o: PriceOption): string {
  if (o.unit_price != null) return formatMoney(o.unit_price, o.currency);
  if (o.catalog_price != null) return formatMoney(o.catalog_price, o.catalog_currency);
  return "No set price";
}

function optionOf(o: PriceOption): ComboboxOption {
  const kind = KIND_LABEL[o.kind] ?? o.kind;
  return {
    value: keyOf(o),
    label: o.name,
    hint: priceHint(o),
    description: [kind, o.tier, o.group].filter(Boolean).join(", "),
  };
}

/**
 * A deal's amount: lines linked to what the business already prices (inventory, website services
 * and courses, subscription plans, credit bundles), each editable for the package, tier, quantity
 * or negotiated rate with the catalogue price kept for reference, or a custom quote typed for
 * uncosted work. The API recomputes the same total on save.
 */
export function DealPricingEditor({ value, onChange, currency }: { value: DealPricingState; onChange: (v: DealPricingState) => void; currency: string }) {
  const options = usePriceOptions(currency);
  // Options found by a remote search, so a pick from them can be resolved.
  const known = useRef(new Map<string, PriceOption>());
  const { mode, lines, custom } = value;
  const amount = dealAmount(mode, lines, custom);
  const needsQuote = pricingNeedsQuote(mode, lines, custom);

  const setLine = (i: number, patch: Partial<DealLineItem>) => onChange({ ...value, lines: lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const addLine = (l: DealLineItem) => onChange({ ...value, mode: value.mode === "custom" && lines.length === 0 ? "linked" : value.mode, lines: [...lines, l] });

  return (
    <div className="space-y-3">
      <CapsuleTabs label="How this deal is priced" value={mode} onChange={(m) => onChange({ ...value, mode: m as DealPricingMode })} options={[...MODES]} />
      <Field
        label={mode === "linked" ? "Add what is being sold" : "Lines for reference (optional)"}
        hint={options.isError ? "Your catalogue can't be reached right now. Type a name to add a line and price it by hand." : "Products, services, courses, plans or credit bundles. Type a name to add work that has no set price."}
      >
        <SearchableCombobox
          options={(options.data ?? []).map(optionOf)}
          value=""
          loading={options.isLoading}
          onChange={(v) => {
            const o = (options.data ?? []).find((x) => keyOf(x) === v) ?? known.current.get(v);
            if (o) addLine(lineFromOption(o));
          }}
          onRemoteSearch={async (q, ctx) => {
            const found = await dealsApi.priceOptions(q, currency, ctx.signal).catch(() => []);
            for (const o of found) known.current.set(keyOf(o), o);
            return found.map(optionOf);
          }}
          onCreate={(text) => {
            if (text.trim()) addLine(manualLine(text));
          }}
          createLabel={'Add "{text}" with my own price'}
          placeholder="Search what you sell"
          searchPlaceholder="Search by name, plan or service"
          emptyText="Nothing found. Type the name to add it."
        />
      </Field>

      {lines.length > 0 && (
        <ul className="space-y-2">
          {lines.map((l, i) => {
            const total = lineAmount(l);
            const changed = l.catalog_price != null && l.unit_price != null && (l.catalog_currency ?? currency) === currency && l.unit_price !== l.catalog_price;
            return (
              <li key={`${l.source}:${l.source_id ?? l.name}:${i}`} className="rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{l.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.catalog_price != null ? `List price ${formatMoney(l.catalog_price, l.catalog_currency || currency)}` : l.source === "manual" ? "Custom line" : "No set price"}
                      {changed ? ", adjusted" : ""}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${l.name}`} onClick={() => onChange({ ...value, lines: lines.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Field label="Package or tier" className="col-span-2" htmlFor={`dl-tier-${i}`}>
                    <Input id={`dl-tier-${i}`} value={l.tier ?? ""} maxLength={80} placeholder="e.g. Growth, yearly" onChange={(e) => setLine(i, { tier: e.target.value })} />
                  </Field>
                  <Field label="Qty" htmlFor={`dl-qty-${i}`}>
                    <Input id={`dl-qty-${i}`} type="number" inputMode="decimal" min={0.01} step="any" value={l.quantity} onChange={(e) => setLine(i, { quantity: Math.max(Number(e.target.value) || 1, 0.01) })} />
                  </Field>
                  <Field label="Unit price" htmlFor={`dl-up-${i}`}>
                    <MoneyInput id={`dl-up-${i}`} currency={currency} min={0} value={l.unit_price} onChange={(v) => setLine(i, { unit_price: v })} />
                  </Field>
                </div>
                <p className="mt-1 text-right text-xs tabular text-muted-foreground">{total == null ? "Needs a price" : formatMoney(total, currency)}</p>
              </li>
            );
          })}
        </ul>
      )}

      {mode === "custom" && (
        <Field label="Quoted amount" htmlFor="dl-custom" hint="For work without a set price, such as software development or integrations.">
          <MoneyInput id="dl-custom" currency={currency} min={0} value={custom} onChange={(v) => onChange({ ...value, custom: v })} />
        </Field>
      )}

      <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
        <span className="text-sm font-medium">Deal amount</span>
        <span className="flex items-center gap-2">
          {needsQuote && <ToneBadge tone="warning">Needs a quote</ToneBadge>}
          <span className="font-display text-base font-semibold tabular">{formatMoney(amount, currency)}</span>
        </span>
      </div>
    </div>
  );
}
