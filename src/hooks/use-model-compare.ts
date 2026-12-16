import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getClipTrials, getModelPrices, startClipTrial } from "@/lib/api/model-compare";

/** List prices of a provider's text models. */
export function useModelPrices(provider: string, models: string[]) {
  const ids = [...new Set(models.filter(Boolean))].sort();
  return useQuery({
    queryKey: ["model-prices", provider, ids.join(",")],
    queryFn: () => getModelPrices(provider, ids),
    enabled: ids.length > 0,
    staleTime: 60 * 60 * 1000,
  });
}

const TRIAL_POLL_MS = 10_000;
// marketflow-ai gives a comparison 15 minutes and then reports it failed, so reading stops with it.
const TRIAL_POLL_FOR_MS = 18 * 60_000;

/** The clip comparisons, read again every ten seconds while one is being made. */
export function useClipTrials() {
  return useQuery({
    queryKey: ["clip-trials"],
    queryFn: getClipTrials,
    refetchInterval: (q) =>
      q.state.data?.trials.some((t) => t.status === "running" && Date.now() - Date.parse(t.started_at) < TRIAL_POLL_FOR_MS)
        ? TRIAL_POLL_MS
        : false,
  });
}

export function useStartClipTrial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: startClipTrial,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["clip-trials"] }),
  });
}
