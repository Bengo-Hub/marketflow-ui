/**
 * The platform owner viewing a tenant (owner, 2026-12-05): picking a tenant in the top nav opens
 * every tenant page as that tenant, and the page they were on stays the same. Platform pages
 * (/platform/*) keep the platform owner's own data whatever tenant is picked.
 *
 * Tenant pages already name the tenant by the URL slug. Services that need the tenant's id
 * (subscriptions-api for billing, usage and credits) get it from here: the switcher keeps the
 * picked tenant's slug and id, and the id is sent only while the URL is that tenant's.
 */

const KEY = "mf_view_tenant";

export interface ViewTenant {
  slug: string;
  id: string;
}

/** Remembers the tenant the platform owner picked. */
export function rememberViewTenant(t: ViewTenant) {
  try {
    if (t.slug && t.id) localStorage.setItem(KEY, JSON.stringify({ slug: t.slug, id: t.id }));
  } catch {
    // storage off: services resolve the tenant from the slug
  }
}

/** The picked tenant's id when the page is that tenant's, else "". */
export function viewTenantId(urlSlug: string | undefined): string {
  if (!urlSlug) return "";
  try {
    const t = JSON.parse(localStorage.getItem(KEY) || "null") as ViewTenant | null;
    return t && t.slug === urlSlug && typeof t.id === "string" ? t.id : "";
  } catch {
    return "";
  }
}

/**
 * The same page for another tenant: /old/leads/42 becomes /new/leads (a record of one tenant
 * is not another's), and a platform page opens the tenant's dashboard.
 */
export function tenantPathFor(pathname: string, newSlug: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 2 || parts[0] === "platform") return `/${newSlug}/dashboard`;
  const section = parts.slice(1, 3).filter((p) => !/^[0-9a-f-]{8,}$/i.test(p) && !/^\d+$/.test(p));
  return `/${newSlug}/${section.join("/") || "dashboard"}`;
}
