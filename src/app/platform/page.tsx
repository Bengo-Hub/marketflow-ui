import Link from "next/link";
import { Building2, Cog, Gauge, KeyRound, Plug, Receipt, Scale, Shield, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/ui-kit";

const SECTIONS = [
  { title: "Businesses", href: "/platform/tenants", icon: Building2, desc: "Every business using MarketFlow, with plan and status. Open one to work in it." },
  { title: "Outside services", href: "/platform/providers", icon: KeyRound, desc: "The AI, advertising, calendar and messaging services all businesses share." },
  { title: "Plans and credits", href: "/platform/billing", icon: Receipt, desc: "Plans, service charges and exceptions for each business." },
  { title: "Usage", href: "/platform/usage", icon: Gauge, desc: "Leads, chats, campaigns and meetings across the platform this week." },
  { title: "Costs and profit", href: "/platform/costs", icon: Scale, desc: "What each business paid in credits each month, what its media cost us, and what is left." },
  { title: "System settings", href: "/platform/service-config", icon: Cog, desc: "How MarketFlow works for everyone, and where one business differs." },
  { title: "Data from our other apps", href: "/platform/endpoints", icon: Plug, desc: "What Vera may read from our other apps when a business asks." },
  { title: "Security", href: "/platform/security", icon: Shield, desc: "Encryption key status and rotation, and the admin audit trail." },
  { title: "Customer mix-ups",href: "/platform/persons", icon: UsersRound, desc: "Contacts whose phone belongs to one customer and email to another. Decide which customer each is." },
];

export default function PlatformOverviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Platform console" description="Settings, businesses and security for the whole of MarketFlow." icon={<Shield />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SECTIONS.map(({ title, href, icon: Icon, desc }) => (
          <Link key={href} href={href} className="glass group flex gap-4 rounded-[1.25rem] p-5 transition-transform hover:-translate-y-0.5 motion-reduce:transform-none">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-base font-semibold group-hover:text-primary">{title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{desc}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
