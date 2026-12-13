"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Light / dark theme, chosen in Settings and remembered in this browser (guests too).
 * "system" means no choice: the colors follow the computer's own light/dark setting.
 * The choice is applied as <html data-theme="light|dark">; globals.css does the rest.
 */
export type Theme = "light" | "dark" | "system";

export const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: "light", label: "Light", hint: "Always light" },
  { value: "dark", label: "Dark", hint: "Always dark" },
  { value: "system", label: "Match my system", hint: "Follows your computer's setting" },
];

const KEY = "code-vault-theme";
const CHANGE_EVENT = "code-vault-theme-change";

function readTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  return saved === "light" || saved === "dark" ? saved : "system";
}

function applyTheme(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

/**
 * Runs in <head> before the page is drawn (see layout.tsx), so a saved dark theme never
 * flashes light first. It's a fixed string with no user data in it.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

function subscribe(onChange: () => void) {
  // Another tab changing the theme fires "storage"; this tab fires our own event.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      applyTheme(readTheme());
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useTheme() {
  // On the server there's no saved choice yet, so it renders as "system" and corrects on load.
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);

  const setTheme = useCallback((next: Theme) => {
    if (next === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    applyTheme(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { theme, setTheme };
}
