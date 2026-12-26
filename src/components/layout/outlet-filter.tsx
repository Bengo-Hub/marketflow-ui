'use client';

import { useAuthStore } from '@/store/auth-store';
import { attachOutletIdGetter, currentAccessToken } from '@/lib/api/client';
import { useOutletFilterStore } from '@/store/outlet-filter';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Store, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { AUTH_API_URL } from '@/lib/urls';

interface OutletListItem {
  id: string;
  code: string;
  name: string;
  use_case?: string;
  is_hq?: boolean;
  status?: string;
}

async function fetchOutlets(accessToken: string, tenantSlug: string): Promise<OutletListItem[]> {
  const res = await fetch(`${AUTH_API_URL}/api/v1/tenants/${tenantSlug}/outlets`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const data = await res.json();
  const list: OutletListItem[] = Array.isArray(data) ? data : data.outlets ?? data.data ?? [];
  return list.filter((o) => o.status !== 'archived');
}

/**
 * OutletFilter — branch/outlet selector for marketflow-ui.
 * Visible for HQ users, admins, and platform owners. Hidden for regular staff.
 * Syncs the selected outlet to X-Outlet-ID header via attachOutletIdGetter.
 */
export function OutletFilter({ className }: { className?: string }) {
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);

  // Someone limited to certain outlets switches among theirs, with no All Outlets choice since the
  // API answers with one outlet only. Reading the claim only shapes this picker.
  const accessToken = session?.accessToken;
  const outletLimit = useMemo<string[]>(() => {
    try {
      const claims = JSON.parse(atob((accessToken ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return Array.isArray(claims.outlet_ids) ? claims.outlet_ids : [];
    } catch {
      return [];
    }
  }, [accessToken]);
  const limited = outletLimit.length > 0;

  const canFilter = !!(
    limited ||
    user?.isPlatformOwner ||
    user?.isSuperUser ||
    (user?.roles as string[])?.some((r) => ['admin', 'superuser', 'manager'].includes(r))
  );

  const { selectedOutlet, outlets, setOutlets, selectOutlet, clearOutlet, outletIdHeader } = useOutletFilterStore();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const slug = user?.tenantSlug || '';

  const { data: fetched = [] } = useQuery<OutletListItem[]>({
    queryKey: ['outlet_list', slug],
    queryFn: async () => fetchOutlets((await currentAccessToken()) ?? '', slug),
    enabled: canFilter && !!session?.accessToken && !!slug && !user?.isPlatformOwner,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (fetched.length > 0) {
      setOutlets(
        fetched.map((o) => ({
          id: o.id,
          code: o.code,
          name: o.name,
          useCase: o.use_case,
          isHq: o.is_hq,
        }))
      );
    }
  }, [fetched, setOutlets]);

  // The outlet restored after a reload carries only its id: take its details from the list.
  useEffect(() => {
    if (!selectedOutlet || selectedOutlet.name) return;
    const full = outlets.find((o) => o.id === selectedOutlet.id);
    if (full) selectOutlet(full);
  }, [outlets, selectedOutlet, selectOutlet]);

  // With no All Outlets for them, always have one of their outlets chosen so the label is true.
  useEffect(() => {
    if (!limited || (selectedOutlet && outletLimit.includes(selectedOutlet.id))) return;
    const first = outlets.find((o) => outletLimit.includes(o.id));
    if (first) selectOutlet(first);
  }, [limited, outletLimit, outlets, selectedOutlet, selectOutlet]);

  // Query keys do not carry the outlet (it travels in a header), so a switch reloads everything.
  const queryClient = useQueryClient();
  const appliedOutlet = useRef(selectedOutlet?.id ?? null);
  useEffect(() => {
    const id = selectedOutlet?.id ?? null;
    if (appliedOutlet.current === id) return;
    appliedOutlet.current = id;
    // The API client falls back to the stored outlet, so All Outlets must remove it.
    if (id) localStorage.setItem('marketflow-selected-outlet-id', id);
    else localStorage.removeItem('marketflow-selected-outlet-id');
    void queryClient.resetQueries();
  }, [selectedOutlet, queryClient]);

  // Register outlet ID getter so API interceptors always send X-Outlet-ID
  useEffect(() => {
    attachOutletIdGetter(outletIdHeader);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!canFilter || outlets.length === 0) return null;

  const filtered = search
    ? outlets.filter(
        (o) =>
          o.name.toLowerCase().includes(search.toLowerCase()) ||
          o.code.toLowerCase().includes(search.toLowerCase()),
      )
    : outlets;

  const label = selectedOutlet ? selectedOutlet.name : limited ? 'Select outlet' : 'All Outlets';
  const choices = limited ? filtered.filter((o) => outletLimit.includes(o.id)) : filtered;

  return (
    <div className={cn('relative', className)} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors min-w-40"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <Store className="size-4 text-muted-foreground shrink-0" />
        <span className="truncate flex-1 text-left">{label}</span>
        {selectedOutlet && !limited && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); clearOutlet(); }}
            className="p-0.5 rounded hover:bg-muted-foreground/20"
            aria-label="Clear outlet filter"
          >
            <X className="size-3" />
          </button>
        )}
        <ChevronDown className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setSearch(''); }} aria-hidden />
          <div className="absolute left-0 top-full mt-1 z-50 w-64 rounded-xl border border-border bg-popover shadow-xl flex flex-col">
            {outlets.length > 5 && (
              <div className="p-2 border-b border-border">
                <input
                  autoFocus
                  placeholder="Search outlets…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-accent/30 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            )}

            {!limited && <button
              type="button"
              onClick={() => { clearOutlet(); setOpen(false); setSearch(''); }}
              className={cn(
                'flex items-center gap-2 w-full text-left px-3 py-2.5 text-sm font-medium hover:bg-muted transition-colors',
                !selectedOutlet && 'bg-primary/10 text-primary',
              )}
            >
              {!selectedOutlet ? <Check className="size-3.5 shrink-0" /> : <span className="size-3.5 shrink-0" />}
              All Outlets
            </button>}

            <div className="max-h-56 overflow-y-auto">
              {choices.map((o) => {
                const selected = selectedOutlet?.id === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => { selectOutlet(o); setOpen(false); setSearch(''); }}
                    className={cn(
                      'flex items-center gap-2 w-full text-left px-3 py-2.5 text-sm hover:bg-muted transition-colors',
                      selected && 'bg-primary/5',
                    )}
                  >
                    <span className={cn(
                      'size-3.5 shrink-0 rounded-full border flex items-center justify-center',
                      selected ? 'bg-primary border-primary' : 'border-border',
                    )}>
                      {selected && <span className="size-1.5 rounded-full bg-primary-foreground" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-medium">{o.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {o.code}{o.useCase ? ` · ${o.useCase}` : ''}{o.isHq ? ' · HQ' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
              {choices.length === 0 && (
                <div className="px-3 py-4 text-xs text-muted-foreground text-center">No outlets found</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
