import { cloudEntrance, layoutCloud } from "../domain/cloud-layout";
import { scrollProgress } from "../domain/scroll-progress";
import { createFieldEngine, type FieldEngine } from "./field-engine";

export type SceneRuntime = {
  canvas: HTMLCanvasElement;
  sync(paused: boolean): void;
  activateAvatar(): void;
  dispose(): void;
  release(): void;
};
type Pulse = { age: number; avatar: boolean; origin: { x: number; y: number } };
type Handoff = {
  canvas: HTMLCanvasElement;
  engine: FieldEngine;
  elapsed: number;
  quality: number;
  progress: number;
  appliedProgress: number;
  pulse: Pulse | null;
  pulseCount: string | undefined;
};
let pendingHandoff: Handoff | undefined;
// A replacement Home in the same commit can claim GPU resources. Leaving Home
// disposes them before the next event-loop turn, without a global canvas.
function releaseEngine(handoff: Handoff) {
  pendingHandoff = handoff;
  queueMicrotask(() => {
    if (pendingHandoff !== handoff) return;
    pendingHandoff = undefined;
    handoff.engine.dispose();
    handoff.canvas.remove();
  });
}

type VisualNode = { element: HTMLElement | null; opacity: number; transform: string };
const visualNode = (element: HTMLElement | null): VisualNode => ({
  element,
  opacity: -1,
  transform: "",
});
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
/** C2-continuous easing: zero velocity and acceleration at both ends of a settle. */
const smoother = (value: number) => {
  const t = clamp(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const rounded = (value: number) => Math.round(value * 1000) / 1000;
/**
 * Logos settle in a wave, ordered by grid row and distance from the centre column. Every
 * window lies within 0.86–0.97, so the grid is complete before the scene reports settled.
 */
const toolkitSettle = { start: 0.86, spread: 0.04, duration: 0.07 } as const;

function paint(node: VisualNode, opacity: number, transform = "") {
  if (!node.element) return;
  const alpha = rounded(opacity);
  if (node.opacity !== alpha) {
    node.element.style.opacity = String(alpha);
    node.opacity = alpha;
  }
  if (node.transform !== transform) {
    node.element.style.transform = transform;
    node.transform = transform;
  }
}

export function mountScene(stage: HTMLElement, host: HTMLElement): SceneRuntime {
  const previous = pendingHandoff;
  pendingHandoff = undefined;
  const canvas =
    previous?.canvas ?? host.querySelector("canvas") ?? document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  host.replaceChildren(canvas);
  const engine = previous?.engine ?? createFieldEngine(canvas);
  try {
    return bindScene(stage, canvas, engine, previous);
  } catch (error) {
    engine.dispose();
    throw error;
  }
}

function bindScene(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  engine: FieldEngine,
  previous: Handoff | undefined,
): SceneRuntime {
  let paused = false;
  let onScreen = true;
  let frame = 0;
  let lastTime = 0;
  let elapsed = previous?.elapsed ?? 0;
  let quality = previous?.quality ?? 0;
  if (previous && quality > 0) stage.dataset.sceneQuality = String(quality);
  let sampleTime = 0;
  let sampleFrames = 0;
  let slowWindows = 0;
  let fastWindows = 0;
  let targetProgress = previous?.progress ?? 0;
  let visualProgress = targetProgress;
  let appliedProgress = -1;
  let touch: {
    x: number;
    y: number;
    scroll: number;
    time: number;
    id: number;
    avatar: boolean;
  } | null = null;
  let impulseUntil = 0;
  let pulse: Pulse | null = previous?.pulse ?? null;
  if (previous?.pulseCount) stage.dataset.scenePulseCount = previous.pulseCount;
  if (pulse) stage.dataset.scenePulse = pulse.avatar ? "avatar" : "sphere";
  const compact = matchMedia("(max-width: 767px)");
  const viewport = stage.querySelector<HTMLElement>("[data-scene-viewport]");
  const header = document.querySelector<HTMLElement>("header");
  const journey = stage.querySelector<HTMLElement>("[data-scene-journey]");
  const hero = visualNode(stage.querySelector<HTMLElement>("[data-scene-hero]"));
  let heroFocused = hero.element?.contains(document.activeElement) ?? false;
  const core = visualNode(stage.querySelector<HTMLElement>("[data-scene-core]"));
  const avatar = visualNode(stage.querySelector<HTMLElement>("[data-scene-avatar-art]"));
  const avatarButton = stage.querySelector<HTMLButtonElement>("[data-scene-avatar]");
  let copyView = visualNode(null);
  const backdrop = visualNode(stage.querySelector<HTMLElement>("[data-scene-backdrop]"));
  let cloudScale = 1;
  let cloudCenterY = 0;
  let readingHold = 0;
  const logos: {
    view: VisualNode;
    orbitX: number;
    orbitY: number;
    settledX: number;
    settledY: number;
    revealAt: number;
    settleAt: number;
  }[] = [];
  const parameters = new URLSearchParams(location.search);
  const requestedProgress = Number(parameters.get("sceneProgress"));
  const deterministic = parameters.has("sceneProgress") && Number.isFinite(requestedProgress);
  const fixedProgress = Math.min(1, Math.max(0, requestedProgress));
  const requestedTime = Number(parameters.get("sceneTime"));
  if (deterministic) engine.setTime(Number.isFinite(requestedTime) ? requestedTime : 0);
  else if (previous) engine.setTime(null);
  const cloud = stage.querySelector<HTMLElement>("[data-logo-cloud]");
  const seenBrands = new Set<string>();
  const sourceMarks = [...stage.querySelectorAll<HTMLElement>("[data-tech-icon]")].filter(
    (mark) => {
      const brand = mark.dataset.sceneBrand ?? mark.dataset.techIcon;
      if (!brand || seenBrands.has(brand)) return false;
      seenBrands.add(brand);
      return true;
    },
  );
  sourceMarks.forEach((source, index) => {
    if (!cloud) return;
    const item = document.createElement("div");
    item.className = "scene-logo";
    logos.push({
      view: visualNode(item),
      orbitX: 0,
      orbitY: 0,
      settledX: 0,
      settledY: 0,
      settleAt: toolkitSettle.start,
      revealAt: cloudEntrance.start + (index / sourceMarks.length) * cloudEntrance.stagger,
    });
    item.append(source.cloneNode(true));
    cloud.append(item);
  });
  const sourceCopy = stage.querySelector<HTMLElement>("[data-scene-copy]");
  if (cloud && sourceCopy) {
    const copy = sourceCopy.cloneNode(true) as HTMLElement;
    copy.className = "scene-cloud-copy";
    copy.removeAttribute("id");
    copy.querySelectorAll("[id]").forEach((element) => {
      element.removeAttribute("id");
    });
    cloud.append(copy);
    copyView = visualNode(copy);
  }
  // Last written values: unchanged attributes and styles are not rewritten every frame.
  const written = { settled: "", avatarDisabled: false, avatarVisibility: "" };
  const update = (value: number) => {
    if (appliedProgress === value) return;
    appliedProgress = value;
    stage.dataset.sceneProgress = value.toFixed(4);
    const settled = String(value >= 0.98);
    if (written.settled !== settled) {
      written.settled = settled;
      stage.dataset.sceneSettled = settled;
    }
    engine.setExpansion(value);
    paint(backdrop, ease((value - 0.35) / 0.2));
    paint(
      hero,
      heroFocused ? 1 : 1 - clamp(value / 0.2),
      heroFocused ? "none" : `translate3d(0,${rounded(value * -60)}px,0)`,
    );
    paint(core, 1 - clamp((value - 0.2) / 0.2));
    if (avatarButton) {
      const disabled = value >= 0.38;
      const visibility = value >= 0.4 ? "hidden" : "visible";
      if (written.avatarDisabled !== disabled || avatarButton.disabled !== disabled) {
        written.avatarDisabled = disabled;
        avatarButton.disabled = disabled;
      }
      if (written.avatarVisibility !== visibility) {
        written.avatarVisibility = visibility;
        avatarButton.style.visibility = visibility;
      }
    }
    if (viewport?.style.cursor) viewport.style.cursor = "";
    paint(
      copyView,
      ease((value - 0.55) / 0.15) * (1 - ease((value - 0.8) / 0.1)),
      `translate(-50%,-50%) translate3d(0,${rounded(cloudCenterY)}px,0)`,
    );
    for (const logo of logos) {
      const reveal = ease((value - logo.revealAt) / cloudEntrance.duration);
      const settle = smoother((value - logo.settleAt) / toolkitSettle.duration);
      // A shallow arc to the side of the straight path keeps neighbouring flights apart.
      const dx = logo.settledX - logo.orbitX;
      const dy = logo.settledY - logo.orbitY;
      const distance = Math.hypot(dx, dy) || 1;
      const arc = Math.sin(settle * Math.PI) * Math.min(36, distance * 0.12);
      const x = rounded(logo.orbitX + dx * settle - (dy / distance) * arc);
      const y = rounded(
        logo.orbitY + dy * settle + (dx / distance) * arc + (1 - reveal) * cloudEntrance.offset,
      );
      paint(
        logo.view,
        reveal,
        `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${rounded((0.5 + reveal * 0.5) * (cloudScale + (1 - cloudScale) * settle))})`,
      );
    }
  };
  // Scroll progress of the journey: 0 when its top meets the viewport top, 1 after the pinned span.
  let journeyStart = 0;
  let journeyLength = 1;
  const measureJourney = () => {
    const box = (journey ?? stage).getBoundingClientRect();
    journeyStart = box.top + scrollY;
    journeyLength = Math.max(
      1,
      (journey?.offsetHeight ?? innerHeight * 3) -
        (viewport?.offsetHeight ?? innerHeight) -
        readingHold,
    );
    targetProgress = scrollProgress(scrollY, journeyStart, journeyLength);
  };
  const onScroll = () => {
    targetProgress = scrollProgress(scrollY, journeyStart, journeyLength);
  };
  addEventListener("scroll", onScroll, { passive: true });
  measureJourney();
  const measureQuality = (delta: number) => {
    sampleTime += delta;
    sampleFrames += 1;
    if (sampleTime < 3) return;
    const averageMs = (sampleTime * 1000) / sampleFrames;
    slowWindows = averageMs > (compact.matches ? 37 : 23) ? slowWindows + 1 : 0;
    fastWindows = averageMs < (compact.matches ? 22 : 18) ? fastWindows + 1 : 0;
    const next =
      slowWindows >= 2
        ? Math.min(2, quality + 1)
        : fastWindows >= 5
          ? Math.max(0, quality - 1)
          : quality;
    if (next !== quality) {
      quality = next;
      engine.setQuality(quality);
      stage.dataset.sceneQuality = String(quality);
      slowWindows = 0;
      fastWindows = 0;
    }
    sampleTime = 0;
    sampleFrames = 0;
  };
  const paintPulse = (phase: number) => {
    if (pulse?.avatar) {
      const lift = Math.sin(phase * Math.PI) ** 2 * Math.exp(-phase * 1.4) * 2;
      const tilt = Math.sin(phase * Math.PI * 2) * lift;
      paint(
        avatar,
        1,
        `perspective(500px) translate3d(${rounded(6 * tilt)}px,${rounded(-18 * lift)}px,${rounded(70 * lift)}px) rotateX(${rounded(-12 * lift)}deg) rotateY(${rounded(30 * tilt)}deg) rotateZ(${rounded(-3 * tilt)}deg) scale(${rounded(1 + 0.16 * lift)})`,
      );
    }
  };
  const tick = (now: number) => {
    const rawDelta = lastTime ? (now - lastTime) / 1000 : 0;
    const delta = Math.min(rawDelta, 0.05);
    lastTime = now;
    elapsed += delta;
    visualProgress += (targetProgress - visualProgress) * (1 - Math.exp(-delta * 12));
    update(Math.round(Math.min(1, Math.max(0, visualProgress)) * 100000) / 100000);
    if (now > impulseUntil) {
      if (compact.matches) {
        engine.setPointer({
          x: Math.sin(elapsed * 0.31) * 0.65,
          y: Math.cos(elapsed * 0.23) * 0.5,
        });
      } else if (impulseUntil > 0) {
        engine.setPointer(null);
      }
      impulseUntil = 0;
    }
    if (pulse) {
      pulse.age += delta;
      const phase = clamp(pulse.age / (pulse.avatar ? 1.35 : 0.75));
      engine.setPulse(phase, pulse.avatar, pulse.origin);
      paintPulse(phase);
      if (phase === 1) {
        pulse = null;
        paint(avatar, 1);
        stage.dataset.scenePulse = "idle";
      }
    }
    engine.render(delta);
    if (rawDelta > 0) measureQuality(Math.min(rawDelta, 0.25));
    frame = requestAnimationFrame(tick);
  };
  const sync = () => {
    const active = !paused && onScreen && !document.hidden && !deterministic;
    if (active && !frame) frame = requestAnimationFrame(tick);
    if (!active) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      sampleTime = 0;
      sampleFrames = 0;
    }
    if (deterministic && !paused) {
      update(fixedProgress);
      engine.render(0);
    }
  };
  const applyTheme = () => {
    const selected = document.documentElement.dataset.theme;
    engine.setLight(selected === "light");
  };
  const coordinates = (x: number, y: number) => {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: ((x - bounds.left) / bounds.width) * 2 - 1,
      y: 1 - ((y - bounds.top) / bounds.height) * 2,
    };
  };
  const startPulse = (isAvatar: boolean, origin: { x: number; y: number }) => {
    if (paused || !onScreen || document.hidden || deterministic || pulse) return;
    pulse = { age: 0, avatar: isAvatar, origin };
    stage.dataset.scenePulse = isAvatar ? "avatar" : "sphere";
    stage.dataset.scenePulseCount = String(Number(stage.dataset.scenePulseCount ?? 0) + 1);
  };
  const activateAvatar = () => {
    if (!avatarButton || avatarButton.disabled) return;
    const bounds = avatarButton.getBoundingClientRect();
    startPulse(true, coordinates(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
  };
  const pointerMove = (event: PointerEvent) => {
    if (touch && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) {
      touch = null;
      stage.removeAttribute("data-scene-press");
    }
    if (paused || event.pointerType === "touch") return;
    const point = coordinates(event.clientX, event.clientY);
    const control =
      event.target instanceof Element && event.target.closest("a,button,input,select,summary");
    const inside = engine.containsPoint(point.x, point.y);
    if (inside && !control) stage.dataset.sceneHover = "sphere";
    else stage.removeAttribute("data-scene-hover");
    if (viewport) viewport.style.cursor = inside && !control ? "pointer" : "";
    engine.setPointer(inside ? point : null);
  };
  const pointerLeave = () => {
    stage.removeAttribute("data-scene-hover");
    stage.removeAttribute("data-scene-press");
    engine.setPointer(null);
    if (viewport) viewport.style.cursor = "";
    touch = null;
  };
  const pointerDown = (event: PointerEvent) => {
    if (paused || (event.pointerType !== "touch" && event.button !== 0)) return;
    if (!event.isPrimary) {
      stage.removeAttribute("data-scene-press");
      touch = null;
      return;
    }
    const isAvatar =
      event.target instanceof Element && !!event.target.closest("[data-scene-avatar]");
    if (
      !isAvatar &&
      event.target instanceof Element &&
      event.target.closest("a,button,input,select,summary")
    )
      return;
    const point = coordinates(event.clientX, event.clientY);
    if (!isAvatar && !engine.containsPoint(point.x, point.y)) return;
    stage.dataset.scenePress = isAvatar ? "avatar" : "sphere";
    touch = {
      x: event.clientX,
      y: event.clientY,
      scroll: scrollY,
      time: performance.now(),
      id: event.pointerId,
      avatar: isAvatar,
    };
  };
  const pointerUp = (event: PointerEvent) => {
    stage.removeAttribute("data-scene-press");
    const start = touch;
    touch = null;
    if (!start || start.id !== event.pointerId || paused) return;
    if (
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10 ||
      Math.abs(scrollY - start.scroll) > 5 ||
      performance.now() - start.time > 350
    )
      return;
    const isAvatar =
      event.target instanceof Element && !!event.target.closest("[data-scene-avatar]");
    if (start.avatar !== isAvatar) return;
    if (
      !isAvatar &&
      event.target instanceof Element &&
      event.target.closest("a,button,input,select,summary")
    )
      return;
    const point = coordinates(event.clientX, event.clientY);
    if (!isAvatar && !engine.containsPoint(point.x, point.y)) return;
    engine.setPointer(point);
    impulseUntil = performance.now() + 650;
    if (event.pointerType === "touch")
      stage.dataset.sceneTap = String(Number(stage.dataset.sceneTap ?? 0) + 1);
    if (isAvatar) activateAvatar();
    else startPulse(false, point);
  };
  const pointerCancel = () => {
    stage.removeAttribute("data-scene-press");
    touch = null;
  };
  const focusIn = () => {
    heroFocused = true;
    paint(hero, 1, "none");
  };
  const focusOut = (event: FocusEvent) => {
    if (event.relatedTarget instanceof Node && hero.element?.contains(event.relatedTarget)) return;
    heroFocused = false;
    paint(
      hero,
      1 - clamp(appliedProgress / 0.2),
      `translate3d(0,${rounded(appliedProgress * -60)}px,0)`,
    );
  };
  const resize = () => {
    engine.resize();
    const width = viewport?.clientWidth ?? innerWidth;
    const height = viewport?.clientHeight ?? innerHeight;
    // offsetHeight rounds; a fractional hero height could otherwise eat into the resting gap.
    const heroBottom =
      (hero.element?.offsetTop ?? 0) + Math.ceil(hero.element?.getBoundingClientRect().height ?? 0);
    const headerPosition = header ? getComputedStyle(header).position : "";
    const headerHeight =
      header && (headerPosition === "sticky" || headerPosition === "fixed")
        ? header.getBoundingClientRect().height
        : 0;
    const entryHeaderHeight = header?.getBoundingClientRect().height ?? 0;
    const restingGap = compact.matches ? 20 : 24;
    const resting = engine.setRestingRegion(
      heroBottom + restingGap,
      height - entryHeaderHeight - restingGap,
    );
    viewport?.style.setProperty("--scene-core-y", `${resting.centerY}px`);
    viewport?.style.setProperty("--scene-sphere-radius", `${resting.radius}px`);
    readingHold = Math.round(Math.min(320, height * 0.35));
    journey?.style.setProperty("--scene-reading-hold", `${readingHold}px`);
    const logoHeight = Math.max(0, ...logos.map((logo) => logo.view.element?.offsetHeight ?? 0));
    const logoWidth = Math.max(0, ...logos.map((logo) => logo.view.element?.offsetWidth ?? 0));
    const layout = layoutCloud({
      width,
      height,
      top: headerHeight + 48,
      bottom: 96,
      markWidth: logoWidth,
      markHeight: logoHeight,
      copyWidth: copyView.element?.offsetWidth ?? 0,
      copyHeight: copyView.element?.offsetHeight ?? 0,
      count: logos.length,
    });
    cloudScale = layout.scale;
    cloudCenterY = layout.center.y;
    const gridTop = headerHeight + 48 + logoHeight / 2;
    const columns = compact.matches ? 5 : 7;
    const rows = Math.ceil(logos.length / columns);
    const gridBottom = Math.max(
      height - 96 - logoHeight / 2,
      gridTop + (rows - 1) * (logoHeight + 12),
    );
    const gridOverflow = Math.max(0, gridBottom + logoHeight / 2 + 96 - height);
    journey?.style.setProperty("--toolkit-overflow", `${gridOverflow}px`);
    viewport?.style.setProperty("--toolkit-overflow", `${gridOverflow}px`);
    const middle = (columns - 1) / 2;
    for (const [index, logo] of logos.entries()) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      logo.orbitX = layout.positions[index].x;
      logo.orbitY = layout.positions[index].y;
      logo.settledX = (column / (columns - 1) - 0.5) * width * 0.88;
      logo.settledY = gridTop + (row / Math.max(1, rows - 1)) * (gridBottom - gridTop) - height / 2;
      const rank =
        (row / Math.max(1, rows - 1)) * 0.7 +
        (Math.abs(column - middle) / Math.max(1, middle)) * 0.3;
      logo.settleAt = toolkitSettle.start + rank * toolkitSettle.spread;
    }
    const progress = deterministic
      ? fixedProgress
      : appliedProgress < 0
        ? visualProgress
        : appliedProgress;
    appliedProgress = -1;
    update(progress);
    // This unpinned scene can refresh its bounds without resetting the page scroll.
    measureJourney();
  };
  const resizeObserver = new ResizeObserver(resize);
  if (viewport) resizeObserver.observe(viewport);
  if (journey) resizeObserver.observe(journey);
  if (header) resizeObserver.observe(header);
  if (hero.element) resizeObserver.observe(hero.element);
  if (copyView.element) resizeObserver.observe(copyView.element);
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    stage.dataset.sceneVisible = String(onScreen);
    sync();
  });
  observer.observe(canvas);
  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  stage.addEventListener("pointermove", pointerMove);
  stage.addEventListener("pointerleave", pointerLeave);
  stage.addEventListener("pointerdown", pointerDown, { passive: true });
  stage.addEventListener("pointerup", pointerUp, { passive: true });
  stage.addEventListener("pointercancel", pointerCancel, { passive: true });
  hero.element?.addEventListener("focusin", focusIn);
  hero.element?.addEventListener("focusout", focusOut);
  document.addEventListener("visibilitychange", sync);
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    stage.removeAttribute("data-scene-visible");
    stage.removeAttribute("data-scene-settled");
    journey?.style.removeProperty("--toolkit-overflow");
    journey?.style.removeProperty("--scene-reading-hold");
    viewport?.style.removeProperty("--toolkit-overflow");
    viewport?.style.removeProperty("--scene-core-y");
    viewport?.style.removeProperty("--scene-sphere-radius");
    stage.removeAttribute("data-scene-quality");
    stage.removeAttribute("data-scene-tap");
    stage.removeAttribute("data-scene-pulse");
    stage.removeAttribute("data-scene-pulse-count");
    stage.removeAttribute("data-scene-hover");
    stage.removeAttribute("data-scene-press");
    if (viewport) viewport.style.removeProperty("cursor");
    if (avatarButton) {
      avatarButton.disabled = false;
      avatarButton.style.removeProperty("visibility");
    }
    for (const node of [hero, core, avatar, backdrop]) {
      node.element?.style.removeProperty("opacity");
      node.element?.style.removeProperty("transform");
    }
    cancelAnimationFrame(frame);
    observer.disconnect();
    resizeObserver.disconnect();
    themeObserver.disconnect();
    removeEventListener("scroll", onScroll);
    stage.removeEventListener("pointermove", pointerMove);
    stage.removeEventListener("pointerleave", pointerLeave);
    stage.removeEventListener("pointerdown", pointerDown);
    stage.removeEventListener("pointerup", pointerUp);
    stage.removeEventListener("pointercancel", pointerCancel);
    hero.element?.removeEventListener("focusin", focusIn);
    hero.element?.removeEventListener("focusout", focusOut);
    document.removeEventListener("visibilitychange", sync);
    cloud?.replaceChildren();
  };
  try {
    applyTheme();
    update(deterministic ? fixedProgress : (previous?.appliedProgress ?? targetProgress));
    resize();
    if (pulse) paintPulse(clamp(pulse.age / (pulse.avatar ? 1.35 : 0.75)));
    sync();
  } catch (error) {
    cleanup();
    throw error;
  }
  return {
    canvas,
    activateAvatar,
    sync(value) {
      paused = value;
      touch = null;
      stage.removeAttribute("data-scene-press");
      stage.removeAttribute("data-scene-hover");
      if (paused) engine.setPointer(null);
      if (paused && viewport) viewport.style.cursor = "";
      sync();
    },
    dispose() {
      if (disposed) return;
      cleanup();
      engine.dispose();
    },
    release() {
      if (disposed) return;
      const carried: Handoff = {
        canvas,
        engine,
        elapsed,
        quality,
        progress: visualProgress,
        appliedProgress,
        pulse,
        pulseCount: stage.dataset.scenePulseCount,
      };
      cleanup();
      releaseEngine(carried);
    },
  };
}
