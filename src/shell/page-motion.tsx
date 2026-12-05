"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { usePageMotionPaused } from "../shared/motion/motion-state";

export function PageMotion({ children }: { children: ReactNode }) {
  const paused = usePageMotionPaused();
  const container = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const shownPathname = useRef<string | null>(null);

  useEffect(() => {
    const root = container.current;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    if (!pathname || !root || preference.matches || paused) return;
    const animations = new Set<Animation>();
    const animate = (element: Element, keyframes: Keyframe[], duration: number) => {
      const animation = element.animate(keyframes, { duration, easing: "ease-out" });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    };
    // The first paint of a document is never faded: that would hold the heading, which is the
    // largest contentful paint, behind an opacity animation. Only client navigations fade in.
    if (shownPathname.current !== null && shownPathname.current !== pathname) {
      animate(root, [{ opacity: 0.94 }, { opacity: 1 }], 180);
    }
    shownPathname.current = pathname;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          if (!preference.matches && entry.boundingClientRect.top > 0) {
            animate(
              entry.target,
              [
                { opacity: 0.85, transform: "translateY(8px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              240,
            );
          }
        }
      },
      { threshold: 0.05 },
    );
    root.querySelectorAll("section.section, section.section-tight").forEach((section) => {
      observer.observe(section);
    });
    const cancel = () => {
      observer.disconnect();
      for (const animation of animations) animation.cancel();
      animations.clear();
    };
    preference.addEventListener("change", cancel);
    return () => {
      cancel();
      preference.removeEventListener("change", cancel);
    };
  }, [pathname, paused]);

  return <div ref={container}>{children}</div>;
}
