import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { API_URL } from "@/lib/urls";
import { DOMAIN_TENANT_HEADER } from "@/lib/tenant-domains";

async function resolveShortLink(code: string, domainTenant: string | null): Promise<string | null> {
  try {
    // The API answers with a 302; read its Location instead of following it. On a business's own
    // domain the API is told the tenant, and refuses a link that belongs to another business.
    const qs = domainTenant ? `?tenant=${encodeURIComponent(domainTenant)}` : "";
    const res = await fetch(`${API_URL}/s/${encodeURIComponent(code)}${qs}`, {
      redirect: "manual",
    });
    if (res.status === 302 || res.status === 301) {
      return res.headers.get("Location");
    }
    return null;
  } catch {
    return null;
  }
}

export default async function ShortLinkRedirectPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const targetUrl = await resolveShortLink(code, (await headers()).get(DOMAIN_TENANT_HEADER));

  if (targetUrl) {
    redirect(targetUrl);
  }

  notFound();
}
