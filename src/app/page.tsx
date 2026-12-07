import type { Metadata } from "next";
import { AppCanvas } from "@/components/ui-kit";
import { SsoHandoff } from "@/components/landing/auth-actions";
import { SiteNav } from "@/components/landing/site-nav";
import { Hero } from "@/components/landing/hero";
import { Gap, Journey } from "@/components/landing/journey";
import { Audiences, Closing, Faq, GoogleData, SiteFooter, StickyCta } from "@/components/landing/sections";
import { Pricing } from "@/components/landing/pricing";
import { VeraLoader } from "@/components/landing/vera";
import { homeStructuredData } from "@/lib/landing/content";
import { jsonLdScript } from "@/lib/seo";
import { APP_URL } from "@/lib/urls";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "MarketFlow: make the ad, post it, answer every lead",
  description:
    "MarketFlow writes and makes your video ads, posts them to Facebook, Instagram, YouTube and TikTok at the best times, runs paid ads within your cap, and answers every enquiry on WhatsApp and your website. By Codevertex Africa.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "MarketFlow: make the ad, post it, answer every lead",
    description: "Video ads, posting, paid ads with your approval, a chat assistant for WhatsApp and your website, follow-ups and a sales pipeline in one workspace.",
    images: [{ url: "/images/landing/hero-workspace-vera.webp", width: 2000, height: 1250 }],
  },
};

/**
 * The public home page, and the homepage Google sees for Ads and OAuth verification: it stays
 * reachable without signing in, keeps "How MarketFlow uses your Google data" with the Limited Use
 * sentence, and links the Privacy Policy and Terms in the footer. A signed-in visitor stays here
 * too; the header offers their workspace.
 *
 * The page tells one story: where sales leak (Gap), then one ad's path to a paid order in six
 * chapters (Journey), each ending on the question the next answers; then who it is for, Google
 * data, pricing, questions and the last call to action. Vera, the assistant, loads once the
 * browser is idle and every "Ask Vera" button opens her.
 */
export default function LandingPage() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeStructuredData()) }} />
      <AppCanvas />
      <SiteNav />
      <main id="main" className="flex-1">
        <Hero />
        <div>
          <Gap />
          <Journey />
          <Audiences />
          <GoogleData />
          <Pricing />
          <Faq />
          <Closing />
          <StickyCta />
        </div>
      </main>
      <SiteFooter />
      <VeraLoader />
      <SsoHandoff />
    </div>
  );
}
