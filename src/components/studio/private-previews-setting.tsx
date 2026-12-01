"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { studioExtrasApi } from "@/lib/api/studio-extras";

/**
 * Private previews (Sprint 15 brand kit settings): while on, nobody outside the business sees a
 * draft. No review link can be shared and links shared before stop opening. Off is the default.
 */
export function PrivatePreviewsSetting({ disabled }: { disabled?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["preview-settings"], queryFn: studioExtrasApi.previewSettings });
  const save = useMutation({
    mutationFn: studioExtrasApi.setPrivatePreviews,
    onSuccess: (d) => {
      qc.setQueryData(["preview-settings"], d);
      toast.success(d.private_previews ? "Previews are private now." : "Previews can be shared again.");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change the preview setting")),
  });
  return (
    <Field
      label="Private previews"
      htmlFor="private-previews"
      hint="When on, nobody outside your business can see a draft: review links cannot be shared and links you shared before stop opening."
    >
      <Switch
        id="private-previews"
        checked={!!q.data?.private_previews}
        disabled={disabled || q.isLoading || save.isPending}
        onCheckedChange={(on) => save.mutate(on)}
      />
    </Field>
  );
}
