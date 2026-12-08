"use client";

import { GlassPanel } from "@/components/ui-kit";
import { type PresenceField, type PresenceProfile, sourceLabel } from "@/lib/api/presence";

const LINK_WORDS: Record<string, string> = {
  website: "Website",
  storefront: "Online shop",
  funnel: "Lead page",
  profile: "Profile page",
  booking: "Booking page",
  product: "Product page",
};

function Row({ label, field }: { label: string; field: PresenceField }) {
  return (
    <div className="grid gap-1 border-b border-border/60 py-2 last:border-0 sm:grid-cols-[10rem_1fr_auto] sm:items-start">
      <span className="text-sm font-medium">{label}</span>
      <span className="whitespace-pre-line break-words text-sm">{field.value || <span className="text-muted-foreground">Not set</span>}</span>
      <span className="text-xs text-muted-foreground">{sourceLabel(field.source)}</span>
    </div>
  );
}

/**
 * The presence profile's facts, each with where it comes from. Account details are changed in the
 * account (SSO), never here, so they stay one record.
 */
export function PresenceProfileCard({ p, accountUrl }: { p: PresenceProfile; accountUrl: string }) {
  return (
    <GlassPanel
      title="Your business everywhere"
      description="What every connected page and channel should show. Name, contacts and hours come from your account; change them there and they follow everywhere."
      actions={
        <a href={accountUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary hover:underline">
          Edit account details
        </a>
      }
    >
      <div className="px-5 pb-4 pt-2">
        <Row label="Name" field={p.name} />
        <Row label="Phone" field={p.phone} />
        <Row label="Email" field={p.email} />
        <Row label="WhatsApp" field={p.whatsapp} />
        <Row label="Address" field={p.address} />
        <Row label="Opening hours" field={{ ...p.hours, value: p.hours.value.split("; ").join("\n") }} />
        <Row label="Categories" field={{ value: p.categories.join(", "), source: p.categories_source }} />
        <Row label="Brand voice" field={p.voice} />
        <Row label="Google review link" field={p.review_url} />
        <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr_auto] sm:items-start">
          <span className="text-sm font-medium">Links</span>
          <ul className="space-y-1 text-sm">
            {p.links.length === 0 && <li className="text-muted-foreground">No website, shop, lead page or profile page yet</li>}
            {p.links.map((l) => (
              <li key={l.url} className="break-all">
                <span className="font-medium">{LINK_WORDS[l.kind] ?? l.kind}:</span> {l.url}
                {l.url === p.main_link.url && <span className="ml-2 text-xs text-primary">main link</span>}
              </li>
            ))}
            {p.booking.url && (
              <li className="break-all">
                <span className="font-medium">Booking page:</span> {p.booking.url}
              </li>
            )}
          </ul>
          <span className="text-xs text-muted-foreground">{sourceLabel("resolver")}</span>
        </div>
      </div>
    </GlassPanel>
  );
}
