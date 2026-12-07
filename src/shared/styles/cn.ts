import { type ClassValue, clsx } from "clsx";

/**
 * Joins class names with `clsx`. There is no Tailwind conflict resolution: primitives must never
 * emit two utilities from the same group (see tests/unit/ui-class-conflicts.test.ts), so overrides
 * are expressed as CVA variants instead of later classes that rely on merging.
 */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}
