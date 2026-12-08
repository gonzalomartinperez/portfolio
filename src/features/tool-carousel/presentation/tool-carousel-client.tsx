"use client";

import { type Locale, localePath } from "@config/locales";
import { toolCarouselCopy } from "@content/tool-carousel-copy";
import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePageMotionPaused } from "../../../shared/motion/motion-state";
import { TechnologyMark } from "../../../shared/technology/technology-mark";
import {
  frameDelta,
  loopFraction,
  rebaseElapsed,
  seekElapsed,
  tileOffset,
} from "../domain/rail-motion";
import type { CarouselTechnology } from "../domain/rows";
import styles from "./tool-carousel.module.css";

type CarouselViewport = HTMLDivElement & {
  setCarouselDebugProgress?: (cycles: number) => void;
};

function TechnologyRow({
  tools,
  locale,
  direction,
  paused,
  animated,
  label,
}: {
  tools: CarouselTechnology[];
  locale: Locale;
  direction: -1 | 1;
  paused: boolean;
  animated: boolean;
  label: string;
}) {
  const viewport = useRef<CarouselViewport>(null);
  const rail = useRef<HTMLUListElement>(null);
  const motion = useRef<{ setRunning: (value: boolean) => void } | null>(null);
  const canRun = useRef(false);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [touched, setTouched] = useState(false);
  const running = animated && visible && !hidden && !paused && !hovered && !touched;

  useEffect(() => {
    canRun.current = running;
    motion.current?.setRunning(running);
  }, [running]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    const updateVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    const element = viewport.current;
    const list = rail.current;
    if (!animated || !element || !list || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const items = Array.from(list.children).filter(
      (item): item is HTMLElement => item instanceof HTMLElement,
    );
    let running = false;
    let frame = 0;
    let last = 0;
    let elapsed = 0;
    let duration = 1;
    let span = 0;
    let gap = 0;
    let positions: { left: number; width: number }[] = [];
    const paint = () => {
      const fraction = loopFraction(elapsed, duration);
      items.forEach((item, index) => {
        const x = tileOffset(positions[index], gap, span, direction, fraction);
        item.style.transform = `translate3d(${Math.round(x * 100) / 100}px,0,0)`;
      });
    };
    const tick = (now: number) => {
      const delta = frameDelta(now, last);
      last = now;
      elapsed += delta;
      paint();
      frame = requestAnimationFrame(tick);
    };
    const measure = () => {
      const previous = duration;
      for (const item of items) item.style.transform = "";
      gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
      span = list.scrollWidth + gap;
      positions = items.map((item) => ({ left: item.offsetLeft, width: item.offsetWidth }));
      const speed = matchMedia("(max-width: 640px)").matches ? 30 : 42;
      duration = span / speed;
      elapsed = rebaseElapsed(elapsed, previous, duration);
      paint();
    };
    const setRunning = (value: boolean) => {
      running = value;
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (value) frame = requestAnimationFrame(tick);
    };
    motion.current = { setRunning };
    measure();
    if (new URLSearchParams(window.location.search).get("carouselDebug") === "1") {
      element.setCarouselDebugProgress = (cycles) => {
        if (!Number.isFinite(cycles) || running) return;
        elapsed = seekElapsed(cycles, duration);
        paint();
      };
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    setRunning(canRun.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      delete element.setCarouselDebugProgress;
      motion.current = null;
      for (const item of items) item.style.removeProperty("transform");
    };
  }, [animated, direction]);

  return (
    <div
      ref={viewport}
      className={styles.viewport}
      data-tool-row
      data-direction={direction === -1 ? "left" : "right"}
      data-motion={animated ? (running ? "running" : "paused") : "static"}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        setTouched(false);
      }}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse") setTouched(true);
      }}
      onPointerUp={() => setTouched(false)}
      onPointerCancel={() => setTouched(false)}
    >
      <ul ref={rail} className={styles.rail} aria-label={label}>
        {tools.map((tool) => (
          <li
            key={tool.id}
            data-tool-id={tool.id}
            data-category={tool.category}
            data-compact-label={tool.name.length > 20}
          >
            <Link className={styles.tile} href={`${localePath(locale, "/stack")}#tech-${tool.id}`}>
              <span className={styles.mark}>
                <TechnologyMark technology={tool} size={32} />
              </span>
              <span>
                {tool.name.split(" ").map((word, index) => (
                  <span key={word} className={styles.word}>
                    {index > 0 ? " " : ""}
                    {word}
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ToolCarouselClient({
  locale,
  rows,
  featured,
}: {
  locale: Locale;
  rows: CarouselTechnology[][];
  /** The curated brands shown first when motion is off. */
  featured: CarouselTechnology[];
}) {
  const copy = toolCarouselCopy[locale];
  const id = useId();
  const globalPaused = usePageMotionPaused();
  const [localPaused, setLocalPaused] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(true);
  const [keyboardGrid, setKeyboardGrid] = useState(false);
  const keyboardInput = useRef(false);
  const focusAfterGrid = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotionAllowed(!preference.matches);
    update();
    preference.addEventListener("change", update);
    const trackKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Tab") keyboardInput.current = true;
    };
    const trackPointer = () => {
      keyboardInput.current = false;
    };
    document.addEventListener("keydown", trackKeyboard);
    document.addEventListener("pointerdown", trackPointer);
    return () => {
      preference.removeEventListener("change", update);
      document.removeEventListener("keydown", trackKeyboard);
      document.removeEventListener("pointerdown", trackPointer);
    };
  }, []);

  useEffect(() => {
    const focused = keyboardGrid ? document.activeElement : focusAfterGrid.current;
    focusAfterGrid.current = null;
    if (!(focused instanceof HTMLElement)) return;
    const frame = requestAnimationFrame(() => {
      if (focused.isConnected) focused.scrollIntoView({ block: "center", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [keyboardGrid]);

  const total = rows.reduce((sum, row) => sum + row.length, 0);
  const rowsBlock = (
    <div id={`${id}-rows`} className={styles.rows}>
      {rows.map((tools, index) => (
        <TechnologyRow
          key={index === 0 ? "left" : "right"}
          tools={tools}
          locale={locale}
          direction={index === 0 ? -1 : 1}
          paused={localPaused || globalPaused}
          animated={motionAllowed && !keyboardGrid}
          label={`${copy.row} ${index + 1}`}
        />
      ))}
    </div>
  );

  return (
    <section
      className={`section-tight frame ${styles.section}`}
      aria-labelledby={`${id}-heading`}
      data-tool-carousel
      data-animated={motionAllowed && !keyboardGrid}
      onFocusCapture={(event) => {
        if (
          event.target.closest("[data-tool-row]") &&
          (keyboardInput.current || event.target.matches(":focus-visible"))
        ) {
          setKeyboardGrid(true);
        }
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          if (keyboardGrid && event.relatedTarget instanceof HTMLElement) {
            focusAfterGrid.current = event.relatedTarget;
          }
          setKeyboardGrid(false);
        }
      }}
    >
      <noscript>
        <style>{`
          .${styles.section}[data-animated="true"] .${styles.viewport} { overflow: visible; mask-image: none; }
          .${styles.section}[data-animated="true"] .${styles.rail} { display: grid; width: auto; }
          .${styles.section}[data-animated="true"] .${styles.rail} li { width: auto; will-change: auto; }
          .${styles.section}[data-animated="true"] .${styles.tile} { flex-direction: column; align-items: flex-start; }
          .${styles.section}[data-animated="true"] .${styles.tile} > span:last-child { white-space: normal; }
          .${styles.control} { display: none; }
        `}</style>
      </noscript>
      <div className={styles.header}>
        <div className="section-head">
          <h2 id={`${id}-heading`}>{copy.heading}</h2>
          <p>{copy.description}</p>
        </div>
        {motionAllowed && (
          <button
            type="button"
            className={styles.control}
            aria-label={localPaused ? copy.resume : copy.pause}
            aria-pressed={localPaused}
            aria-controls={`${id}-rows`}
            onClick={() => setLocalPaused((value) => !value)}
          >
            {localPaused ? (
              <Play size={18} aria-hidden="true" />
            ) : (
              <Pause size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {motionAllowed ? (
        rowsBlock
      ) : (
        // Reduced motion: a short curated list and a native disclosure instead of a 158-tile grid
        // that would stretch the page and sit in the keyboard order. Closed content is not focusable.
        <>
          <ul className={styles.rail} aria-label={copy.featured}>
            {featured.map((tool) => (
              <li key={tool.id} data-featured-id={tool.id}>
                <span className={styles.tile}>
                  <span className={styles.mark}>
                    <TechnologyMark technology={tool} size={32} />
                  </span>
                  <span>{tool.name}</span>
                </span>
              </li>
            ))}
          </ul>
          <details className={styles.all} data-tool-all>
            <summary className={styles.summary}>
              {copy.showAll} <span>({total})</span>
            </summary>
            {rowsBlock}
          </details>
        </>
      )}
      <Link className={styles.catalogue} href={localePath(locale, "/stack")}>
        {copy.catalogue}
        <span aria-hidden="true"> ↗</span>
      </Link>
    </section>
  );
}
