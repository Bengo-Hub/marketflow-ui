"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MultiSelectCombobox, SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import { MoneyInput } from "@bengo-hub/shared-ui-lib/payments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePublishAccounts } from "@/hooks/use-publishing";
import { useTenantCurrency } from "@/hooks/use-tenant-profile";
import { marketingOsApi, type Template } from "@/lib/api/marketing-os";
import { creativeApi, type Offering } from "@/lib/api/creative";
import { useOfferingSearch } from "@/hooks/use-creative";
import { offeringKey, offeringOption, offeringText } from "@/lib/studio/offering-match";
import { PLATFORM_LABEL } from "@/lib/api/publishing";
import { formatMoneyText } from "@/lib/money";
import { fieldLabel, fillTemplate, isMoneyField, templateFields } from "@/lib/templates/fill";
import { CapsuleTabs } from "@/components/ui-kit";
import {
  brandLanguage,
  DEFAULT_PERIOD,
  LANGUAGE_OPTIONS,
  languageText,
  PERIOD_OPTIONS,
  type AdLanguage,
} from "@/lib/templates/period-language";

/** The name part of an offer written "Name: description". */
export function offerName(o: string): string {
  const i = o.indexOf(":");
  return (i > 0 ? o.slice(0, i) : o).trim();
}

function offerDetail(o: string): string | undefined {
  const i = o.indexOf(":");
  return i > 0 ? o.slice(i + 1).trim() || undefined : undefined;
}

/**
 * Asks for a template's fields before it goes to the manager. The offering choices come from
 * the brand context and the platforms from the connected accounts; a budget or price takes the
 * shared money field in the tenant's currency and reaches the team as "KES 5,000"; anything
 * else is typed.
 * Use is enabled only once every field has a value, so a raw ${field} is never sent.
 */
