"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { todayWib } from "./format.ts";
import { defaultSettings } from "./reminders.ts";
import type { ReminderSettings } from "./reminders.ts";
import { seedEntries } from "./seed.ts";
import type { Entry } from "./types.ts";

const KEY = "pindai:v1";
const MAX_THUMBS = 12;

type Saved = {
  v: 1;
  entries: Entry[];
  /** Seed or saved entry id -> date it was marked paid. */
  paid: Record<string, string>;
  removed: string[];
  settings: ReminderSettings;
};

const empty = (): Saved => ({ v: 1, entries: [], paid: {}, removed: [], settings: defaultSettings });

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as Saved | null;
    if (raw && raw.v === 1 && Array.isArray(raw.entries)) return { ...empty(), ...raw, settings: { ...defaultSettings, ...raw.settings } };
  } catch {}
  return empty();
}

function persist(saved: Saved) {
  // Keep thumbnails only for the newest receipts so localStorage stays small.
  let thumbs = 0;
  const entries = saved.entries.map((entry) => (entry.thumb && ++thumbs > MAX_THUMBS ? { ...entry, thumb: undefined } : entry));
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved, entries }));
  } catch {
    localStorage.setItem(KEY, JSON.stringify({ ...saved, entries: entries.map((entry) => ({ ...entry, thumb: undefined })) }));
  }
}

/** The ledger: the business's generated history plus everything scanned in this browser. */
export function useLedger(clock?: number) {
  const [saved, setSaved] = useState<Saved>(empty);
  const [ready, setReady] = useState(false);
  const today = todayWib(clock ?? Date.now());

  useEffect(() => {
    setSaved(load());
    setReady(true);
  }, []);

  const update = useCallback((change: (prev: Saved) => Saved) => {
    setSaved((prev) => {
      const next = change(prev);
      persist(next);
      return next;
    });
  }, []);

  const seed = useMemo(() => seedEntries(today), [today]);

  const entries = useMemo(() => {
    const all = [...saved.entries, ...seed].filter((entry) => !saved.removed.includes(entry.id));
    return all
      .map((entry) => (saved.paid[entry.id] ? { ...entry, paidOn: saved.paid[entry.id]! } : entry))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.savedAt - a.savedAt));
  }, [saved, seed]);

  return {
    ready,
    today,
    entries,
    settings: saved.settings,
    add: (entry: Entry) => update((prev) => ({ ...prev, entries: [entry, ...prev.entries] })),
    markPaid: (id: string, on: string) => update((prev) => ({ ...prev, paid: { ...prev.paid, [id]: on } })),
    unmarkPaid: (id: string) =>
      update((prev) => {
        const paid = { ...prev.paid };
        delete paid[id];
        return { ...prev, paid };
      }),
    remove: (id: string) => update((prev) => ({ ...prev, entries: prev.entries.filter((entry) => entry.id !== id), removed: prev.entries.some((e) => e.id === id) ? prev.removed : [...prev.removed, id] })),
    setSettings: (settings: ReminderSettings) => update((prev) => ({ ...prev, settings })),
    reset: () => update(() => empty()),
  };
}

export type Ledger = ReturnType<typeof useLedger>;
