import { normalizeHex, DEFAULT_BRAND_COLOR } from "@/lib/brand";
import { AI_API_URL } from "@/lib/urls";

/**
 * The assistant on a business's page wears that business's name alone (owner, 2026-12-03: no
 * "AI" after it), for example "Urban Loft"; "Vera" stays on Codevertex's own sites, also without
 * "AI". A long name keeps its first words.
 */
export function assistantName(business?: string): string {
  const name = (business ?? "").replace(/\s+/g, " ").trim();
  if (!name) return "Vera";
  const short = name.length > 24 ? name.slice(0, 24).replace(/\s+\S*$/, "") || name.slice(0, 24) : name;
  return short;
}

/**
 * The tenant's chat assistant (public/widget/chat.js) in public mode: it answers from the
 * business's own knowledge base and books calls through marketflow-ai's booking tools. Used on
 * the /p and /f pages. Any element with data-vera-open opens it.
 */
export function TenantAssistant({
  slug,
  name,
  color,
  logo,
  isFLP,
  whatsapp,
  email,
  quickActions,
}: {
  slug: string;
  name: string;
  color?: string | null;
  logo?: string | null;
  isFLP: boolean;
  /** The business's WhatsApp number, any format; only digits reach the widget. */
  whatsapp?: string | null;
  email?: string | null;
  /** "Label|Label>#anchor" quick actions; Forever pages use the widget's own list. */
  quickActions?: string;
}) {
  return (
    <script
      async
      src="/widget/chat.js"
      data-tenant={slug}
      data-api-url={AI_API_URL}
      data-mode="tenant"
      data-widget-title={assistantName(name)}
      data-primary-color={normalizeHex(color) ?? DEFAULT_BRAND_COLOR}
      // Only Forever pages name a persona; for any other business marketflow-ai uses the
      // business type the tenant chose (the MarketFlow CRM persona is for MarketFlow's own site).
      data-business-type={isFLP ? "flp" : undefined}
      data-persona={isFLP ? "flp-fbo" : undefined}
      data-quick-actions={isFLP ? undefined : quickActions}
      data-subtitle={name}
      data-logo-url={logo?.startsWith("https://") ? logo : undefined}
      data-whatsapp={whatsapp ? whatsapp.replace(/\D/g, "") || undefined : undefined}
      data-email={email ?? undefined}
    />
  );
}
