"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GbpLocationPicker } from "./gbp-location-picker";

/** "Choose location" on the Business Profile card; open at once after a connect that needs one. */
export function GbpLocationSection({ canManage, startOpen }: { canManage: boolean; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <div>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          Choose location
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Which location is this business?</p>
      <GbpLocationPicker canManage={canManage} onDone={() => setOpen(false)} />
    </div>
  );
}
