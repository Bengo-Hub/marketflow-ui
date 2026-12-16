import { apiClient } from "@/lib/api/client";

/** A text model's list price in USD per million tokens, as marketflow-ai costs each call. */
export type ModelPrice = { input_usd_per_m: number; output_usd_per_m: number };

/** Prices of these models; one with no known price is left out. */
export async function getModelPrices(provider: string, models: string[]): Promise<Record<string, ModelPrice>> {
  const r = await apiClient.get<{ prices?: Record<string, ModelPrice> }>(
    `/api/v1/admin/providers/model-prices?provider=${encodeURIComponent(provider)}&models=${encodeURIComponent(models.join(","))}`,
  );
  return r.data.prices ?? {};
}

/** "USD 0.10 in, 0.50 out per million tokens". */
export function formatModelPrice(p: ModelPrice): string {
  return `USD ${p.input_usd_per_m.toFixed(2)} in, ${p.output_usd_per_m.toFixed(2)} out per million tokens`;
}

/**
 * How the new price compares, on a call of three parts input to one part output (the usual shape of
 * our prompts): "about 80% cheaper", "about 2.5 times the price" or "about the same price".
 */
export function priceChange(from: ModelPrice, to: ModelPrice): string {
  const blend = (p: ModelPrice) => (3 * p.input_usd_per_m + p.output_usd_per_m) / 4;
  const a = blend(from);
  const b = blend(to);
  if (a <= 0) return b <= 0 ? "about the same price" : "no longer free";
  const ratio = b / a;
  if (ratio < 0.95) return `about ${Math.round((1 - ratio) * 100)}% cheaper`;
  if (ratio <= 1.05) return "about the same price";
  if (ratio < 2) return `about ${Math.round((ratio - 1) * 100)}% dearer`;
  return `about ${Number(ratio.toFixed(1))} times the price`;
}

/** One clip model a comparison can run (marketflow-ai media.ClipCandidate). */
export type ClipCandidate = { endpoint: string; route: string; price_usd: number; per_second: boolean; cost_usd: number };

export type ClipRun = {
  endpoint: string;
  route: string;
  status: "running" | "done" | "failed";
  url?: string;
  cost_usd: number;
  took_seconds?: number;
  error?: string;
};

export type ClipTrial = {
  id: string;
  scene_url: string;
  prompt: string;
  seconds: number;
  status: "running" | "done" | "failed";
  started_at: string;
  cost_usd: number;
  runs: ClipRun[];
};

export type ClipTrials = { candidates: ClipCandidate[]; seconds: number; max_usd: number; trials: ClipTrial[] };

export async function getClipTrials(): Promise<ClipTrials> {
  const r = await apiClient.get<ClipTrials>(`/api/v1/admin/providers/clip-trials`);
  return { ...r.data, candidates: r.data.candidates ?? [], trials: r.data.trials ?? [] };
}

/** Starts a paid comparison of two to four models on one picture. */
export async function startClipTrial(body: { scene_url: string; prompt: string; endpoints: string[] }): Promise<ClipTrial> {
  const r = await apiClient.post<ClipTrial>(`/api/v1/admin/providers/clip-trials`, body);
  return r.data;
}

export const usd = (n: number) => `USD ${n.toFixed(2)}`;
