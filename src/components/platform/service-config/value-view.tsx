"use client";

import { ChevronDown, Copy, ExternalLink, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { ConfigItem } from "@/lib/service-config-sections";
import { formatValue, parseBool, prettyJson, splitList } from "@/lib/service-config-values";

const MAX_CHIPS = 8;

export function copyText(text: string, what: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`),
    () => toast.error(`Could not copy the ${what.toLowerCase()}`),
  );
}

/**
 * A stored value in the form that suits it: a switch for on and off, figures for numbers and
 * money, chips for lists, a fold-out code block for JSON and a masked line for secrets.
 */
export function ValueView({
  item,
  revealed,
  onReveal,
  expanded,
  onExpand,
  onToggle,
  toggling,
}: {
  item: ConfigItem;
  revealed: boolean;
  onReveal: () => void;
  expanded: boolean;
  onExpand: () => void;
  /** Saves the opposite boolean; absent when the value cannot be switched in place. */
  onToggle?: () => void;
  toggling?: boolean;
}) {
  const { kind, value, key } = item;
  const muted = item.source === "builtin";

  switch (kind) {
    case "secret": {
      const masked = value === "***";
      return (
        <div className="flex min-w-0 items-center gap-2">
          <code className="min-w-0 truncate rounded-lg bg-muted px-2.5 py-1 font-mono text-xs">
            {revealed && !masked ? value : "••••••••••••"}
          </code>
          {masked ? (
            <span className="text-xs text-muted-foreground">Hidden by the server</span>
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label={revealed ? "Hide value" : "Show value"} onClick={onReveal}>
              {revealed ? <EyeOff /> : <Eye />}
            </Button>
          )}
        </div>
      );
    }
    case "bool": {
      const on = parseBool(value) ?? false;
      return (
        <div className={cn("inline-flex items-center gap-2.5 text-sm", muted && "text-muted-foreground")}>
          <Switch
            checked={on}
            disabled={!onToggle || toggling}
            onCheckedChange={() => onToggle?.()}
            aria-label={`${item.label}: ${on ? "on" : "off"}`}
          />
          <span className="font-medium">{on ? "On" : "Off"}</span>
          <code className="text-xs text-muted-foreground">{value.trim()}</code>
        </div>
      );
    }
    case "number":
    case "money":
    case "duration":
      return (
        <span className={cn("text-sm font-semibold tabular-nums", muted && "font-medium text-muted-foreground")}>
          {formatValue(value, kind, key)}
          {kind === "duration" && <code className="ml-2 text-xs font-normal text-muted-foreground">{value.trim()}</code>}
        </span>
      );
    case "list": {
      const items = splitList(value);
      return (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${items.length} values`}>
          {items.slice(0, MAX_CHIPS).map((v, i) => (
            <li key={`${v}-${i}`} className="rounded-md border border-border bg-background/60 px-2 py-0.5 font-mono text-xs">
              {v}
            </li>
          ))}
          {items.length > MAX_CHIPS && (
            <li className="px-1 py-0.5 text-xs text-muted-foreground">+{items.length - MAX_CHIPS} more</li>
          )}
        </ul>
      );
    }
    case "json":
      return (
        <button
          type="button"
          onClick={onExpand}
          aria-expanded={expanded}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium hover:bg-accent"
        >
          <span className="font-mono text-muted-foreground">{"{ }"}</span>
          {formatValue(value, kind)}
          <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden />
          <span className="sr-only">{expanded ? "Hide JSON" : "Show JSON"}</span>
        </button>
      );
    case "url":
      return (
        <a
          href={value.trim()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-w-0 max-w-full items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
        >
          <span className="truncate">{value.trim()}</span>
          <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        </a>
      );
    case "empty":
      return <span className="text-sm italic text-muted-foreground">Empty</span>;
    default: {
      const long = value.length > 90;
      return (
        <div className="min-w-0">
          <p className={cn("break-words text-sm", !expanded && long && "line-clamp-2", muted && "text-muted-foreground")}>{value}</p>
          {long && (
            <button type="button" onClick={onExpand} className="mt-0.5 text-xs font-medium text-primary hover:underline">
              {expanded ? "Show less" : "Show all"}
            </button>
          )}
        </div>
      );
    }
  }
}

/** The pretty-printed JSON under a row, with a copy button. */
export function JsonBlock({ value, label }: { value: string; label: string }) {
  const pretty = prettyJson(value);
  return (
    <div className="relative">
      <pre
        className="max-h-96 overflow-auto rounded-xl border border-border bg-muted/60 p-3 pr-12 font-mono text-xs leading-relaxed"
        aria-label={`${label} as JSON`}
        tabIndex={0}
      >
        {pretty}
      </pre>
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute right-2 top-2"
        aria-label="Copy JSON"
        onClick={() => copyText(pretty, "JSON")}
      >
        <Copy />
      </Button>
    </div>
  );
}
