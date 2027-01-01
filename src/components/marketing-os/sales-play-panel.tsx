"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, GlassPanel, ToneBadge } from "@/components/ui-kit";
import { apiError, marketingOsApi, type SalesCourier, type SalesPlay, type SalesProof } from "@/lib/api/marketing-os";

// Server limits (marketflow-api internal/platform/salesplay).
const MAX_DELIVERY = 600;
const MAX_COURIERS = 12;
const MAX_PROOF = 8;

type Row = SalesCourier & { townText: string };

const toRow = (c: SalesCourier): Row => ({ ...c, townText: (c.towns ?? []).join(", ") });
const toCourier = ({ townText, ...c }: Row): SalesCourier => ({ ...c, towns: townText.split(",").map((t) => t.trim()).filter(Boolean) });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What Vera tells a visitor before she closes: how the business delivers, what couriers usually
 * charge and true stories. A Forever business starts with a filled-in set; saving the same words
 * again keeps following it. Order fees stay with the delivery areas, which Logistics owns.
 */
export function SalesPlayPanel({ saved, inherited, orgSlug }: { saved: SalesPlay; inherited?: SalesPlay; orgSlug: string }) {
  const qc = useQueryClient();
  const [delivery, setDelivery] = useState(saved.delivery ?? "");
  const [couriers, setCouriers] = useState<Row[]>((saved.couriers ?? []).map(toRow));
  const [proof, setProof] = useState<SalesProof[]>(saved.proof ?? []);
  const save = useMutation({
    mutationFn: () => marketingOsApi.saveSettings({ sales_play: { delivery, couriers: couriers.map(toCourier), proof } }),
    onSuccess: (s) => {
      qc.setQueryData(["os-settings", orgSlug], s);
      toast.success("Saved. Vera uses this from her next reply.");
    },
    onError: (e) => toast.error(apiError(e, "Could not save this")),
  });
  const courier = (i: number, patch: Partial<Row>) => setCouriers((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const story = (i: number, patch: Partial<SalesProof>) => setProof((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const hasStandard = !!inherited && !!(inherited.delivery || inherited.couriers?.length || inherited.proof?.length);
  const standard = hasStandard && same({ delivery, couriers: couriers.map((c) => c.name + c.price), proof: proof.map((p) => p.text) }, { delivery: inherited!.delivery ?? "", couriers: (inherited!.couriers ?? []).map((c) => c.name + c.price), proof: (inherited!.proof ?? []).map((p) => p.text) });

  return (
    <GlassPanel
      title="What Vera sells with"
      description="Vera answers questions about delivery and how your business works from here, then brings the visitor to a short form or a call."
    >
      <div className="space-y-6">
        {hasStandard && (
          <div className="flex flex-wrap items-center gap-2">
            {standard ? (
              <ToneBadge tone="info">Standard for your type of business</ToneBadge>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDelivery(inherited!.delivery ?? "");
                  setCouriers((inherited!.couriers ?? []).map(toRow));
                  setProof(inherited!.proof ?? []);
                }}
              >
                Fill in the standard again
              </Button>
            )}
          </div>
        )}

        <Field
          label="How you deliver"
          htmlFor="sp-delivery"
          hint={`${delivery.length}/${MAX_DELIVERY}. Leave it empty when you do not deliver.`}
          error={delivery.length > MAX_DELIVERY ? `Keep it under ${MAX_DELIVERY} characters.` : undefined}
        >
          <Textarea id="sp-delivery" rows={4} value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="Yes, we deliver countrywide. In town a rider brings it the same day." />
        </Field>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Couriers and what they usually charge</legend>
          <p className="text-xs text-muted-foreground">
            Vera names the ones that reach the visitor&apos;s town, and says that the exact charge is confirmed before they pay. Leave the towns empty for a courier that goes everywhere.
          </p>
          {couriers.map((c, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input value={c.name} maxLength={80} onChange={(e) => courier(i, { name: e.target.value })} placeholder="Easy Coach" aria-label={`Courier ${i + 1} name`} />
                <Input value={c.price ?? ""} maxLength={80} onChange={(e) => courier(i, { price: e.target.value })} placeholder="about KES 300" aria-label={`Courier ${i + 1} usual charge`} />
              </div>
              <Input value={c.townText} onChange={(e) => courier(i, { townText: e.target.value })} placeholder="Kisumu, Kisii, Eldoret (empty: everywhere)" aria-label={`Courier ${i + 1} towns`} />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input className="min-w-0 flex-1" value={c.note ?? ""} maxLength={300} onChange={(e) => courier(i, { note: e.target.value })} placeholder="collected at its office in the town" aria-label={`Courier ${i + 1} note`} />
                <Button type="button" size="sm" variant="ghost" onClick={() => setCouriers((list) => list.filter((_, j) => j !== i))}>
                  <Trash2 /> Remove
                </Button>
              </div>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" disabled={couriers.length >= MAX_COURIERS} onClick={() => setCouriers((list) => [...list, { name: "", price: "", note: "", townText: "" }])}>
            <Plus /> Add a courier
          </Button>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Stories and proof Vera may tell</legend>
          <p className="text-xs text-muted-foreground">
            True ones only: a customer who agreed to be quoted, a trip you took, an award. Vera tells them with their source and adds nothing. She never tells anyone what they will earn.
          </p>
          {proof.map((p, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3">
              <Textarea rows={2} maxLength={300} value={p.text} onChange={(e) => story(i, { text: e.target.value })} placeholder="In June I travelled to our yearly rally with my husband, a trip I qualified for." aria-label={`Story ${i + 1}`} />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input className="min-w-0 flex-1" value={p.source ?? ""} maxLength={80} onChange={(e) => story(i, { source: e.target.value })} placeholder="Who says so" aria-label={`Story ${i + 1} source`} />
                <Input className="min-w-0 flex-1" type="url" inputMode="url" value={p.url ?? ""} maxLength={500} onChange={(e) => story(i, { url: e.target.value })} placeholder="https:// link, if there is one" aria-label={`Story ${i + 1} link`} />
                <Button type="button" size="sm" variant="ghost" onClick={() => setProof((list) => list.filter((_, j) => j !== i))}>
                  <Trash2 /> Remove
                </Button>
              </div>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" disabled={proof.length >= MAX_PROOF} onClick={() => setProof((list) => [...list, { text: "", source: "", url: "" }])}>
            <Plus /> Add a story
          </Button>
        </fieldset>

        <Button size="sm" disabled={save.isPending || delivery.length > MAX_DELIVERY} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
    </GlassPanel>
  );
}
