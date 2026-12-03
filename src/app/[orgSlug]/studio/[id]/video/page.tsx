import { redirect } from "next/navigation";

/**
 * /<org>/studio/<id>/video opens the brief's Video ad tab, as if from WhatsApp. It is the path form
 * of "?make=video&from=whatsapp" for the mf_video_ready template's URL button: Meta asks for a
 * button suffix's special characters to be percent-encoded, and an encoded "?" would no longer
 * start the query (decisions log 181).
 */
export default async function StudioVideoLink({ params }: { params: Promise<{ orgSlug: string; id: string }> }) {
  const { orgSlug, id } = await params;
  redirect(`/${encodeURIComponent(orgSlug)}/studio/${encodeURIComponent(id)}?make=video&from=whatsapp`);
}
