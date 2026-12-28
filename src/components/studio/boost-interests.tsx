"use client";

import { X } from "lucide-react";
import type { AdInterest } from "@/lib/api/ads";

/**
 * The interests a boost's audience starts from (owner, 2026-12-28: audience signals prefilled in the
 * form). MarketFlow finds them for what this ad offers; Meta starts with these people and goes
 * further when it expects better results.
 */
export function BoostInterests({
  loading,
  found,
  value,
  onChange,
}: {
  loading: boolean;
  /** What MarketFlow found; null when it could not look now (the launch then looks again). */
  found: AdInterest[] | null;
  /** The owner's list; null keeps what was found. */
  value: AdInterest[] | null;
  onChange: (v: AdInterest[] | null) => void;
}) {
  const shown = value ?? found ?? [];
  return (
    <div className="space-y-2" aria-live="polite">
      <p className="text-sm font-medium">Interests to start from</p>
      {loading ? (
        <p className="text-xs text-muted-foreground">Finding the interests that fit this ad...</p>
      ) : shown.length > 0 ? (
        <>
          <ul className="flex flex-wrap gap-2" aria-label="Interests this ad starts from">
            {shown.map((i) => (
              <li key={i.id} className="inline-flex min-h-10 items-center rounded-full border border-border bg-muted/40 pl-3 text-sm">
                {i.name}
                <button
                  type="button"
                  className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={`Remove the interest ${i.name}`}
                  onClick={() => onChange(shown.filter((x) => x.id !== i.id))}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Meta starts with people who like these and goes further when it expects better results.</p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {value ? "No interests: Meta finds the people itself." : found ? "Meta lists no interest that fits this ad, so it finds the people itself." : "Not found yet. MarketFlow looks again when you launch."}
        </p>
      )}
      {value !== null && (
        <button type="button" className="min-h-10 text-xs underline" onClick={() => onChange(null)}>
          Put back what MarketFlow found
        </button>
      )}
    </div>
  );
}
