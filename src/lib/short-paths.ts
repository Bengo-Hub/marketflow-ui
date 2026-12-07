/**
 * Short addresses people type and providers are given (privacy, terms, login, pricing...). Without
 * these, /{anything} is caught by the workspace route as an organisation slug: a 200 that then
 * asks for sign-in, which search engines report as noindex or redirect pages. Used by
 * next.config.ts as permanent redirects. Legal pages live on the accounts site.
 */
export function shortPathRedirects(env: Record<string, string | undefined>): { source: string; destination: string; permanent: boolean }[] {
  const accounts = (
    env.NEXT_PUBLIC_AUTH_UI_URL ||
    (env.NEXT_PUBLIC_SSO_URL || "https://sso.codevertexafrica.com").replace("://sso.", "://accounts.")
  ).replace(/\/$/, "");
  const pairs: [string, string][] = [
    ["/privacy", `${accounts}/privacy`],
    ["/privacy-policy", `${accounts}/privacy`],
    ["/terms", `${accounts}/terms-of-service`],
    ["/terms-of-service", `${accounts}/terms-of-service`],
    ["/login", "/sign-in"],
    ["/signin", "/sign-in"],
    ["/signup", "/sign-in?signup=1"],
    ["/sign-up", "/sign-in?signup=1"],
    ["/register", "/sign-in?signup=1"],
    ["/pricing", "/#pricing"],
    ["/faq", "/#faq"],
    ["/about", "/"],
    ["/contact", "/"],
    ["/support", "/"],
    ["/help", "/"],
  ];
  return pairs.map(([source, destination]) => ({ source, destination, permanent: true }));
}
