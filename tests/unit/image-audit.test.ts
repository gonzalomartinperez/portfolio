import { describe, expect, test } from "vitest";
import { auditImages, IMAGE_BYTE_BUDGET, publicImageFiles } from "../../tools/image-audit.ts";

describe("image audit", () => {
  test.each(["public/avatar/face-192.png", "public/social/preview.png", "public/brands/mark.png"])(
    "allows %s without a byte budget",
    (path) => {
      expect(auditImages([{ path, bytes: IMAGE_BYTE_BUDGET + 1 }])).toEqual([]);
    },
  );

  test.each([
    "public/images/new.png",
    "public/new.jpg",
    "public/new.jpeg",
    "public/avatar/other.png",
  ])("rejects unlisted raster %s", (path) => {
    expect(auditImages([{ path, bytes: 100 }])).toEqual([
      expect.stringContaining("not allowlisted"),
    ]);
  });

  test.each(["public/images/photo.webp", "public/certificates/course.webp"])(
    "rejects an image over budget at %s",
    (path) => {
      expect(auditImages([{ path, bytes: IMAGE_BYTE_BUDGET + 1 }])).toEqual([
        expect.stringContaining(`${IMAGE_BYTE_BUDGET}-byte image budget`),
      ]);
      expect(auditImages([{ path, bytes: IMAGE_BYTE_BUDGET }])).toEqual([]);
    },
  );

  test("keeps owner-selected originals and issued documents byte-exact", () => {
    for (const path of [
      "public/images/companies/rampy-original.jpg",
      "public/images/institutions/uns.jpg",
    ]) {
      expect(auditImages([{ path, bytes: 3_000 }])).toEqual([]);
    }
    const certificate = "public/certificates/professional-power-skills-2026.png";
    expect(auditImages([{ path: certificate, bytes: IMAGE_BYTE_BUDGET * 4 }])).toEqual([]);
  });

  test("leaves scene textures to the scene budget", () => {
    const path = "public/images/solar-system/earth.webp";
    expect(auditImages([{ path, bytes: IMAGE_BYTE_BUDGET * 4 }])).toEqual([]);
  });

  test("the real public tree satisfies the image policy", () => {
    expect(auditImages(publicImageFiles())).toEqual([]);
  });
});
