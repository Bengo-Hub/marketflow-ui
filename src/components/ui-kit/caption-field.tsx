"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "./field";

/** The shared CaptionEditor, loaded only when a form shows it, so Tiptap stays out of every other page. */
const CaptionEditor = dynamic(() => import("@bengo-hub/shared-ui-lib/rich-text-editor").then((m) => m.CaptionEditor), {
  ssr: false,
  loading: () => <Skeleton className="h-44 rounded-lg" />,
});

const KEPT = "Paste from anywhere: lines, lists and emojis stay as they are. Facebook, Instagram and TikTok show no bold text.";

/**
 * A caption or an ad text: plain text with the lines, lists and emojis the platform will show. The
 * editor never cuts a long text, so the form keeps its button off above `maxLength`.
 */
export function CaptionField({
  id,
  label,
  hint,
  value,
  onChange,
  maxLength,
  disabled,
  minHeight,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (text: string) => void;
  maxLength: number;
  disabled?: boolean;
  minHeight?: string;
}) {
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  return (
    <Field label={label} labelId={labelId} hintId={hintId} hint={hint ? <>{hint} {KEPT}</> : KEPT}>
      <CaptionEditor
        id={id}
        ariaLabelledBy={labelId}
        ariaDescribedBy={hintId}
        value={value}
        onChange={onChange}
        maxLength={maxLength}
        disabled={disabled}
        minHeight={minHeight}
      />
    </Field>
  );
}
