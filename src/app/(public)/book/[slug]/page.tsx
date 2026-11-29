import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { CalendarCheck, Clock, Globe2, MessageCircle } from "lucide-react";
import { BookingWidget } from "@/components/booking/booking-widget";
import { loadPublicBusiness } from "@/components/public-profile/public-business";
import { TenantFrame, TenantLogo } from "@/components/public-profile/tenant-frame";
import { WhatsAppIcon } from "@/components/public-profile/whatsapp-icon";
import { assistantName } from "@/components/public-profile/tenant-assistant";
import { DOMAIN_TENANT_HEADER, domainAllows } from "@/lib/tenant-domains";

/**
 * Book a call with any tenant: the booking that used to live only on the /p page. Since /p is for
 * Forever tenants only (owner, 2026-11-03), every other tenant books here, and the instant lead
 * follow-up (Sprint 23) links its booking button to this page through {{booking_link}}.
 *
 * It wears the funnel page's frame (TenantFrame, owner 2026-11-29) and reads in an F: who the call
 * is with and what to expect down the left, the calendar on the right (below on a phone). Taken
 * from Calendly, Cal.com and SavvyCal: the host and the call's length stay in view beside the
 * calendar, days with no free time are greyed, the visitor's time zone is named, and nothing asks
 * for an account. Their common complaints (unclear time zones, a month of dead dates, a sign-up
 * wall, a generic page that hides whose calendar it is) are what this page avoids.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const b = await loadPublicBusiness(slug);
  if (!b.profile) return { title: "Page not found" };
  return {
    title: `Book a call with ${b.name}`,
    description: `Pick a time for a short, free call with ${b.name}.`,
    robots: { index: false },
  };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!domainAllows((await headers()).get(DOMAIN_TENANT_HEADER), slug)) notFound();
  const b = await loadPublicBusiness(slug);
  // Booking can be switched off on the profile; then there is nothing to book.
  if (!b.profile || !b.bookHref) notFound();
  const tagline = b.profile.metadata?.tagline;

  return (
    <TenantFrame b={b} bookingPage>
      <main id="main" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-12 sm:px-6">
        <section
          aria-labelledby="book-title"
          className="grid gap-8 pt-8 md:pt-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-x-12"
        >
          <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div className="flex items-center gap-3">
              <TenantLogo b={b} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold tracking-tight">{b.name}</p>
                {tagline && <p className="text-sm text-muted-foreground">{tagline}</p>}
              </div>
            </div>
            <div className="space-y-3">
              <h1 id="book-title" className="text-balance font-display text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-4xl">
                Book a call with {b.name}
              </h1>
              <p className="text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
                A short, free introduction call. Pick what it is about, then a day and a time that suit you.
              </p>
            </div>
            <ul className="space-y-3 text-[15px]">
              <Expect icon={<Clock className="h-4 w-4" aria-hidden />}>The length of each call is shown on its card.</Expect>
              <Expect icon={<Globe2 className="h-4 w-4" aria-hidden />}>Times are shown in your own time zone.</Expect>
              <Expect icon={<CalendarCheck className="h-4 w-4" aria-hidden />}>The calendar invite and meeting link come by email. No account needed.</Expect>
            </ul>
            <div className="flex flex-wrap gap-2 border-t border-border/60 pt-5 text-sm">
              <span className="w-full text-muted-foreground">Prefer to talk first?</span>
              {b.whatsappHref && (
                <a
                  href={b.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 font-semibold transition-colors hover:border-primary/50"
                >
                  <WhatsAppIcon className="h-4 w-4 text-primary" />
                  WhatsApp
                </a>
              )}
              <button
                type="button"
                data-vera-open
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/70 px-4 font-semibold transition-colors hover:border-primary/50"
              >
                <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
                Chat with {assistantName(b.name)}
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <BookingWidget tenantSlug={b.slug} whatsappHref={b.whatsappHref} />
          </div>
        </section>
      </main>
    </TenantFrame>
  );
}

function Expect({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 leading-snug">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">{icon}</span>
      <span>{children}</span>
    </li>
  );
}
