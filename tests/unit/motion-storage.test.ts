import { describe, expect, it } from "vitest";
import {
  motionScript,
  motionStorageKey,
  reducedMotionQuery,
  resolveMotionPaused,
} from "../../src/shared/motion/motion-storage";

describe("resolveMotionPaused", () => {
  it("runs by default", () => {
    expect(resolveMotionPaused(null, false)).toBe(false);
    expect(resolveMotionPaused("running", false)).toBe(false);
  });

  it("pauses for a stored choice", () => {
    expect(resolveMotionPaused("paused", false)).toBe(true);
  });

  it("pauses when the system asks for reduced motion", () => {
    expect(resolveMotionPaused(null, true)).toBe(true);
  });
});

describe("motionScript", () => {
  it("reads the same key and query as the runtime preference", () => {
    expect(motionScript).toContain(`"${motionStorageKey}"`);
    expect(motionScript).toContain(reducedMotionQuery);
    expect(motionScript).toContain("dataset.motion");
  });
});
