"use client";

import { useParams, usePathname } from "next/navigation";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  LayoutDashboard, Users, UserCheck, BookOpen, Link2, MessageSquare,
  Settings, Megaphone, Globe, Mail, Calendar, Shield, Building2,
  Briefcase, Activity, CheckSquare, UsersRound, Filter,
  SlidersHorizontal, Workflow, Palette, UserCircle, CreditCard, PlugZap, Quote,
  ScrollText, Gauge, KeyRound, Cog, Receipt, ImageIcon, Inbox, Plug, Gift, ShieldCheck, Scale, CalendarRange,
} from "lucide-react";
import { useRecapNavBadge, useRecapSeason } from "@bengo-hub/shared-ui-lib/recap";
import { TenantAppSidebar } from "@bengo-hub/shared-ui-lib/tenant";
import {
  AppSidebar as SharedAppSidebar,
  type AppSidebarGroup,
  type AppSidebarIcon,
  type AppSidebarItem,
  type AppSidebarProps,
} from "@bengo-hub/shared-ui-lib/navigation";
import { FeatureLock } from "@bengo-hub/shared-ui-lib/subscription";
import { useAuthStore } from "@/store/auth-store";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { filterByBusinessType } from "@/lib/access/business-type-nav";
import { useNavAccess } from "@/hooks/use-access";
import { filterNavGroups } from "@/lib/access/role-access";
import { SIDEBAR_ID, useSidebarState } from "@/components/layout/sidebar-state";

interface NavItem {
  label: string;
  icon: AppSidebarIcon;
  href: string;
  /** Subscription feature code required to open this item. */
  feature?: string;
  /** Shown only to this business type (business-type-nav.ts). */
  businessType?: string;
  /** Shown only in the Year in Review season (1 December to the end of January). */
  season?: boolean;
}

interface NavGroup {
  label: string;
  defaultCollapsed?: boolean;
  items: NavItem[];
}

/**
 * Names a person without marketing or software words understands, and the pages everything depends
 * on (plan and credits, connected accounts) at the top instead of folded away under Settings
 * (owner, 2027-01-02). The addresses stay as they were, so old links keep working.
 */
export const navGroups: NavGroup[] = [
  {
    label: "Home",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
      // The business's year in store and online, near the top while the season runs.
      { label: "Your year", icon: CalendarRange, href: "/year-in-review", feature: "year_recap", season: true },
      { label: "Plan and credits", icon: CreditCard, href: "/settings/billing" },
      { label: "Connected accounts", icon: PlugZap, href: "/settings/integrations" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { label: "Marketing team", icon: UsersRound, href: "/team" },
      { label: "Leads", icon: Users, href: "/leads", feature: "lead_management" },
      { label: "Contacts", icon: UserCheck, href: "/contacts", feature: "contact_management" },
      { label: "Ads and campaigns", icon: Megaphone, href: "/campaigns", feature: "basic_campaigns" },
      { label: "Studio", icon: ImageIcon, href: "/studio" },
      { label: "Inbox", icon: Inbox, href: "/inbox" },
      { label: "Lead pages", icon: Globe, href: "/funnels", feature: "funnel_builder" },
      { label: "Automatic follow-ups", icon: Mail, href: "/sequences", feature: "email_sequences" },
      // Not plan-locked: chatting with the marketing team is metered by the daily free chat
      // allowance and AI credits on every plan (Starter gets 10 turns a day). ai_chat_agent is
      // the website chat assistant for customers, not this page.
      { label: "Ask the team", icon: MessageSquare, href: "/chat" },
      { label: "Meetings", icon: Calendar, href: "/meetings" },
      { label: "Short links", icon: Link2, href: "/short-links", feature: "shortlinks" },
      { label: "Facts and answers", icon: BookOpen, href: "/knowledge", feature: "knowledge_base" },
    ],
  },
  {
    label: "Sales",
    items: [
      { label: "Deals", icon: Briefcase, href: "/crm/deals", feature: "deal_pipeline" },
      { label: "Companies", icon: Building2, href: "/crm/accounts" },
      { label: "Customer history", icon: Activity, href: "/crm/activities" },
      { label: "Tasks", icon: CheckSquare, href: "/crm/tasks" },
      { label: "Customer groups", icon: Filter, href: "/crm/segments" },
    ],
  },
  {
    label: "Your business",
    items: [
      { label: "About your business", icon: Palette, href: "/settings/marketing-context" },
      { label: "Your public page", icon: UserCircle, href: "/settings/profile" },
      { label: "Customer stories", icon: Quote, href: "/settings/testimonials", feature: "testimonials" },
      { label: "PPB approvals", icon: ShieldCheck, href: "/settings/ppb-approvals", businessType: "pharmacy" },
      { label: "Invite and earn", icon: Gift, href: "/settings/invite" },
    ],
  },
  {
    label: "Settings",
    defaultCollapsed: true,
    items: [
      { label: "All settings", icon: Settings, href: "/settings" },
      { label: "Staff", icon: UsersRound, href: "/settings/team" },
      { label: "Extra details", icon: SlidersHorizontal, href: "/settings/custom-fields" },
      { label: "Helpers", icon: Workflow, href: "/settings/agents" },
      { label: "Who changed what", icon: ScrollText, href: "/settings/audit" },
    ],
  },
];

