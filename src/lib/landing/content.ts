import { APP_URL, PRICING_URL } from "@/lib/urls";

/**
 * Words and data the public home page shares between what it shows and what it tells search
 * engines (the FAQ is both the visible list and the FAQPage structured data), plus the settings of
 * the chat assistant it embeds. Every answer here is something MarketFlow does today, as written
 * in docs/guides/business-owner-guide.md; keep the two in step.
 */

export type Faq = { q: string; a: string };

export const FAQS: Faq[] = [
  {
    q: "Does anything get posted or paid for without me?",
    a: "An ad goes out when you press Post, Boost or Run ads, or approve it with one WhatsApp reply. A paid plan shows the budget for each platform, the days and the total before you confirm, and a plan over your spending cap cannot be confirmed. An Autopilot agent, if you set one up, follows the rules you give it, including a veto window and a monthly ad ceiling.",
  },
  {
    q: "Do I need my own ad accounts?",
    a: "Yes, for paid ads. MarketFlow creates the campaigns in your own Meta and Google Ads accounts and you pay the platforms directly. No ad platform lets an app add money for you, so the plan links you to the right billing page. M-Pesa works on a Meta ad account billed in KES.",
  },
  {
    q: "What does MarketFlow cost?",
    a: "MarketFlow comes with Codevertex PowerSuite and ERP plans, and the current prices are on the Codevertex pricing site. AI work such as videos, posters and chat replies uses prepaid credits, so you pay for what you run. A video step that fails is not charged.",
  },
  {
    q: "Does it work with WhatsApp?",
    a: "Yes. Leads can chat on your WhatsApp number and the assistant can answer them there, follow-ups go out on WhatsApp to people who agreed to it, and you can approve a finished ad and its budget with one WhatsApp reply.",
  },
  {
    q: "Is TikTok fully supported?",
    a: "Posting to TikTok works today. Until TikTok finishes its review of MarketFlow, posts go out as Only me to a private account, and paid TikTok campaigns come with step-by-step instructions for TikTok Ads Manager instead of being created for you.",
  },
  {
    q: "Can I keep my own website?",
    a: "Yes. The chat assistant goes on any website with one script tag, and your ads can send people to the ad's own lead page, your booking page or your website.",
  },
  {
    q: "Who sees my leads and conversations?",
    a: "Only the people in your workspace: each business sees only its own leads, deals and chats. How Codevertex handles personal data, Google data included, is set out in the Privacy Policy.",
  },
];

/** Escapes a JSON-LD payload for a script tag, as the Next.js JSON-LD guide recommends. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Structured data for the home page: what MarketFlow is (a web application by Codevertex Africa)
 * and the FAQ. No ratings, review counts or prices: the page has none it can back.
 */
export function homeStructuredData(faqs: Faq[] = FAQS) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "MarketFlow",
      url: APP_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description:
        "Marketing and CRM workspace: AI video ads and posters, posting to Facebook, Instagram, YouTube and TikTok, paid ads on Meta, Google and TikTok with budget checks, a chat assistant for WhatsApp and websites, follow-ups and a sales pipeline.",
      publisher: { "@type": "Organization", name: "Codevertex Africa", url: "https://codevertexafrica.com" },
      offers: { "@type": "Offer", url: PRICING_URL, description: "Included with Codevertex PowerSuite and ERP plans." },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
}

/**
 * The chat assistant on MarketFlow's own page: the codevertex tenant's assistant (the same one the
 * Codevertex website embeds), named Vera, with quick actions about MarketFlow. Format of the quick
 * actions: public/widget/README.md ("Label" asks Vera, "Label>https://..." opens a page).
 */
export const VERA_QUICK_ACTIONS = [
  "What can MarketFlow do for my business?",
  "How are the video ads made?",
  "Does it work with WhatsApp?",
  `See plans and prices>${PRICING_URL}`,
  "Report a problem",
];

export const VERA_ATTRIBUTES: Record<string, string> = {
  tenant: "codevertex",
  mode: "platform",
  businessType: "codevertex",
  widgetTitle: "Vera",
  // The greeting says who Vera speaks for here (the widget's platform default is Codevertex AI).
  brand: "MarketFlow",
  // The page shows the shared cookie notice: the greeting waits for the visitor's choice so it
  // never covers the notice on a phone.
  waitConsent: "true",
  subtitle: "MarketFlow by Codevertex",
  primaryColor: "#9100B0",
  accentColor: "#b800e0",
  whatsapp: "254743793901",
  quickActions: VERA_QUICK_ACTIONS.join("|"),
};
