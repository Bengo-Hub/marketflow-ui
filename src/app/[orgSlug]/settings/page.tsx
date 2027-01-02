"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  BellRing, CalendarClock, ChevronRight, CreditCard, FileChartColumn, Filter, Gauge, Globe, Handshake, ListChecks, Megaphone, Palette, PlugZap, Quote, Rocket, ScrollText, Search, Settings, ShieldCheck, SlidersHorizontal, UserCircle, UsersRound, Workflow,
  type LucideIcon,
} from "lucide-react";
import { SettingSources } from "@/components/layout/setting-sources";
import { PageHeader, ToneBadge } from "@/components/ui-kit";
import { useChecklist } from "@/hooks/use-onboarding";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { filterByBusinessType } from "@/lib/access/business-type-nav";
import { filterNavGroups } from "@/lib/access/role-access";
import { useNavAccess } from "@/hooks/use-access";

type Tile = { href: string; title: string; desc: string; icon: LucideIcon; businessType?: string };

const GROUPS: { title: string; tiles: Tile[] }[] = [
  {
    title: "Your business",
    tiles: [
      { href: "/onboarding", title: "Setup guide", desc: "The steps that get MarketFlow working from your own data.", icon: Rocket },
      { href: "/settings/profile", title: "Your public page", desc: "What visitors see: your story, products, contacts and booking.", icon: UserCircle },
      { href: "/settings/marketing-context", title: "About your business", desc: "Who you sell to, what you sell and how you sound.", icon: Palette },
      { href: "/settings/presence", title: "Social media profiles", desc: "One profile and bio on Facebook, YouTube, Google, Instagram and TikTok, kept in step.", icon: Globe },
      { href: "/settings/testimonials", title: "Customer stories", desc: "What happy customers say, shown on your public page.", icon: Quote },
      { href: "/settings/search", title: "Search and Google profile", desc: "What people search before they find you, your Business Profile and your Google reviews.", icon: Search },
      {
        href: "/settings/ppb-approvals",
        title: "PPB approvals",
        desc: "The Pharmacy and Poisons Board approval reference of each medicine you advertise.",
        icon: ShieldCheck,
        businessType: "pharmacy",
      },
    ],
  },
  {
    title: "People and tools",
    tiles: [
      { href: "/settings/team", title: "Staff", desc: "Who can sign in to MarketFlow and what they can do.", icon: UsersRound },
      { href: "/settings/agents", title: "Helpers", desc: "Small jobs done for you on demand, when a lead arrives or on a schedule.", icon: Workflow },
      { href: "/settings/sales-follow-up", title: "Sales follow-up", desc: "How your assistant answers leads on WhatsApp, and when you take over.", icon: Handshake },
      { href: "/settings/booking", title: "Booking", desc: "When customers can book a call with you, for what, and how long each call is.", icon: CalendarClock },
      { href: "/settings/lead-response", title: "Lead response", desc: "The automatic follow-up to new leads, and reminders for leads nobody has contacted yet.", icon: BellRing },
      { href: "/settings/lead-scoring", title: "Lead scoring", desc: "How each new lead is scored from 0 to 100, so the warmest ones come first.", icon: Gauge },
      { href: "/settings/ads-setup", title: "Ads setup", desc: "What each ad account still needs, with one-tap fixes, and what Google, Meta and TikTok may do on their own.", icon: ListChecks },
      { href: "/settings/run-ads", title: "Run ads", desc: "What a new ad plan starts with: platforms, daily budgets, days and a total cap.", icon: Megaphone },
      { href: "/settings/lead-filter", title: "Lead filter", desc: "Messages that are not leads: attachment and job requests, and businesses selling to you.", icon: Filter },
      { href: "/settings/reports", title: "Reports and emails", desc: "Your weekly report, campaign return and the line that closes your emails.", icon: FileChartColumn },
      { href: "/settings/integrations", title: "Connected accounts", desc: "Your Facebook page, WhatsApp, ad accounts and calendar.", icon: PlugZap },
      { href: "/settings/custom-fields", title: "Extra details", desc: "More things to note down about leads and contacts, such as a birthday or a size.", icon: SlidersHorizontal },
      { href: "/settings/consent-check", title: "Consent check", desc: "Ask contacts with no record of their consent whether they want to keep hearing from you.", icon: ShieldCheck },
    ],
  },
  {
    title: "Account",
    tiles: [
      { href: "/settings/billing", title: "Plan and credits", desc: "Your plan, what is left of your AI, WhatsApp and SMS credits, and your payments.", icon: CreditCard },
      { href: "/settings/audit", title: "Who changed what", desc: "Every change in your business's settings and data, with the person and the time.", icon: ScrollText },
    ],
  },
];

export default function SettingsPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const checklist = useChecklist();
  const c = checklist.data;
  // PPB approvals is a pharmacy's tile only.
  const profile = useTenantProfile();
  // Only the tiles the caller's role may open (filterNavGroups also drops a group left empty).
  const access = useNavAccess();
  const groups = filterByBusinessType(
    filterNavGroups(GROUPS.map((g) => ({ ...g, items: g.tiles })), access),
    profile.data?.business_type,
  ).map((g) => ({ title: g.title, tiles: g.items }));

  return (
    <div className="space-y-8">
      <PageHeader icon={<Settings />} title="Settings" description="Everything about your business in MarketFlow. Platform-wide keys are managed by Codevertex and never shown here." />
      {groups.map((g) => (
        <section key={g.title} aria-labelledby={`grp-${g.title}`}>
          <h2 id={`grp-${g.title}`} className="mb-3 font-display text-base font-semibold">{g.title}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {g.tiles.map((t) => (
              <li key={t.href}>
                <Link href={`/${orgSlug}${t.href}`} className="glass group flex h-full items-start gap-3 rounded-[1.25rem] p-4 transition-colors hover:border-primary/40 active:scale-[0.99]">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><t.icon className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-medium">
                      {t.title}
                      {t.href === "/onboarding" && c && (c.complete ? <ToneBadge tone="success">Done</ToneBadge> : <ToneBadge tone="primary">{c.done} of {c.total}</ToneBadge>)}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{t.desc}</span>
                  </span>
                  <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <SettingSources />
    </div>
  );
}
