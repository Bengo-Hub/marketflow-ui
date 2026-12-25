import type { Metadata } from "next";
import { CustomerRecapView } from "./customer-recap-view";

/**
 * A customer's Year in Review link (plan 2026-12-24): their year with a business, sent by that
 * business by SMS or email. The signed, expiring token is the authority; no sign-in is needed.
 * The page is the person's own, so it is never indexed and its address is not referred on.
 */
export const metadata: Metadata = {
  title: "Your year in review",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function CustomerRecapPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CustomerRecapView token={token} />;
}
