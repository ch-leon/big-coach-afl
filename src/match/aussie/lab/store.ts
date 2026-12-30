// src/match/aussie/lab/store.ts — the two or three things the lab remembers on this device. Shared as a
// page in a locked-down frame there is no storage at all, and asking for it throws: then it remembers
// until the page is closed, and nothing else changes.
const PREFIX = 'aussie-lab-';
const forNow = new Map<string, string>();

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key) ?? forNow.get(key) ?? null;
  } catch {
    return forNow.get(key) ?? null;
  }
}
export function remember(key: string, value: string): void {
  forNow.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Not kept, but it still works.
  }
}
