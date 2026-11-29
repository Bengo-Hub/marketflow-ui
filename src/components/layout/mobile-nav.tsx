"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { LayoutDashboard, Megaphone, MessageSquare, Users } from "lucide-react";
import { MobileBottomNav, type MobileNavTab } from "@bengo-hub/shared-ui-lib/navigation";
import { useSidebarState } from "@/components/layout/sidebar-state";
import { useMyAccess } from "@/hooks/use-access";
import { pageAllowed } from "@/lib/access/role-access";

/** Phone and tablet navigation (below lg). "More" opens the full sidebar sheet. */
export function MobileNav() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const pathname = usePathname() ?? "";
  const { setMobileOpen } = useSidebarState();
  const base = `/${orgSlug}`;
  const tab = (key: string, label: string, path: string, icon: MobileNavTab["icon"]): MobileNavTab => ({
    key,
    label,
    href: `${base}${path}`,
    icon,
    active: pathname === `${base}${path}` || pathname.startsWith(`${base}${path}/`),
  });
  const { data: access } = useMyAccess();
  const tabs = [
    tab("dashboard", "Home", "/dashboard", LayoutDashboard),
    tab("leads", "Leads", "/leads", Users),
    tab("chat", "Chat", "/chat", MessageSquare),
    tab("campaigns", "Campaigns", "/campaigns", Megaphone),
  ].filter((t) => pageAllowed(t.href.slice(base.length), access));
  return (
    <MobileBottomNav
      tabs={tabs}
      onOpenMore={() => setMobileOpen(true)}
      LinkComponent={Link}
      className="!bg-background/80"
    />
  );
}
