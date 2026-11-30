"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Copy, Pencil, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { SECRETS_SECTION_ID, type ConfigGroup, type ConfigItem } from "@/lib/service-config-sections";
import { formatValue } from "@/lib/service-config-values";
import { copyText, JsonBlock, ValueView } from "./value-view";

/** One section of settings: a heading that folds the list, then a row per setting. */
export function SectionPanel({
  group,
  open,
  onOpenChange,
  tenantScope,
  platformValues,
  onEdit,
  onToggle,
  togglingKey,
  onReset,
}: {
  group: ConfigGroup;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** True on the Tenant overrides tab. */
  tenantScope: boolean;
  /** Platform values by key, to show what an override replaces. */
  platformValues: Map<string, string>;
  onEdit: (item: ConfigItem) => void;
  onToggle: (item: ConfigItem) => void;
  togglingKey: string | null;
  /** Tenant tab only: removes the override (Reset to default). */
  onReset?: (item: ConfigItem) => void;
}) {
  const { section, items, overrides } = group;
  const Icon = section.icon;
  const bodyId = `sc-body-${section.id}`;

  return (
    <section id={`sc-${section.id}`} aria-labelledby={`sc-title-${section.id}`} className="glass scroll-mt-24 overflow-hidden rounded-[1.25rem]">
      <h2 id={`sc-title-${section.id}`} className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onOpenChange(!open)}
          className="flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-5"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary [&>svg]:size-[1.1rem]">
            <Icon aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-display text-base font-semibold text-foreground">{section.title}</span>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">{items.length}</span>
              {section.system && <ToneBadge>System</ToneBadge>}
              {tenantScope && overrides > 0 && (
                <ToneBadge tone="primary">
                  {overrides} {overrides === 1 ? "override" : "overrides"}
                </ToneBadge>
              )}
            </span>
            <span className="mt-0.5 block text-sm font-normal text-muted-foreground">{section.description}</span>
          </span>
          <ChevronDown className={cn("mt-2 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h2>

      {open && (
        <div id={bodyId} className="border-t border-border/70">
          {section.id === SECRETS_SECTION_ID && (
            <p className="border-b border-border/70 bg-warning/5 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
              The encryption key that protects provider secrets is generated and rotated on the{" "}
              <Link href="/platform/security" className="font-medium text-primary hover:underline">
                Security page
              </Link>
              .
            </p>
          )}
          <div
            className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_2.5rem] gap-6 px-5 py-2 text-xs font-medium text-muted-foreground md:grid"
            aria-hidden
          >
            <span>Setting</span>
            <span>Value</span>
            <span />
          </div>
          <ul className="divide-y divide-border/70">
            {items.map((item) => (
              <SettingRow
                key={item.key}
                item={item}
                tenantScope={tenantScope}
                platformValue={platformValues.get(item.key)}
                onEdit={() => onEdit(item)}
                onToggle={() => onToggle(item)}
                onReset={onReset && tenantScope && item.source === "override" ? () => onReset(item) : undefined}
                toggling={togglingKey === item.key}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SourceBadge({ item, tenantScope }: { item: ConfigItem; tenantScope: boolean }) {
  if (item.source === "override") return <ToneBadge tone="primary">Override</ToneBadge>;
  // Defaults read as quiet text so the override pills stand out in a long list.
  if (item.source === "builtin") return <span className="text-xs text-muted-foreground">Built-in default</span>;
  return tenantScope ? <span className="text-xs text-muted-foreground">Platform default</span> : null;
}

function SettingRow({
  item,
  tenantScope,
  platformValue,
  onEdit,
  onToggle,
  toggling,
  onReset,
}: {
  item: ConfigItem;
  tenantScope: boolean;
  platformValue?: string;
  onEdit: () => void;
  onToggle: () => void;
  toggling: boolean;
  onReset?: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const showDefault = tenantScope && item.source === "override" && !item.secret && platformValue !== undefined;

  return (
    <li
      className={cn(
        "relative grid gap-2.5 px-4 py-3.5 sm:px-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_2.5rem] md:items-start md:gap-6",
        item.source === "override" && "bg-primary/[0.03]",
      )}
    >
      <div className="min-w-0 pr-11 md:pr-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-foreground">{item.label}</span>
          <SourceBadge item={item} tenantScope={tenantScope} />
          {item.secret && <ToneBadge tone="warning">Secret</ToneBadge>}
        </div>
        <button
          type="button"
          onClick={() => copyText(item.key, "Key")}
          className="group/key mt-0.5 inline-flex max-w-full items-center gap-1 rounded text-left font-mono text-xs text-muted-foreground hover:text-foreground"
          aria-label={`Copy key ${item.key}`}
        >
          <span className="break-all">{item.key}</span>
          <Copy className="size-3 shrink-0 opacity-50 group-hover/key:opacity-100" aria-hidden />
        </button>
        {item.description && <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{item.description}</p>}
      </div>

      <div className="min-w-0 rounded-xl bg-muted/40 px-3 py-2 md:bg-transparent md:p-0 md:pt-0.5">
        <ValueView
          item={item}
          revealed={revealed}
          onReveal={() => setRevealed((r) => !r)}
          expanded={expanded}
          onExpand={() => setExpanded((e) => !e)}
          onToggle={onToggle}
          toggling={toggling}
        />
        {showDefault && (
          <p className="mt-1 truncate text-xs text-muted-foreground" title={platformValue}>
            Platform default: {formatValue(platformValue, item.kind, item.key)}
          </p>
        )}
      </div>

      <div className="absolute right-3 top-3 flex flex-col gap-1 md:static">
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${item.label}`} onClick={onEdit}>
          <Pencil />
        </Button>
        {onReset && (
          <Button variant="ghost" size="icon-sm" aria-label={`Reset ${item.label} to the platform default`} title="Reset to default" onClick={onReset}>
            <RotateCcw />
          </Button>
        )}
      </div>

      {expanded && item.kind === "json" && (
        <div className="md:col-span-3">
          <JsonBlock value={item.value} label={item.label} />
        </div>
      )}
    </li>
  );
}
