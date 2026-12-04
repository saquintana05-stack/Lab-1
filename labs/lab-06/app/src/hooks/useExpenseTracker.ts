"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Tracker, TrackerSnapshot } from "@/lib/tracker";

const serverSnapshot = (): TrackerSnapshot => ({ status: "loading" });

/** Starts loading the tracker's saved data and re-renders as it changes. */
export function useExpenseTracker(tracker: Tracker): TrackerSnapshot {
  useEffect(() => {
    void tracker.load();
  }, [tracker]);

  return useSyncExternalStore(tracker.subscribe, tracker.getSnapshot, serverSnapshot);
}