export const platformItems: NavItem[] = [
  { label: "Platform home", icon: Shield, href: "/platform" },
  { label: "Businesses", icon: Building2, href: "/platform/tenants" },
  { label: "Outside services", icon: KeyRound, href: "/platform/providers" },
  { label: "Plans and credits", icon: Receipt, href: "/platform/billing" },
  { label: "Usage", icon: Gauge, href: "/platform/usage" },
  { label: "Costs and profit", icon: Scale, href: "/platform/costs" },
  { label: "System settings", icon: Cog, href: "/platform/service-config" },
  { label: "Data from our other apps", icon: Plug, href: "/platform/endpoints" },
  { label: "Security", icon: Shield, href: "/platform/security" },
  { label: "Customer mix-ups", icon: UsersRound, href: "/platform/persons" },
];

/** Dashboard, All settings and Platform home light up on their own page only. */
const EXACT = new Set(["/dashboard", "/settings", "/platform"]);

function toItem(item: NavItem, href: string): AppSidebarItem {
  return { key: href, label: item.label, href, icon: item.icon, feature: item.feature, exact: EXACT.has(item.href) };
}

/** The platform console group: the same items in the tenant sidebar and the platform sidebar. */
export function platformGroup(hidden = false): AppSidebarGroup {
  return { key: "platform", label: "Platform console", hidden, items: platformItems.map((i) => toItem(i, i.href)) };
}

/** Props both sidebars share: the drawer and rail state, the account card, dark mode, the lock chip. */
export function useSharedSidebarProps(): Omit<AppSidebarProps, "groups" | "brand"> {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { resolvedTheme, setTheme } = useTheme();
  const { mobileOpen, setMobileOpen, collapsed, setCollapsed } = useSidebarState();
  return {
    id: SIDEBAR_ID,
    pathname,
    LinkComponent: Link,
    // Show but lock: a locked item opens the upgrade dialog instead of navigating; exempt tenants
    // (platform owner, demo, service charge) pass straight through.
    renderFeatureLock: (feature, node) => (
      <FeatureLock feature={feature} mode="badge">
        {node}
      </FeatureLock>
    ),
    user: user ? { name: user.fullName || user.email?.split("@")[0], email: user.email } : null,
    onSignOut: () => void logout(),
    theme: { isDark: resolvedTheme === "dark", onToggle: () => setTheme(resolvedTheme === "dark" ? "light" : "dark") },
    collapsed,
    onCollapsedChange: setCollapsed,
    mobileOpen,
    onMobileOpenChange: setMobileOpen,
  };
}

/** The tenant sidebar: shared TenantAppSidebar with the tenant's logo and name. */
export function AppSidebar() {
  const params = useParams();
  const orgSlug = params?.orgSlug as string;
  const user = useAuthStore((s) => s.user);
  const shared = useSharedSidebarProps();
  // A restricted role (the Meta App Review account) sees only the pages it may use.
  const access = useNavAccess();
  // Pharmacy-only items (PPB approvals) show once the profile says the business is a pharmacy.
  const profile = useTenantProfile();
  const visible = filterByBusinessType(filterNavGroups(navGroups, access), profile.data?.business_type);
  // Season items show from 1 December to the end of January, with "New" until the page is opened.
  const season = useRecapSeason();
  const recapBadge = useRecapNavBadge("marketflow");

  const groups: AppSidebarGroup[] = [
    ...visible.map((g) => ({
      key: g.label,
      label: g.label,
      defaultOpen: !g.defaultCollapsed,
      items: g.items
        .filter((i) => !i.season || season !== null)
        .map((i) => ({ ...toItem(i, `/${orgSlug}${i.href}`), badge: i.season ? recapBadge : undefined })),
    })),
    platformGroup(!user?.isPlatformOwner),
  ];

  return (
    <TenantAppSidebar
      {...shared}
      appName="MarketFlow"
      serviceKey="marketflow"
      brand={{ href: `/${orgSlug}/dashboard`, badge: user?.isPlatformOwner ? "Platform" : undefined }}
      groups={groups}
    />
  );
}

/** The platform console sidebar (no tenant in the URL): MarketFlow's own brand. */
export function PlatformAppSidebar() {
  const shared = useSharedSidebarProps();
  return (
    <SharedAppSidebar
      {...shared}
      brand={{ name: "MarketFlow", href: "/platform", badge: "Platform", logoVariant: "mark" }}
      groups={[{ ...platformGroup(), collapsible: false }]}
    />
  );
}
