import type { ReactNode } from "react";
import { buttonVariants } from "@/shared/ui/button";
import styles from "./tech-constellation.module.css";

/**
 * The full technology list. From 48rem up it is always open. On a phone it stays collapsed until
 * the visitor ticks the toggle: its chips are `display: none`, so they add no tab stops, no
 * accessibility-tree nodes and no scrolling, and the curated preview stands in for it. A native
 * checkbox keeps the toggle keyboard accessible with no client JavaScript.
 */
export function CollapsibleCatalogue({
  id,
  children,
  preview,
  expandLabel,
  collapseLabel,
}: {
  id: string;
  children: ReactNode;
  /** The curated chips a phone sees while the list is collapsed. */
  preview: ReactNode;
  expandLabel: string;
  collapseLabel: string;
}) {
  const panelId = `${id}-panel`;
  return (
    <div className={styles.collapsible}>
      <input
        aria-controls={panelId}
        className={`sr-only ${styles.toggleInput}`}
        id={id}
        type="checkbox"
      />
      <div className={styles.preview}>{preview}</div>
      <label className={`${buttonVariants({ variant: "outline" })} ${styles.toggle}`} htmlFor={id}>
        <span className={styles.expand}>{expandLabel}</span>
        <span className={styles.collapse}>{collapseLabel}</span>
      </label>
      <div className={styles.panel} id={panelId}>
        {children}
      </div>
    </div>
  );
}
