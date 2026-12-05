/**
 * Frame pacing and idle policy for the solar scene's reading mode (PF-M3-2). Pure and timer-injected
 * so the rules are testable without a WebGL context.
 */

/** Reading mode sits behind content, so it draws at 30 fps. */
export const readingFrameMs = 1000 / 30;
/** ...and stops animating after this much visitor inactivity. */
export const idleStopMs = 10_000;

/** Whether the animation loop should skip this display frame to hold the capped rate. */
export function skipFrame(
  time: number,
  lastTime: number,
  capped: boolean,
  refreshMs: number,
): boolean {
  return capped && lastTime > 0 && time - lastTime < readingFrameMs - refreshMs / 2;
}

/** Display frames per drawn frame; the quality controller compares against the display refresh. */
export function sampleStride(capped: boolean, refreshMs: number): number {
  return capped ? Math.max(1, Math.round(readingFrameMs / refreshMs)) : 1;
}

/** No animation loop: paused, idle for a while, or another context owns the motion. */
export function loopStopped(state: { paused: boolean; idle: boolean; onDemand: boolean }): boolean {
  return state.paused || state.idle || state.onDemand;
}

export type IdleClock = {
  readonly idle: boolean;
  /** Restarts the countdown when `enabled`; otherwise only cancels it. */
  arm(enabled: boolean): void;
  /** Clears the idle state and cancels the countdown. Returns whether the scene was idle. */
  reset(): boolean;
  dispose(): void;
};

/** Timer functions are injected: the domain layer does no environment I/O. */
export type IdleTimers = {
  set: (callback: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

export function createIdleClock(
  onIdle: () => void,
  timers: IdleTimers,
  stopMs: number = idleStopMs,
): IdleClock {
  let idle = false;
  let handle: unknown;
  const cancel = () => {
    if (handle !== undefined) timers.clear(handle);
    handle = undefined;
  };
  return {
    get idle() {
      return idle;
    },
    arm(enabled) {
      cancel();
      if (!enabled) return;
      handle = timers.set(() => {
        handle = undefined;
        idle = true;
        onIdle();
      }, stopMs);
    },
    reset() {
      const was = idle;
      idle = false;
      cancel();
      return was;
    },
    dispose: cancel,
  };
}
