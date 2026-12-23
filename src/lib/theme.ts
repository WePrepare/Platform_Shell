/**
 * Light or dark, one setting for the page.
 *
 * Light is the default (the Figma design); dark stays a first-class choice.
 * It was dark until the Figma design: (2026-10-03): it is how the products students already
 * think of as premium present themselves (Linear, Vercel, Raycast), and the
 * dark token set was designed alongside the light one, not inverted from it.
 * Light stays a first-class choice — a projector in a bright room wants it —
 * and `?theme=light` is a link that opens the demo in it.
 */
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const KEY = "ai.theme";
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* storage blocked: fall through to the system setting */
  }
  // Nothing chosen yet: follow the visitor's system setting. Light stays the fallback.
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

let current: Theme = read();

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  // The browser's bar takes the page's colour, also when the student's choice differs from the system's
  // (A72, Canopy): index.html's two theme-color tags only follow the system setting.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = theme === "dark" ? "#0c1110" : "#f7f8f4";
  }
}

export function getTheme(): Theme {
  return current;
}

export function setTheme(theme: Theme): void {
  current = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* the choice still holds for this page */
  }
  apply(theme);
  listeners.forEach((listener) => listener());
}

/** The toggle switches the theme at once. */
export function toggleTheme(): void {
  // Round 3 (2026-12-10): the theme changes at once, like everything else; no cross-fade.
  setTheme(current === "dark" ? "light" : "dark");
}

/** Before the first paint: a `?theme=` link wins, then the saved choice. */
export function initTheme(): void {
  try {
    const asked = new URLSearchParams(window.location.search).get("theme");
    if (asked === "dark" || asked === "light") {
      setTheme(asked);
      return;
    }
  } catch {
    /* no URL to read */
  }
  apply(current);
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getTheme,
    () => "dark" as Theme,
  );
}
