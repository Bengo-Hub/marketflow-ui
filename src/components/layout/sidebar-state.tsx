"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/** Element id of the app sidebar, for the header menu button's aria-controls. */
export const SIDEBAR_ID = "app-sidebar";

interface SidebarState {
  /** Phone and tablet drawer (below 1024px). */
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  /** Desktop icon rail. */
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

const SidebarStateContext = createContext<SidebarState | null>(null);

/** Holds the shared AppSidebar's drawer and rail state for the header button and the bottom nav. */
export function SidebarStateProvider({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const value = useMemo(() => ({ mobileOpen, setMobileOpen, collapsed, setCollapsed }), [mobileOpen, collapsed]);
  return <SidebarStateContext.Provider value={value}>{children}</SidebarStateContext.Provider>;
}

export function useSidebarState(): SidebarState {
  const ctx = useContext(SidebarStateContext);
  if (!ctx) throw new Error("useSidebarState must be used inside SidebarStateProvider");
  return ctx;
}
