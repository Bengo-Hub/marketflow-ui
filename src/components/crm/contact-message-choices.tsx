"use client";

import { Switch } from "@/components/ui/switch";
import type { Contact, ContactUpdate } from "@/lib/api/contacts";

type Choices = Pick<ContactUpdate, "subscribed_email" | "subscribed_sms" | "opted_out">;

const row = "flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm";

/**
 * What the business may send this person (owner, 1 January 2027). Customers get holiday and birthday
 * greetings until they say no; news and offers need their yes, so those switches start off. Once a
 * person has said no to everything, only offers they ask for again switch messages back on.
 */
export function ContactMessageChoices({ basis, value, onChange }: {
  basis: Contact["marketing_basis"];
  value: Choices;
  onChange: (v: Choices) => void;
}) {
  const saidNo = basis?.email === "turned_off" && basis?.phone === "turned_off";
  const greetingsOnly = basis?.email === "default" || basis?.phone === "default";
  const stopped = !!value.opted_out;
  const hint = stopped
    ? "No offers and no greetings. Receipts and order updates still go out."
    : saidNo
      ? "This person asked for no messages. Switch offers on only if they ask for them again."
      : greetingsOnly
        ? "Gets holiday and birthday greetings now. Switch offers on only after this person says yes."
        : "Switch offers on only after this person says yes.";
  return (
    <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="mb-1.5 text-sm font-medium">News and offers</legend>
      <label className={row}>
        Offers by email
        <Switch checked={!stopped && !!value.subscribed_email} disabled={stopped} onCheckedChange={(v) => onChange({ ...value, subscribed_email: v })} />
      </label>
      <label className={row}>
        Offers by SMS and WhatsApp
        <Switch checked={!stopped && !!value.subscribed_sms} disabled={stopped} onCheckedChange={(v) => onChange({ ...value, subscribed_sms: v })} />
      </label>
      {!saidNo && (
        <label className={`${row} sm:col-span-2`}>
          No messages at all
          <Switch checked={stopped} onCheckedChange={(v) => onChange({ ...value, opted_out: v })} />
        </label>
      )}
      <p className="text-xs text-muted-foreground sm:col-span-2" aria-live="polite">{hint}</p>
    </fieldset>
  );
}