export function TemplateFillDialog({
  template,
  onClose,
  onUse,
}: {
  template: Template | null;
  onClose: () => void;
  onUse: (text: string) => void;
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const fields = useMemo(() => (template ? templateFields(template.template) : []), [template]);
  const wantsOffering = fields.includes("offering");
  const wantsPlatforms = fields.includes("platforms");
  const wantsLanguage = fields.includes("language");
  const ctx = useQuery({
    queryKey: ["os-brand-context", orgSlug],
    queryFn: marketingOsApi.brandContext,
    enabled: !!template && (wantsOffering || wantsLanguage),
  });
  // The language defaults to the business's ad language (inherited: English + Swahili for a
  // Kenyan business) until the owner picks one here.
  const [pickedLanguage, setPickedLanguage] = useState<AdLanguage | null>(null);
  const language = pickedLanguage ?? brandLanguage(ctx.data?.ad_language);
  const accounts = usePublishAccounts(!!template && wantsPlatforms);
  const [values, setValues] = useState<Record<string, string>>({});
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [amounts, setAmounts] = useState<Record<string, number | null>>({});
  const currency = useTenantCurrency();

  // An offer reads "Name: description"; the list and the chosen value show the name, the
  // description stays as the option's second line (and the request still carries the whole text).
  // The offering choices are the live catalogue, the same list and search as the Studio's ad form
  // (owner, 2026-12-03: the brand context's offers were a stale copy and missed the kids courses).
  // The brand context's offers are kept as a fallback when the catalogue cannot be read.
  const catalogue = useOfferingSearch(!!template && wantsOffering ? "" : null);
  // Items found by typing (remote search), kept so a picked one becomes its words.
  const known = useRef(new Map<string, Offering>());
  const offerOptions = catalogue.isError || (catalogue.isSuccess && (catalogue.data ?? []).length === 0)
    ? (ctx.data?.offers ?? []).filter(Boolean).map((o) => ({ value: o, label: offerName(o), description: offerDetail(o) }))
    : (catalogue.data ?? []).map(offeringOption);
  // The request carries the item's words; a typed or fallback value is used as written.
  const offeringValue = (v: string) => {
    const o = (catalogue.data ?? []).find((x) => offeringKey(x) === v) ?? known.current.get(v);
    return o ? offeringText(o) : v;
  };
  const platformOptions = [...new Set((accounts.data ?? []).filter((a) => a.enabled && !a.needs_reconnect).map((a) => a.platform))].map(
    (p) => ({ value: PLATFORM_LABEL[p] ?? p, label: PLATFORM_LABEL[p] ?? p }),
  );

  const filled: Record<string, string> = { ...values };
  if (fields.includes("period") && !(values.period ?? "").trim()) filled.period = DEFAULT_PERIOD;
  if (wantsLanguage) filled.language = languageText(language);
  if (wantsPlatforms && platformOptions.length > 0) filled.platforms = platforms.join(" and ");
  for (const f of fields) {
    if (!isMoneyField(f)) continue;
    const v = amounts[f];
    filled[f] = v != null && v > 0 ? formatMoneyText(v, currency) : "";
  }
  const missing = fields.filter((f) => !(filled[f] ?? "").trim());
  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const close = () => {
    setValues({});
    setPlatforms([]);
    setAmounts({});
    setPickedLanguage(null);
    onClose();
  };

  return (
    <Dialog open={!!template} onOpenChange={(o) => !o && close()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{template?.title}</DialogTitle>
          <DialogDescription>Fill in the details and the brief goes to your marketing manager.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {fields.map((f) => (
            <div key={f} className="min-w-0 space-y-1.5" title={f === "offering" ? values.offering : undefined}>
              <Label>{fieldLabel(f)}</Label>
              {f === "offering" && (offerOptions.length > 0 || catalogue.isLoading) ? (
                <SearchableCombobox
                  options={offerOptions}
                  value={values.offering ?? ""}
                  valueLabel={values.offering ? offerName(values.offering) : undefined}
                  loading={catalogue.isLoading}
                  onChange={(v: string) => set("offering", offeringValue(v))}
                  onRemoteSearch={async (q: string) => {
                    const found = await creativeApi.offerings(q).catch(() => [] as Offering[]);
                    for (const o of found) known.current.set(offeringKey(o), o);
                    return found.map(offeringOption);
                  }}
                  onCreate={(text: string) => {
                    set("offering", text);
                    return { value: text, label: text };
                  }}
                  createLabel="Use"
                  placeholder="Choose what to promote"
                />
              ) : f === "period" ? (
                <SearchableCombobox
                  options={PERIOD_OPTIONS.map((p) => ({ value: p, label: p }))}
                  value={filled.period}
                  valueLabel={filled.period}
                  onChange={(v: string) => set("period", v)}
                  onCreate={(text: string) => {
                    set("period", text);
                    return { value: text, label: text };
                  }}
                  createLabel="Use"
                  placeholder="How long"
                />
              ) : f === "language" ? (
                <CapsuleTabs label="Language" options={LANGUAGE_OPTIONS} value={language} onChange={setPickedLanguage} />
              ) : isMoneyField(f) ? (
                <MoneyInput
                  currency={currency}
                  value={amounts[f] ?? null}
                  onChange={(v) => setAmounts((s) => ({ ...s, [f]: v }))}
                  min={1}
                  placeholder="5,000"
                  aria-label={`${fieldLabel(f)} in ${currency}`}
                />
              ) : f === "platforms" && platformOptions.length > 0 ? (
                <MultiSelectCombobox options={platformOptions} values={platforms} onChange={setPlatforms} placeholder="Choose the platforms" />
              ) : (
                <Input value={values[f] ?? ""} onChange={(e) => set(f, e.target.value)} aria-label={fieldLabel(f)} />
              )}
              {f === "platforms" && !accounts.isLoading && platformOptions.length === 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  No social account is connected yet, so type the platforms here.{" "}
                  <Link href={`/${orgSlug}/settings/integrations`} className="font-medium underline underline-offset-2">
                    Connect one in Settings, Integrations
                  </Link>{" "}
                  to choose from your own accounts.
                </p>
              )}
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={!template || missing.length > 0}
            onClick={() => {
              if (!template) return;
              onUse(fillTemplate(template.template, filled));
              close();
            }}
          >
            Use this
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
