import { CalendarDays, Globe, Mail, MessageCircle, Phone } from "lucide-react";
import { PoweredByBadge } from "@/components/powered-by";
import { AppCanvas } from "@/components/ui-kit";
import { TenantAssistant, assistantName } from "@/components/public-profile/tenant-assistant";
import { WhatsAppIcon } from "@/components/public-profile/whatsapp-icon";
import type { PublicBusiness } from "@/components/public-profile/public-business";
import { brandCss } from "@/lib/brand";
import { ACCOUNTS_URL } from "@/lib/urls";

/**
 * The frame every public tenant page wears (funnel pages, the booking page): a sticky top bar
 * with the business logo, name, website, WhatsApp and booking, a footer with its contacts and
 * the legal links, a skip link, safe-area padding and the business's own assistant. Everything
 * wears the business's brand colour, scoped to the frame.
 */
export function TenantFrame({
  b,
  children,
  bookingPage = false,
}: {
  b: PublicBusiness;
  children: React.ReactNode;
  /** On the booking page itself the booking button would point at the page the visitor is on. */
  bookingPage?: boolean;
}) {
  return (
    <div className="fn-scope app-surface relative flex min-h-dvh flex-col">
      <style>{brandCss(b.color, ".fn-scope")}</style>
      <AppCanvas />
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-background px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <TenantNav b={b} bookingPage={bookingPage} />
      <div className="flex-1">{children}</div>
      <TenantFooter b={b} bookingPage={bookingPage} />
      <TenantAssistant
        slug={b.slug}
        name={b.name}
        speaker={b.profile?.assistant}
        color={b.color}
        logo={b.logo}
        isFLP={b.isFLP}
        whatsapp={b.whatsappNumber}
        email={b.email}
        quickActions={quickActions(!!b.bookHref)}
      />
    </div>
  );
}

/**
 * The assistant's quick actions: questions it answers from the business's knowledge base, and a
 * booking it makes in the chat (marketflow-ai check_availability and book_meeting).
 */
function quickActions(booking: boolean): string {
  return ["What do you offer?", "Prices and how to order", booking ? "Book a call" : "Send us a message", "Report a problem"].join("|");
}

const navLink =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground/80 transition-colors hover:bg-primary/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function TenantNav({ b, bookingPage }: { b: PublicBusiness; bookingPage: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 pt-safe backdrop-blur-md">
      <nav aria-label={b.name} className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <a href="#main" className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <TenantLogo b={b} />
          <span className="truncate font-display text-base font-semibold tracking-tight">{b.name}</span>
        </a>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          {b.website && (
            <a href={b.website.href} target="_blank" rel="noreferrer" className={navLink}>
              <Globe className="h-4 w-4 text-primary" aria-hidden />
              <span className="sr-only sm:not-sr-only">{b.website.label}</span>
            </a>
          )}
          {b.whatsappHref && (
            <a href={b.whatsappHref} target="_blank" rel="noreferrer" className={navLink}>
              <WhatsAppIcon className="h-4 w-4 text-primary" />
              <span className="sr-only lg:not-sr-only">WhatsApp</span>
            </a>
          )}
          {b.bookHref && !bookingPage && (
            <a
              href={b.bookHref}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-4"
            >
              <CalendarDays className="h-4 w-4" aria-hidden />
              {/* Short on a phone so the business name keeps its room. */}
              <span className="sm:hidden">Book</span>
              <span className="hidden sm:inline">Book a call</span>
            </a>
          )}
        </div>
      </nav>
    </header>
  );
}

export function TenantLogo({ b, size = "md" }: { b: PublicBusiness; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl text-xl" : "h-9 w-9 rounded-xl text-sm";
  if (b.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={b.logo} alt="" className={`${box} shrink-0 bg-white object-contain shadow-soft`} />;
  }
  return (
    <span aria-hidden className={`${box} flex shrink-0 items-center justify-center bg-primary font-display font-semibold text-primary-foreground`}>
      {b.name.charAt(0).toUpperCase()}
    </span>
  );
}

const footLink = "inline-flex min-h-10 items-center gap-2.5 rounded-lg text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function TenantFooter({ b, bookingPage }: { b: PublicBusiness; bookingPage: boolean }) {
  const tagline = b.profile?.metadata?.tagline;
  const hasContacts = b.whatsappHref || b.phone || b.email || b.website;
  return (
    <footer className="relative mt-20 border-t border-border/60 bg-card/70 pb-[calc(env(safe-area-inset-bottom)+6rem)] backdrop-blur md:pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-12 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr]">
        <div className="flex items-start gap-3">
          <TenantLogo b={b} />
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold tracking-tight">{b.name}</p>
            {tagline && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{tagline}</p>}
          </div>
        </div>

        {hasContacts && (
          <section aria-labelledby="fn-contact">
            <h2 id="fn-contact" className="text-sm font-semibold">Contact</h2>
            <ul className="mt-3 space-y-1">
              {b.whatsappHref && (
                <li>
                  <a href={b.whatsappHref} target="_blank" rel="noreferrer" className={footLink}>
                    <WhatsAppIcon className="h-4 w-4 text-primary" />
                    WhatsApp
                  </a>
                </li>
              )}
              {b.phone && (
                <li>
                  <a href={`tel:${b.phone.replace(/\s/g, "")}`} className={footLink}>
                    <Phone className="h-4 w-4 text-primary" aria-hidden />
                    {b.phone}
                  </a>
                </li>
              )}
              {b.email && (
                <li>
                  <a href={`mailto:${b.email}`} className={`${footLink} break-all`}>
                    <Mail className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    {b.email}
                  </a>
                </li>
              )}
              {b.website && (
                <li>
                  <a href={b.website.href} target="_blank" rel="noreferrer" className={footLink}>
                    <Globe className="h-4 w-4 text-primary" aria-hidden />
                    {b.website.label}
                  </a>
                </li>
              )}
            </ul>
          </section>
        )}

        <section aria-labelledby="fn-help">
          <h2 id="fn-help" className="text-sm font-semibold">Get help</h2>
          <ul className="mt-3 space-y-1">
            <li>
              <button type="button" data-vera-open className={footLink}>
                <MessageCircle className="h-4 w-4 text-primary" aria-hidden />
                Chat with {assistantName(b.name)}
              </button>
            </li>
            {b.bookHref && (
              <li>
                <a href={bookingPage ? "#main" : b.bookHref} className={footLink}>
                  <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
                  Book a call
                </a>
              </li>
            )}
          </ul>
        </section>
      </div>

      <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-4 border-t border-border/50 px-4 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            &copy; {new Date().getFullYear()} {b.name}
          </span>
          <a href={`${ACCOUNTS_URL}/privacy`} className="hover:text-foreground hover:underline">
            Privacy
          </a>
          <a href={`${ACCOUNTS_URL}/terms-of-service`} className="hover:text-foreground hover:underline">
            Terms
          </a>
        </div>
        {/* White label (Business plan) hides the badge. */}
        {!b.whiteLabel && <PoweredByBadge />}
      </div>
    </footer>
  );
}
