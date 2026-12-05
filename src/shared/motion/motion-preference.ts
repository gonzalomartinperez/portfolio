"use client";

import { useSyncExternalStore } from "react";
import { motionStorageKey, reducedMotionQuery, resolveMotionPaused } from "./motion-storage";

const listeners = new Set<() => void>();

function readStored(): string | null {
  try {
    return window.localStorage.getItem(motionStorageKey);
  } catch {
    return null;
  }
}

const getSystemReduced = () => window.matchMedia(reducedMotionQuery).matches;
const getPaused = () => resolveMotionPaused(readStored(), getSystemReduced());
const getServerSnapshot = () => false;

function subscribe(listener: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  listeners.add(listener);
  media.addEventListener("change", listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
    window.removeEventListener("storage", listener);
  };
}

export function useMotionPreference() {
  return {
    paused: useSyncExternalStore(subscribe, getPaused, getServerSnapshot),
    systemReduced: useSyncExternalStore(subscribe, getSystemReduced, getServerSnapshot),
  };
}

/** Stores the visitor's explicit choice; a system reduced-motion setting still wins. */
export function setStoredMotionPaused(value: boolean) {
  try {
    if (value) window.localStorage.setItem(motionStorageKey, "paused");
    else window.localStorage.removeItem(motionStorageKey);
  } catch {
    // Without storage the choice only lasts for this page view.
  }
  for (const listener of listeners) listener();
}
