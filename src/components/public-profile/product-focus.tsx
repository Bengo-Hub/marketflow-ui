import { MessageCircleQuestion, ShoppingBag } from "lucide-react";
import type { Offering } from "@/lib/api/public";
import { WhatsAppIcon } from "./whatsapp-icon";
import { safeUrl, whatsAppLink } from "./links";

/**
 * The top of a distributor's page opened on one product (?product=, the sitelinks under their ads):
 * what it is and how to order it, before anything about the business. shopHref is the product in the
 * distributor's own shop.
 */
export function ProductFocus({
  product,
  business,
  tagline,
  whatsapp,
  shopHref,
}: {
  product: Offering;
  business: string;
  tagline: string;
  whatsapp?: string;
  shopHref: string | null;
}) {
  const img = safeUrl(product.image_url);
  const wa = whatsAppLink(whatsapp, `Hi ${business}, I want to order ${product.name}.`);
  const meta = JSON.stringify({ item: product.flp_item_code ?? product.name });
  const price = product.price_label;
  const quiet = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/70 px-5 text-sm font-semibold hover:border-primary/50";
  const strong = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-dark";
  return (
    <>
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={product.name} className="mx-auto h-48 w-full max-w-xs object-contain sm:h-56" />
      )}
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{product.name}</h1>
      <p className="mt-1 text-base font-medium text-primary">
        From {business}
        {tagline && `, ${tagline}`}
      </p>
      {price && <p className="mt-2 text-lg font-semibold tabular">{price}</p>}
      {product.out_of_stock && <p className="mt-1 text-sm text-muted-foreground">Out of stock in the shop today. Ask when it is back.</p>}
      {product.description && <p className="mx-auto mt-3 max-w-prose text-[15px] leading-relaxed text-muted-foreground">{product.description}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" data-track="whatsapp_click" data-track-meta={meta} className={strong}>
            <WhatsAppIcon className="h-4 w-4" />
            Order on WhatsApp
          </a>
        )}
        {shopHref && (
          <a href={shopHref} target="_blank" rel="noreferrer" data-track="product_click" data-track-meta={meta} className={wa ? quiet : strong}>
            <ShoppingBag className="h-4 w-4" />
            Buy online
          </a>
        )}
        <a href="?tab=support#support" data-track="cta_click" data-track-meta='{"cta":"support"}' className={quiet}>
          <MessageCircleQuestion className="h-4 w-4 text-primary" />
          Ask a question
        </a>
      </div>
    </>
  );
}
