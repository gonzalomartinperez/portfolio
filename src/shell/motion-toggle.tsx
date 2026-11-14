"use client";

import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { setStoredMotionPaused, useMotionPreference } from "../shared/motion/motion-preference";
import { setPageMotionPaused } from "../shared/motion/motion-state";
import styles from "./motion-toggle.module.css";

/**
 * Lets visitors pause decorative motion (WCAG 2.2.2). The stored choice and a system
 * reduced-motion preference, including one that changes while the page is open, both feed the
 * shared page-motion state.
 */
export function MotionToggle({ label }: { label: string }) {
  const { paused, systemReduced } = useMotionPreference();

  useEffect(() => {
    setPageMotionPaused(paused);
    document.documentElement.dataset.motion = paused ? "paused" : "running";
  }, [paused]);

  return (
    <Button
      aria-label={label}
      aria-pressed={paused}
      className={styles.toggle}
      disabled={systemReduced}
      onClick={() => setStoredMotionPaused(!paused)}
      size="icon"
      variant="outline"
    >
      <svg aria-hidden="true" fill="currentColor" height="16" viewBox="0 0 24 24" width="16">
        <path className={styles.pause} d="M7 4h4v16H7zM13 4h4v16h-4z" />
        <path className={styles.play} d="M7 4l13 8-13 8z" />
      </svg>
    </Button>
  );
}
