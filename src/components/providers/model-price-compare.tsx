"use client";

import { Button } from "@/components/ui/button";
import { useModelPrices } from "@/hooks/use-model-compare";
import { formatModelPrice, priceChange, type ModelPrice } from "@/lib/api/model-compare";
import { Undo2 } from "lucide-react";

/** One model field of a text provider: what is saved, what is picked and what the last switch replaced. */
export type ModelRow = { key: string; label: string; saved: string; picked: string; previous?: string };

/**
 * What each saved text model costs and, once another is picked, the two side by side. Nothing
 * changes until Update; after a switch the replaced model can be put back.
 */
export function ModelPriceCompare({ provider, rows, onPick }: { provider: string; rows: ModelRow[]; onPick: (key: string, model: string) => void }) {
  const pricesQ = useModelPrices(provider, rows.flatMap((r) => [r.saved, r.picked, r.previous ?? ""]));
  const prices = pricesQ.data ?? {};
  const shown = rows.filter((r) => r.saved);
  if (shown.length === 0) return null;
  const cost = (p?: ModelPrice) => (p ? formatModelPrice(p) : pricesQ.isLoading ? "reading the price…" : "price not known");

  return (
    <section aria-label="Model costs" className="mt-4 rounded-xl border border-border bg-muted/40 p-3 text-xs">
      <h4 className="text-sm font-semibold text-foreground">Model costs</h4>
      <ul className="mt-2 space-y-3">
        {shown.map((r) => {
          const changed = r.picked !== "" && r.picked !== r.saved;
          const from = prices[r.saved];
          const to = prices[r.picked];
          return (
            <li key={r.key} className="min-w-0">
              <p className="font-medium text-foreground">{r.label}</p>
              <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-muted-foreground">
                <dt>Now</dt>
                <dd>
                  <span className="break-all font-mono text-foreground">{r.saved}</span>, {cost(from)}
                </dd>
                {changed && (
                  <>
                    <dt>New</dt>
                    <dd>
                      <span className="break-all font-mono text-foreground">{r.picked}</span>, {cost(to)}
                      {from && to && <strong className="text-foreground"> ({priceChange(from, to)})</strong>}
                    </dd>
                  </>
                )}
              </dl>
              {changed ? (
                <p className="mt-1 text-muted-foreground">Press Update to switch, then Test to check that it answers.</p>
              ) : (
                r.previous &&
                r.previous !== r.saved && (
                  <Button type="button" size="xs" variant="ghost" className="mt-1" onClick={() => onPick(r.key, r.previous!)}>
                    <Undo2 aria-hidden /> Go back to {r.previous}
                  </Button>
                )
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
