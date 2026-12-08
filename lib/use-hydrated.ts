import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false during SSR and the hydration pass, true once React owns the page.
 * Gate form submit buttons on it: a click before hydration falls through to a
 * native GET submit, which reloads the page and replaces the query string,
 * silently dropping an invite's `?next=/join/[token]`. Found by running e2e
 * against hosted staging, where the JS takes longer to arrive (2026-12-08).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
