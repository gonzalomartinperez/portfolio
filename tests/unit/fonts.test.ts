import { describe, expect, test, vi } from "vitest";

vi.mock("next/font/local", () => ({
  default: (options: { variable: string }) => ({ variable: options.variable.slice(2) }),
}));

describe("font loaders", () => {
  test("define one sans and one mono family and expose both variables", async () => {
    const { fontClassName, mono, sans } = await import("../../src/app/fonts.ts");
    expect(sans.variable).toBe("font-sans");
    expect(mono.variable).toBe("font-mono");
    expect(fontClassName).toBe("font-sans font-mono");
  });
});
