/**
 * Photo scenes for the home page, under public/images/landing/. The hero is the Codevertex
 * website's MarketFlow scene (codevertex-website public/images/products/marketflow-vera-scene.webp).
 * The chapters show drawn MarketFlow screens only (owner 2026-12-01), no device photos.
 * A changed picture gets a new file name (cache safety).
 */
export interface Scene {
  src: string;
  alt: string;
  width: number;
  height: number;
}

const dir = "/images/landing";

export const SCENES = {
  hero: {
    src: `${dir}/hero-workspace-vera.webp`,
    alt: "A tablet showing a MarketFlow follow-up sequence that turns WhatsApp, website chat and Facebook ad enquiries into booked demos, beside a phone where Vera answers a shop owner's question",
    width: 2000,
    height: 1250,
  },
} satisfies Record<string, Scene>;
