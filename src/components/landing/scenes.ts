/**
 * Photo scenes for the home page, under public/images/landing/. Every screen in them is a
 * MarketFlow screen: the hero is the Codevertex website's MarketFlow scene
 * (codevertex-website public/images/products/marketflow-vera-scene.webp), and the device scenes
 * put this page's drawn MarketFlow screens on the owner's Canva device mockups in
 * hadia/resources (scripts/landing-scenes.py, the same method as hadia/brand/build/scenes.py).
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
  post: {
    src: `${dir}/post-plan-tablet.webp`,
    alt: "Hands holding a tablet with the MarketFlow posting plan for the week",
    width: 954,
    height: 720,
  },
  approve: {
    src: `${dir}/approve-whatsapp-phone.webp`,
    alt: "A hand holding a phone showing MarketFlow's WhatsApp message asking to post the video and run the ad plan",
    width: 840,
    height: 560,
  },
  results: {
    src: `${dir}/results-pipeline-laptop.webp`,
    alt: "A person at a laptop reviewing the MarketFlow sales pipeline and campaign results",
    width: 954,
    height: 1362,
  },
} satisfies Record<string, Scene>;
