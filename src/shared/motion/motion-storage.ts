export const motionStorageKey = "motion";
export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

/** Motion is paused when the visitor chose so or the system asks for reduced motion. */
export function resolveMotionPaused(stored: string | null, systemReduced: boolean): boolean {
  return stored === "paused" || systemReduced;
}

/**
 * Runs before first paint so paused motion never flashes. It mirrors `resolveMotionPaused`
 * and only writes the `data-motion` attribute that the toggle keeps in sync afterwards.
 */
export const motionScript = `try{var m=localStorage.getItem("${motionStorageKey}")==="paused"||matchMedia("${reducedMotionQuery}").matches;document.documentElement.dataset.motion=m?"paused":"running"}catch(e){}`;
