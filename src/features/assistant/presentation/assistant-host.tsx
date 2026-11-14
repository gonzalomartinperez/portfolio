"use client";

import dynamic from "next/dynamic";

// The launcher and surface are lazy so a build with the assistant disabled ships none of their code:
// the root layout only renders this host when the assistant is enabled.
const AssistantSurface = dynamic(() =>
  import("./assistant-surface").then((module) => module.AssistantSurface),
);

export function AssistantHost() {
  return <AssistantSurface />;
}
