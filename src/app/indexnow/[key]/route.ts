import { getIndexNowKey } from "@/lib/api/public";

/**
 * IndexNow's key file (growth plan Phase 6). next.config rewrites /{key}.txt here; the engines read
 * it to check that MarketFlow's host owns the key marketflow-api pings them with. Any other name
 * is not found.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  const want = await getIndexNowKey();
  if (!want || key !== want) return new Response("Not found", { status: 404 });
  return new Response(want, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
