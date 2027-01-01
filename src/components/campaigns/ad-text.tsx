"use client";

import { TriangleAlert } from "lucide-react";
import { CaptionField } from "@/components/ui-kit";
import { asksForOther, BUTTON_OPENS } from "@/lib/ads/goals";
import { AD_TEXT_LIMIT, type Objective } from "@/lib/api/ads";

/**
 * The text of a Meta ad, with what its button opens, and a warning when the text asks for something
 * else (owner, 1 January 2027: an ad that opens WhatsApp asked people to fill out a form).
 */
export function AdText({ id, goal, value, onChange }: { id: string; goal?: Objective; value: string; onChange: (text: string) => void }) {
  const warning = goal && asksForOther(goal, value);
  return (
    <div className="space-y-1.5">
      <CaptionField id={id} label="Ad text" hint={goal && BUTTON_OPENS[goal]} maxLength={AD_TEXT_LIMIT} value={value} onChange={onChange} />
      <p role="status" className="flex items-start gap-1.5 text-sm text-warning">
        {warning && (
          <>
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{warning}</span>
          </>
        )}
      </p>
    </div>
  );
}
