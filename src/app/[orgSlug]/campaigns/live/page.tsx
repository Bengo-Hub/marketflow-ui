import { redirect } from "next/navigation";

// /campaigns/live has no page of its own: a live campaign lives at /campaigns/live/{platform}/{account}/{id}.
// Without this page the bare path fell through to campaigns/[id] with id "live", and its API calls
// answered 400. A trimmed link or a typed URL now lands on the campaigns list instead.
export default async function LiveCampaignsIndex({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  redirect(`/${orgSlug}/campaigns`);
}
