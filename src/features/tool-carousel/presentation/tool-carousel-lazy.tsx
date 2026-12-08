"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

/**
 * The rail in its own chunk. It is server-rendered, but only the home page loads its code: other
 * routes share small helpers with it and would otherwise download the whole rail.
 */
const ToolCarouselClient = dynamic(() =>
  import("./tool-carousel-client").then((module) => module.ToolCarouselClient),
);

export function ToolCarouselLazy(props: ComponentProps<typeof ToolCarouselClient>) {
  return <ToolCarouselClient {...props} />;
}
