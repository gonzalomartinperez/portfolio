"use client";

import { type KeyboardEvent, useEffect, useRef } from "react";
import { rovingTarget } from "@/shared/navigation/roving-focus";

const NAVIGATION_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);
const ITEMS = "a[href], button:not(:disabled)";

/**
 * Collapses a group of links and buttons into one tab stop (WAI-ARIA APG roving tabindex).
 *
 * The server markup keeps every control tabbable, so the page still works without JavaScript.
 * After mount the focused control, or else the current page, keeps `tabindex="0"` and the rest
 * get `-1`; arrow keys, Home and End move focus inside the group. A mutation observer follows
 * controls that become disabled or enabled (the motion toggle under a system preference).
 */
export function useRovingTabindex<T extends HTMLElement>(refresh: unknown) {
  const group = useRef<T>(null);

  // `refresh` is not read here: it re-runs the effect when the route changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` only triggers the resync.
  useEffect(() => {
    const element = group.current;
    if (!element) return;
    const sync = () => syncRovingTabindex(element);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(element, {
      attributes: true,
      attributeFilter: ["disabled", "aria-current"],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [refresh]);

  const onFocus = () => {
    if (group.current) syncRovingTabindex(group.current);
  };

  const onKeyDown = (event: KeyboardEvent<T>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !group.current) return;
    const items = rovingItems(group.current);
    const current = items.indexOf(event.target as HTMLElement);
    if (current < 0 || !NAVIGATION_KEYS.has(event.key)) return;
    // Suppress scrolling even at an end, where the target is unchanged.
    event.preventDefault();
    const target = rovingTarget(event.key, current, items.length);
    if (target !== null) items[target]?.focus();
  };

  return { ref: group, onFocus, onKeyDown };
}

function rovingItems(group: HTMLElement): HTMLElement[] {
  return Array.from(group.querySelectorAll<HTMLElement>(ITEMS));
}

/** Gives `tabindex="0"` to the focused control, else the current page, else the first control. */
export function syncRovingTabindex(group: HTMLElement) {
  const items = rovingItems(group);
  const active =
    items.find((item) => item === document.activeElement) ??
    items.find((item) => item.getAttribute("aria-current") !== null) ??
    items[0];
  for (const item of items) {
    const value = item === active ? "0" : "-1";
    if (item.getAttribute("tabindex") !== value) item.setAttribute("tabindex", value);
  }
}
