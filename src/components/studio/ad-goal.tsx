"use client";

import { useId } from "react";
import type { Objective } from "@/lib/api/ads";
import { AD_GOALS } from "@/lib/ads/goals";
import { cn } from "@/lib/utils";

/**
 * The goal of a Meta ad as a box the owner sees: Boost, Run ads and Change goal use the same one.
 * note says why the form starts on another goal than Leads; termsURL is where the owner of the Page
 * accepts Meta's lead ads terms; whatsappURL is where the Page's WhatsApp number is linked, and
 * whatsappMissing says that Meta refused an ad because there is none.
 */
export function AdGoal({
  value,
  onChange,
  note,
  termsURL,
  whatsappURL,
  whatsappMissing,
  disabled,
}: {
  value: Objective;
  onChange: (goal: Objective) => void;
  note?: string;
  termsURL?: string;
  whatsappURL?: string;
  whatsappMissing?: boolean;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="space-y-2 rounded-lg border border-border p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">Goal of this ad</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {AD_GOALS.map((g) => (
          <label
            key={g.value}
            className={cn(
              "flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring",
              value === g.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/50",
            )}
          >
            <input
              type="radio"
              className="mt-1"
              name={name}
              value={g.value}
              checked={value === g.value}
              onChange={() => onChange(g.value)}
              aria-label={g.label}
              aria-describedby={`${name}-${g.value}`}
            />
            <span>
              <span className="font-medium">{g.label}</span>
              <span id={`${name}-${g.value}`} className="block text-xs text-muted-foreground">
                {g.what}
              </span>
            </span>
          </label>
        ))}
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {termsURL && (
        <p className="text-sm">
          <a href={termsURL} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
            Accept Meta&apos;s lead ads terms
          </a>{" "}
          <span className="text-muted-foreground">as the owner of the Page, then open this again.</span>
        </p>
      )}
      {whatsappURL && (value === "sales" || value === "whatsapp") && (
        <p className="text-sm">
          <span className={whatsappMissing ? "text-destructive" : "text-muted-foreground"}>
            {whatsappMissing
              ? "Facebook said your Page has no WhatsApp number linked, and refuses this goal until it has one."
              : "This goal needs a WhatsApp number linked to your Facebook Page."}
          </span>{" "}
          <a href={whatsappURL} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
            {whatsappMissing ? "Link WhatsApp" : "Check or link it"}
          </a>
        </p>
      )}
    </fieldset>
  );
}
