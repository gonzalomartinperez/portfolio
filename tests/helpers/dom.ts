import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";

declare global {
  // React reads this flag to allow `act` outside a test renderer.
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

/** Renders into jsdom inside `act`; call from a test file marked `@vitest-environment jsdom`. */
export function mount(element: ReactElement) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(element));
  return {
    container,
    rerender: (next: ReactElement) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

export { act };
