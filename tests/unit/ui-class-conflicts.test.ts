import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cn } from "@/shared/styles/cn";
import { Badge, badgeVariants } from "@/shared/ui/badge";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Card, cardVariants } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

/**
 * `cn()` is plain `clsx` (tailwind-merge was removed to save 9 KiB gzip of initial JS), so a later
 * utility never cancels an earlier one of the same group. This guard fails when a primitive emits
 * two utilities of one group, which is exactly what tailwind-merge used to hide.
 */
const groups: [string, RegExp][] = [
  ["rounded", /^rounded(-|$)/],
  ["padding", /^p-/],
  ["padding-x", /^px-/],
  ["padding-y", /^py-/],
  ["font-size", /^text-(xs|sm|base|lg|xl|\d+xl|\[length:)/],
  ["font-weight", /^font-(thin|light|normal|medium|semibold|bold|extrabold|black)$/],
  ["font-family", /^font-(sans|serif|mono)$/],
  ["border-width", /^border(-\d+)?$/],
  ["border-style", /^border-(solid|dashed|dotted|none)$/],
  ["border-color", /^border-[a-z]/],
  ["background", /^bg-/],
  ["text-color", /^text-/],
  ["leading", /^leading-/],
  ["gap", /^gap-/],
  ["min-height", /^min-h-/],
  ["size", /^size-/],
  ["width", /^w-/],
  ["opacity", /^opacity-/],
];

function groupOf(token: string) {
  let depth = 0;
  let split = 0;
  for (const [index, char] of [...token].entries()) {
    if (char === "[") depth += 1;
    else if (char === "]") depth -= 1;
    else if (char === ":" && depth === 0) split = index + 1;
  }
  const variant = token.slice(0, split);
  const utility = token.slice(split);
  const match = groups.find(([, pattern]) => pattern.test(utility));
  return `${variant}${match ? match[0] : utility}`;
}

function conflicts(classes: string) {
  const seen = new Map<string, string>();
  const found: string[] = [];
  for (const token of classes.split(/\s+/).filter(Boolean)) {
    const key = groupOf(token);
    const earlier = seen.get(key);
    if (earlier) found.push(`${earlier} vs ${token}`);
    seen.set(key, token);
  }
  return found;
}

function classOf(element: ReturnType<typeof createElement>) {
  return /class="([^"]*)"/.exec(renderToStaticMarkup(element))?.[1] ?? "";
}

describe("conflict detector", () => {
  it("flags utilities of one group and ignores different groups or variants", () => {
    expect(conflicts("rounded-full rounded-md")).toEqual(["rounded-full vs rounded-md"]);
    expect(conflicts("text-[length:var(--x)] text-sm")).toHaveLength(1);
    expect(conflicts("bg-card bg-secondary")).toHaveLength(1);
    expect(conflicts("text-sm text-foreground font-medium font-mono border border-solid")).toEqual(
      [],
    );
    expect(conflicts("hover:bg-accent bg-card focus-visible:outline-2 outline-ring")).toEqual([]);
  });
});

describe("primitives emit no conflicting utilities", () => {
  const buttonVariantNames = ["default", "outline", "secondary", "ghost", "link"] as const;
  const sizes = ["default", "sm", "lg", "icon"] as const;
  const shapes = ["pill", "soft"] as const;

  it.each(
    buttonVariantNames.flatMap((variant) =>
      sizes.flatMap((size) => shapes.map((shape) => ({ variant, size, shape }))),
    ),
  )("button $variant $size $shape", (props) => {
    expect(conflicts(classOf(createElement(Button, props)))).toEqual([]);
    expect(conflicts(buttonVariants(props))).toEqual([]);
    expect(conflicts(cn(buttonVariants(props), "absolute right-3 top-3"))).toEqual([]);
  });

  it.each(
    (["default", "secondary", "outline", "grade"] as const).flatMap((variant) =>
      (["pill", "compact"] as const).map((shape) => ({ variant, shape })),
    ),
  )("badge $variant $shape", (props) => {
    expect(conflicts(classOf(createElement(Badge, props)))).toEqual([]);
    expect(conflicts(cn(badgeVariants(props), "font-mono"))).toEqual([]);
  });

  it.each(["default", "subtle"] as const)("card %s", (variant) => {
    expect(conflicts(classOf(createElement(Card, { variant })))).toEqual([]);
    expect(conflicts(cn(cardVariants({ variant }), "p-5"))).toEqual([]);
  });

  it("form controls and skeleton", () => {
    expect(conflicts(classOf(createElement(Input)))).toEqual([]);
    expect(conflicts(classOf(createElement(NativeSelect)))).toEqual([]);
    expect(conflicts(classOf(createElement(Label, { htmlFor: "x" })))).toEqual([]);
    expect(conflicts(classOf(createElement(Skeleton)))).toEqual([]);
  });

  it("cn joins truthy values without merging", () => {
    expect(cn("a", false, undefined, ["b", { c: true, d: false }])).toBe("a b c");
  });
});
