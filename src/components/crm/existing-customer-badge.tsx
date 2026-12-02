import { BadgeCheck } from "lucide-react";
import { ToneBadge } from "@/components/ui-kit";

/** The metadata a booking by a known customer carries (marketflow-api contacts.Match). */
export interface ExistingCustomerMeta {
  existing_customer?: unknown;
  linked_tenant_slug?: unknown;
}

/** True when an existing customer booked (no new lead was made for them). */
export function isExistingCustomer(meta?: ExistingCustomerMeta | null): boolean {
  return meta?.existing_customer === true;
}

/** "Existing customer" with the business they own, when they are a tenant owner. */
export function ExistingCustomerBadge({ meta, className }: { meta?: ExistingCustomerMeta | null; className?: string }) {
  if (!isExistingCustomer(meta)) return null;
  const slug = typeof meta?.linked_tenant_slug === "string" ? meta.linked_tenant_slug : "";
  return (
    <ToneBadge tone="success" className={className}>
      <BadgeCheck aria-hidden /> Existing customer{slug ? ` · ${slug}` : ""}
    </ToneBadge>
  );
}
