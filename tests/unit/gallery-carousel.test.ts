// @vitest-environment jsdom
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, mount } from "../helpers/dom.ts";

const lightbox = vi.fn((_props: Record<string, unknown>) => null);
vi.mock("../../src/features/project-gallery/presentation/gallery-lightbox.tsx", () => ({
  GalleryLightbox: (props: Record<string, unknown>) => lightbox(props),
}));

const { GalleryCarousel } = await import(
  "../../src/features/project-gallery/presentation/gallery-carousel.tsx"
);

const slides = ["001", "004", "023"].map((id) => ({
  id,
  src: `/${id}.png`,
  alt: `Screen ${id}`,
  width: 10,
  height: 10,
}));

function render(locale: "en" | "es" = "en") {
  return mount(
    createElement(GalleryCarousel, {
      slides,
      label: "Gallery",
      previousLabel: "Previous",
      nextLabel: "Next",
      slideLabels: ["1 / 3", "2 / 3", "3 / 3"],
      locale,
    }),
  );
}

type LightboxProps = {
  slide: { id: string };
  onNavigate: (delta: number) => void;
  onClose: () => void;
  onCloseFocus: () => void;
};
const lastProps = () => lightbox.mock.calls.at(-1)?.[0] as LightboxProps;

describe("gallery carousel hands the lightbox over lazily (PF-M3-1)", () => {
  it("mounts no lightbox until an image is enlarged", () => {
    lightbox.mockClear();
    const view = render();
    expect(lightbox).not.toHaveBeenCalled();
    view.unmount();
  });

  it("opens, navigates within the filter and closes", async () => {
    lightbox.mockClear();
    const view = render();
    const links = view.container.querySelectorAll<HTMLAnchorElement>("a[href]");
    await act(async () => {
      links[1]?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(lastProps()).toMatchObject({
      open: true,
      slideLabel: "2 / 3",
      closeLabel: "Close gallery",
    });
    expect(lastProps().slide.id).toBe("004");
    act(() => lastProps().onNavigate(1));
    expect(lastProps().slide.id).toBe("023");
    act(() => lastProps().onCloseFocus());
    act(() => lastProps().onClose());
    expect(lastProps()).toMatchObject({ open: false, slideLabel: "" });
    view.unmount();
  });

  it("preloads on hover and focus, and leaves modified clicks to the browser", () => {
    lightbox.mockClear();
    const view = render("es");
    const link = view.container.querySelector<HTMLAnchorElement>("a[href]");
    act(() => {
      link?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      link?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      link?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
      );
    });
    expect(lightbox).not.toHaveBeenCalled();
    view.unmount();
  });
});
