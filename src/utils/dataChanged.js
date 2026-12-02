/**
 * "Saved data changed" signal. Pages cache loaded devotees/records for a
 * short time to stay fast; after any successful save, delete or upload the
 * writer calls notifyDataChanged() so the next read (a list, a report, an
 * export) loads fresh data instead of showing the old values.
 */
const EVENT = "sadhana:data-changed";

export function notifyDataChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function onDataChanged(handler) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
