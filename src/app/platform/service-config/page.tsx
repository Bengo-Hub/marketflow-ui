"use client";

import { useMemo, useState } from "react";
import { Cog, Plus, SearchX } from "lucide-react";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CapsuleTabs, ConfirmDialog, EmptyState, ErrorState, ListSearchInput, PageHeader } from "@/components/ui-kit";
import { CREATIVE_SETTINGS } from "@/components/platform/creative-settings-card";
import { SectionPanel } from "@/components/platform/service-config/section-panel";
import { SettingDialog, type SettingDraft } from "@/components/platform/service-config/setting-dialog";
import { useAdminTenants, useResetServiceConfig, useServiceConfig, useUpsertServiceConfig } from "@/hooks/use-admin";
import { filterGroups, groupSettings, type ConfigItem, type ConfigSection } from "@/lib/service-config-sections";
import { toggleBool } from "@/lib/service-config-values";
import { cn } from "@/lib/utils";

type Scope = "platform" | "tenant";

/** Platform defaults and per-tenant overrides for marketflow-api service settings (/admin/service-config). */
export default function ServiceConfigPage() {
  const [scope, setScope] = useState<Scope>("platform");
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SettingDraft | null>(null);
  const [openState, setOpenState] = useState<Record<string, boolean>>({});
  const [overridesOnly, setOverridesOnly] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [resetting, setResetting] = useState<ConfigItem | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const search = useDebouncedSearch();

  const tenants = useAdminTenants();
  const activeTenant = scope === "tenant" ? tenantId : null;
  const list = useServiceConfig(activeTenant);
  // The platform list doubles as "what an override replaces" on the tenant tab (same cached query).
  const platformList = useServiceConfig(null);
  const upsert = useUpsertServiceConfig(activeTenant);
  const reset = useResetServiceConfig(activeTenant);
  const waitingForTenant = scope === "tenant" && !tenantId;
  const tenantScope = scope === "tenant" && !!tenantId;
  const tenantName = tenantScope ? tenants.data?.find((t) => t.id === tenantId)?.name ?? "this tenant" : undefined;

  const groups = useMemo(
    () => (waitingForTenant ? [] : groupSettings(list.data ?? [], CREATIVE_SETTINGS)),
    [list.data, waitingForTenant],
  );
  const visible = useMemo(
    () => filterGroups(groups, search.term, tenantScope && overridesOnly),
    [groups, search.term, tenantScope, overridesOnly],
  );
  const platformValues = useMemo(
    () => new Map((platformList.data ?? []).map((c) => [c.config_key, c.config_value])),
    [platformList.data],
  );

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const shown = visible.reduce((n, g) => n + g.items.length, 0);
  const overrideTotal = groups.reduce((n, g) => n + g.overrides, 0);
  const filtering = !!search.term || (tenantScope && overridesOnly);

  // A search opens every section with a match (until folded during that search); otherwise
  // system sections start folded.
  const filterKey = `${search.term}|${overridesOnly}`;
  const [foldedInSearch, setFoldedInSearch] = useState<{ key: string; ids: Record<string, boolean> }>({ key: "", ids: {} });
  const isOpen = (s: ConfigSection) =>
    filtering ? !(foldedInSearch.key === filterKey && foldedInSearch.ids[s.id]) : (openState[s.id] ?? !s.system);
  const setOpen = (id: string, open: boolean) => {
    if (filtering) {
      setFoldedInSearch((f) => ({ key: filterKey, ids: { ...(f.key === filterKey ? f.ids : {}), [id]: !open } }));
    } else {
      setOpenState((o) => ({ ...o, [id]: open }));
    }
  };

  const jumpTo = (id: string) => {
    setOpen(id, true);
    setActiveId(id);
    requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(`sc-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  };

  const toggle = (item: ConfigItem) => {
    setTogglingKey(item.key);
    upsert.mutate({ key: item.key, value: toggleBool(item.value) }, { onSettled: () => setTogglingKey(null) });
  };

  const save = (body: { key: string; value: string; description?: string }) => {
    upsert.mutate(body, { onSuccess: () => setDraft(null) });
  };

  const clearFilters = () => {
    search.setValue("", { immediate: true });
    setOverridesOnly(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Cog />}
        title="System settings"
        description="How MarketFlow works for everyone. A setting made for one business wins over the one for all."
        actions={
          <Button disabled={waitingForTenant} onClick={() => setDraft({ mode: "new" })}>
            <Plus />
            Add setting
          </Button>
        }
      />

      <div className="glass flex flex-col gap-3 rounded-[1.25rem] p-3 sm:p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <CapsuleTabs<Scope>
            label="Scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "platform", label: "Platform defaults" },
              { value: "tenant", label: "Tenant overrides" },
            ]}
          />
          {scope === "tenant" && (
            <div className="w-full sm:w-72">
              <SearchableCombobox
                options={(tenants.data ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.slug})` }))}
                value={tenantId ?? ""}
                onChange={(v: string) => setTenantId(v || null)}
                placeholder={tenants.isLoading ? "Loading tenants..." : "Choose a tenant"}
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
          {tenantScope && (
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
              <Switch checked={overridesOnly} onCheckedChange={(v) => setOverridesOnly(!!v)} />
              Overrides only
            </label>
          )}
          <ListSearchInput search={search} label="Search settings" placeholder="Search keys, names, descriptions" />
        </div>
      </div>

      {list.isError && (
        <div className="glass rounded-[1.25rem]">
          <ErrorState onRetry={() => void list.refetch()} />
        </div>
      )}

      {waitingForTenant && (
        <div className="glass rounded-[1.25rem]">
          <EmptyState icon={<Cog />} title="Choose a tenant" description="Pick a tenant to see its settings and change its overrides." />
        </div>
      )}

      {!waitingForTenant && list.isLoading && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]" aria-busy>
          <div className="hidden h-72 animate-pulse rounded-[1.25rem] bg-muted lg:block" />
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-40 animate-pulse rounded-[1.25rem] bg-muted" />
            ))}
          </div>
        </div>
      )}

      {!waitingForTenant && !list.isLoading && !list.isError && total === 0 && (
        <div className="glass rounded-[1.25rem]">
          <EmptyState icon={<Cog />} title="No settings yet" description="Add a setting to override the service's built-in default." />
        </div>
      )}

      {total > 0 && (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {filtering
              ? `Showing ${shown} of ${total} settings.`
              : `${total} settings in ${groups.length} sections.`}
            {tenantScope && ` ${tenantName} overrides ${overrideTotal}.`}
          </p>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
            <nav aria-label="Sections" className="-mx-1 min-w-0 lg:sticky lg:top-24 lg:mx-0">
              <ul className="flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-hide lg:flex-col lg:gap-0.5 lg:overflow-visible lg:p-0">
                {visible.map(({ section, items, overrides }) => {
                  const Icon = section.icon;
                  const active = activeId === section.id;
                  return (
                    <li key={section.id} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => jumpTo(section.id)}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "flex min-h-10 w-full items-center gap-2 whitespace-nowrap rounded-xl border border-border/60 bg-background/60 px-3 text-left text-sm hover:bg-accent lg:border-transparent lg:bg-transparent",
                          active && "border-primary/30 bg-primary/10 text-primary lg:bg-primary/10",
                        )}
                      >
                        <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
                        <span className={cn("min-w-0 flex-1 lg:truncate", section.system && "text-muted-foreground")}>{section.title}</span>
                        {tenantScope && overrides > 0 && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label={`${overrides} overrides`} />}
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{items.length}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="min-w-0 space-y-4">
              {visible.length === 0 ? (
                <div className="glass rounded-[1.25rem]">
                  <EmptyState
                    icon={<SearchX />}
                    title="No settings match"
                    description={search.term ? `Nothing matches "${search.term}". Try part of a key, like budget or lead_response.` : "This tenant has no overrides yet."}
                    action={
                      <Button variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    }
                  />
                </div>
              ) : (
                visible.map((g) => (
                  <SectionPanel
                    key={g.section.id}
                    group={g}
                    open={isOpen(g.section)}
                    onOpenChange={(o) => setOpen(g.section.id, o)}
                    tenantScope={tenantScope}
                    platformValues={platformValues}
                    onEdit={(item) => setDraft({ mode: "edit", item })}
                    onToggle={toggle}
                    togglingKey={togglingKey}
                    onReset={setResetting}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!resetting}
        onOpenChange={(o) => !o && setResetting(null)}
        title="Reset to the platform default?"
        description={resetting ? `${tenantName ?? "This tenant"} stops overriding ${resetting.label} and uses the platform default again.` : ""}
        confirmLabel="Reset to default"
        pending={reset.isPending}
        onConfirm={() => resetting && reset.mutate(resetting.key, { onSuccess: () => setResetting(null) })}
      />

      <SettingDialog draft={draft} onClose={() => setDraft(null)} onSave={save} saving={upsert.isPending} tenantName={tenantName} />
    </div>
  );
}
