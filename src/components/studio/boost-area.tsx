"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, X } from "lucide-react";
import { useDebouncedValue } from "@bengo-hub/shared-ui-lib/search";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { adsApi, type GeoCity } from "@/lib/api/ads";
import { DEFAULT_RADIUS_KM, radiusOptions, type RadiusLimits } from "@/lib/ads/radius";
import { apiErrorMessage } from "@/lib/api/errors";

export type BoostAreaMode = "near" | "country";

/** "Kisumu and 45 km around it" */
export function areaText(places: GeoCity[]): string {
  return places.map((c) => `${c.name} and ${c.radius_km ?? DEFAULT_RADIUS_KM} km around it`).join(", ");
}

/**
 * Where a boost shows (owner, 2026-12-28: the class ad that brought good leads ran in Kisumu and
 * 45 km around it, and the dialog no longer showed any area). It starts near the business's own
 * town; the owner can change the radius (25 to 65 km), add or remove places, or choose the whole
 * country. A town the ad platform could not be asked about is already typed in the search.
 */
export function BoostArea({
  accountId,
  country,
  mode,
  onMode,
  places,
  onPlaces,
  town,
  limits,
}: {
  accountId: string;
  /** Two-letter country the place search stays in. */
  country: string;
  mode: BoostAreaMode;
  onMode: (m: BoostAreaMode) => void;
  places: GeoCity[];
  onPlaces: (p: GeoCity[]) => void;
  /** The business's town from its profile or head office. */
  town?: string;
  limits?: RadiusLimits;
}) {
  // Nothing typed yet: search for the business's own town while no place is chosen.
  const [typed, setTerm] = useState<string | null>(null);
  const term = typed ?? (places.length === 0 ? (town ?? "") : "");
  const q = useDebouncedValue(term.trim(), 400);
  const found = useQuery({
    queryKey: ["boost-cities", accountId, country, q],
    queryFn: () => adsApi.cities(accountId, q, country),
    enabled: mode === "near" && !!accountId && q.length >= 2,
    staleTime: 300_000,
    retry: false,
  });
  // A distance chosen before the first place counts for it.
  const [picked, setPicked] = useState<number | null>(null);
  const radius = places[0]?.radius_km ?? picked ?? limits?.start ?? DEFAULT_RADIUS_KM;
  const add = (c: GeoCity) => {
    if (!places.some((x) => x.key === c.key)) onPlaces([...places, { ...c, radius_km: radius }]);
    setTerm("");
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Where it shows</p>
      <CapsuleTabs
        label="Where it shows"
        value={mode}
        onChange={onMode}
        options={[
          { value: "near" as const, label: "Near my places" },
          { value: "country" as const, label: "Whole country" },
        ]}
      />
      {mode === "near" && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          {places.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Places this ad shows in">
              {places.map((c) => (
                <li key={c.key} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-muted/40 pl-3 text-sm">
                  <MapPin className="size-3.5 text-primary" aria-hidden />
                  {c.name}
                  <button
                    type="button"
                    className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => onPlaces(places.filter((x) => x.key !== c.key))}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {town ? `Choose ${town} in the list below, or add another town your customers come from.` : "Add the town your customers come from."}
            </p>
          )}
          <Field label="How far around" htmlFor="boost-radius" hint="Wide enough for people to reach you, narrow enough that you do not pay for people who cannot.">
            <select
              id="boost-radius"
              className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
              value={radius}
              onChange={(e) => {
                const km = Number(e.target.value);
                setPicked(km);
                if (places.length) onPlaces(places.map((c) => ({ ...c, radius_km: km })));
              }}
            >
              {radiusOptions(limits, radius).map((n) => (
                <option key={n} value={n}>
                  {n} km
                </option>
              ))}
            </select>
          </Field>
          <Field label="Add a town or city" htmlFor="boost-city">
            <Input id="boost-city" value={term} placeholder="Kakamega" autoComplete="off" onChange={(e) => setTerm(e.target.value)} />
          </Field>
          {q.length >= 2 && (
            <div aria-live="polite">
              {found.isLoading && <p className="text-xs text-muted-foreground">Searching...</p>}
              {found.isError && <p className="text-xs text-destructive">{apiErrorMessage(found.error, "Could not search places")}</p>}
              {found.data?.length === 0 && <p className="text-xs text-muted-foreground">Meta knows no place with that name here.</p>}
              {!!found.data?.length && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {found.data.slice(0, 6).map((c) => (
                    <li key={c.key}>
                      <button type="button" className="min-h-11 w-full px-3 text-left text-sm hover:bg-muted/50" onClick={() => add(c)}>
                        {c.name}
                        {c.region ? <span className="text-muted-foreground">, {c.region}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
