"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

type ViewMode = "admin" | "user";

interface ViewModeContextValue {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  isAdminView: boolean;
}

const ViewModeContext = createContext<ViewModeContextValue>({
  viewMode: "admin",
  setViewMode: () => {},
  isAdminView: true,
});

const STORAGE_KEY = "view-mode";

function getStoredViewMode(): ViewMode {
  if (typeof window === "undefined") return "admin";
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "user" || stored === "admin") return stored;
  return "admin";
}

export function ViewModeProvider({ children }: { children: React.ReactNode }) {
  const viewMode = useSyncExternalStore(subscribeViewMode, getStoredViewMode, () => "admin" as ViewMode);

  const handleSetViewMode = (mode: ViewMode) => {
    localStorage.setItem(STORAGE_KEY, mode);
    window.dispatchEvent(new Event("feedback-view-mode"));
  };

  const isAdminView = viewMode === "admin";

  return (
    <ViewModeContext.Provider
      value={{
        viewMode,
        setViewMode: handleSetViewMode,
        isAdminView,
      }}
    >
      {children}
    </ViewModeContext.Provider>
  );
}

function subscribeViewMode(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("feedback-view-mode", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("feedback-view-mode", listener);
  };
}

export function useViewMode() {
  return useContext(ViewModeContext);
}
