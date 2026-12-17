// The visitor's playbook, kept in the browser's storage so it's there on the next visit. On the server (and
// when storage is blocked) the playbook is empty.

import { useSyncExternalStore } from "react";
import { personnelSchema, playbookSchema, type PersonnelId, type Play } from "@situational-football/schemas";

const KEY = "situational-football:playbook";
const EMPTY: readonly Play[] = Object.freeze([]);

let cache: readonly Play[] | null = null;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The saved playbook, or an empty one if there's none or it doesn't parse. */
export function loadPlaybook(): readonly Play[] {
  if (cache) return cache;
  const raw = storage()?.getItem(KEY);
  let parsed: readonly Play[] = EMPTY;
  if (raw) {
    try {
      const result = playbookSchema.safeParse(JSON.parse(raw));
      if (result.success) parsed = result.data;
    } catch {
      // Not JSON: start over.
    }
  }
  cache = parsed;
  return parsed;
}

export function savePlaybook(plays: readonly Play[]) {
  cache = plays;
  try {
    storage()?.setItem(KEY, JSON.stringify(plays));
  } catch {
    // Storage full or blocked: the playbook still lasts until the page is closed.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The playbook, and a way to change it. */
export function usePlaybook(): [readonly Play[], (update: (plays: readonly Play[]) => readonly Play[]) => void] {
  const plays = useSyncExternalStore(subscribe, loadPlaybook, () => EMPTY);
  return [plays, (update) => savePlaybook(update(loadPlaybook()))];
}

// The personnel new plays start in, kept beside the playbook.

const PERSONNEL_KEY = "situational-football:default-personnel";
const personnelListeners = new Set<() => void>();

export function loadDefaultPersonnel(): PersonnelId {
  const parsed = personnelSchema.safeParse(storage()?.getItem(PERSONNEL_KEY));
  return parsed.success ? parsed.data : "11";
}

export function saveDefaultPersonnel(p: PersonnelId) {
  try {
    storage()?.setItem(PERSONNEL_KEY, p);
  } catch {
    // Blocked: it won't last past this page.
  }
  for (const l of personnelListeners) l();
}

function subscribePersonnel(listener: () => void) {
  personnelListeners.add(listener);
  const onStorage = (e: StorageEvent) => { if (e.key === PERSONNEL_KEY) listener(); };
  window.addEventListener("storage", onStorage);
  return () => {
    personnelListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The personnel new plays start in (11 until chosen), and a way to change it. */
export function useDefaultPersonnel(): [PersonnelId, (p: PersonnelId) => void] {
  return [useSyncExternalStore(subscribePersonnel, loadDefaultPersonnel, () => "11" as const), saveDefaultPersonnel];
}
