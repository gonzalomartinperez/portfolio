// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GalleryLightbox } from "../../src/features/project-gallery/presentation/gallery-lightbox.tsx";
import { act, mount } from "../helpers/dom.ts";

const slide = { id: "001", src: "/shot.png", alt: "Sign in", width: 100, height: 60 };

function setup(overrides: Record<string, unknown> = {}) {
  const handlers = { onClose: vi.fn(), onNavigate: vi.fn(), onCloseFocus: vi.fn() };
  const view = mount(
    createElement(GalleryLightbox, {
      open: true,
      frame: "natural",
      label: "Gallery",
      closeLabel: "Close gallery",
      previousLabel: "Previous",
      nextLabel: "Next",
      slideLabel: "1 / 3",
      slide,
      locale: "en",
      ...handlers,
      ...overrides,
    }),
  );
  return { view, ...handlers };
}

afterEach(() => document.body.replaceChildren());

describe("gallery lightbox (PF-M3-1 deferred chunk)", () => {
  it("renders the active slide with its label and navigation", () => {
    const { view } = setup();
    expect(document.body.textContent).toContain("1 / 3");
    expect(document.body.querySelector("img")?.getAttribute("alt")).toBe("Sign in");
    view.unmount();
  });

  it("navigates from the buttons and the arrow keys", () => {
    const { view, onNavigate } = setup();
    const next = document.body.querySelector<HTMLElement>('button[aria-label="Next"]');
    const previous = document.body.querySelector<HTMLElement>('button[aria-label="Previous"]');
    act(() => next?.click());
    act(() => previous?.click());
    expect(onNavigate.mock.calls).toEqual([[1], [-1]]);
    const dialog = document.body.querySelector('[role="dialog"]');
    act(() => {
      dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
      dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    });
    expect(onNavigate.mock.calls.slice(2)).toEqual([[-1], [1]]);
    view.unmount();
  });

  it("asks to close on Escape", () => {
    const { view, onClose } = setup({ locale: "es" });
    const dialog = document.body.querySelector('[role="dialog"]');
    act(() => {
      dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalled();
    view.unmount();
  });

  it("shows a skeleton until the image loads and a recovery link when it fails", async () => {
    const { view } = setup();
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe("Loading image");
    const image = document.body.querySelector("img");
    await act(async () => {
      image?.dispatchEvent(new Event("load"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    act(() => {
      image?.dispatchEvent(new Event("error"));
    });
    expect(document.body.querySelector('[role="alert"] a')?.getAttribute("href")).toBe("/shot.png");
    view.unmount();
  });

  it("words the loading and error states in Spanish", () => {
    const { view } = setup({ locale: "es" });
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe("Cargando imagen");
    act(() => {
      document.body.querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain("No se pudo");
    view.unmount();
  });
});
