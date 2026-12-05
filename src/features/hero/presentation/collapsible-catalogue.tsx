"use client";

import { type ReactNode, useId, useState, useSyncExternalStore } from "react";
import styles from "./tech-constellation.module.css";

const phone = "(width < 768px)";

function subscribe(onChange: () => void) {
  const query = matchMedia(phone);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * The full technology list. From 48rem up it is always open; on a phone it stays collapsed and
 * `inert` until the visitor opens it, so its chips add no tab stops and no scrolling; the curated
 * preview stands in for it until then.
 */
export function CollapsibleCatalogue({
  children,
  preview,
  expandLabel,
  collapseLabel,
}: {
  children: ReactNode;
  /** The curated chips a phone sees while the list is collapsed. */
  preview: ReactNode;
  expandLabel: string;
  collapseLabel: string;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const onPhone = useSyncExternalStore(
    subscribe,
    () => matchMedia(phone).matches,
    () => false,
  );
  return (
    <div className={styles.collapsible} data-expanded={expanded}>
      <div className={styles.preview}>{preview}</div>
      <button
        aria-controls={panelId}
        aria-expanded={expanded}
        className={styles.toggle}
        onClick={() => setExpanded((value) => !value)}
        type="button"
      >
        {expanded ? collapseLabel : expandLabel}
      </button>
      <div
        className={styles.panel}
        data-expanded={expanded}
        id={panelId}
        inert={onPhone && !expanded}
      >
        {children}
      </div>
    </div>
  );
}
