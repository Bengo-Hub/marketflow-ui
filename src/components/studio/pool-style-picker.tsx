"use client";

import { Field } from "@/components/ui-kit";
import type { PoolRemix } from "@/lib/api/asset-candidates";
import { cn } from "@/lib/utils";

/** The plain words a pool style is described by: its format and pacing. */
export function styleSummary(r: Pick<PoolRemix, "remix">): string {
  const parts = ["format", "pacing"].map((k) => r.remix[k]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
  return parts.join(", ");
}

/**
 * Ready styles from the business's resource pools (the shared Forever pool for FLP businesses, a
 * business's own pool): the one made for this product is ticked. Free, unlike a remix read from a
 * link. A link remix, when given, wins and this choice is not sent.
 */
export function PoolStylePicker({
  styles,
  value,
  onChange,
  disabled,
}: {
  styles: PoolRemix[];
  value: string;
  onChange: (id: string) => void;
  /** True while a link remix is set: it is the one followed. */
  disabled?: boolean;
}) {
  if (styles.length === 0) return null;
  const options = [{ id: "", name: "No ready style", label: "", detail: "The writer chooses the style", fits: false }].concat(
    styles.map((s) => ({ id: s.id, name: s.name, label: s.label, detail: styleSummary(s), fits: s.fits })),
  );
  return (
    <Field
      label="Follow a ready style"
      hint={disabled ? "Your remix link is followed instead." : "Free. Styles from your resource pool; the one made for this product is ticked."}
    >
      <div role="radiogroup" aria-label="Ready style" className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = value === o.id;
          return (
            <button
              key={o.id || "none"}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onChange(o.id)}
              className={cn(
                "rounded-xl border px-3 py-2 text-left text-sm transition",
                on ? "border-primary bg-primary/5" : "border-border hover:bg-muted",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <span className="block font-medium">{o.name}</span>
              <span className="block text-xs text-muted-foreground">
                {[o.label, o.fits ? "made for this product" : "", o.detail].filter(Boolean).join(" · ")}
              </span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}
