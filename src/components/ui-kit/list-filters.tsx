"use client";

import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import type { DebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * The filter row above a ListTable, as the leads page lays it out: search, choice filters and a
 * date range that wrap on a phone, with Clear once any filter is set. The filters themselves run
 * on the server; these only hold the values.
 */
export function ListFilterBar({ children, active, onClear }: { children: ReactNode; active: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      {children}
      {active && (
        <Button variant="ghost" onClick={onClear}>
          <X />
          Clear
        </Button>
      )}
    </div>
  );
}

/** The search box, driven by shared-ui-lib's debounced search (Enter searches at once). */
export function ListSearchInput({ search, label, placeholder }: { search: DebouncedSearch; label: string; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={label} {...search.inputProps} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

/** A single-choice filter; an empty value means any. */
export function ListSelectFilter({
  options,
  value,
  onChange,
  placeholder,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="w-full sm:w-48">
      <SearchableCombobox options={options} value={value} onChange={(v: string) => onChange(v ?? "")} placeholder={placeholder} clearable />
    </div>
  );
}

/** From and to dates (YYYY-MM-DD); each limits the other. */
export function ListDateRange({
  from,
  to,
  onFrom,
  onTo,
  fromLabel = "From",
  toLabel = "To",
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  fromLabel?: string;
  toLabel?: string;
}) {
  return (
    <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
      <label className="text-xs font-medium text-muted-foreground">
        {fromLabel}
        <Input type="date" className="mt-1 sm:w-40" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} />
      </label>
      <label className="text-xs font-medium text-muted-foreground">
        {toLabel}
        <Input type="date" className="mt-1 sm:w-40" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} />
      </label>
    </div>
  );
}
