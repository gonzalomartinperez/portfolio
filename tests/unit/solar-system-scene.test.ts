import assert from "node:assert/strict";
import { test } from "vitest";
import {
  type SolarCamera,
  type SolarPlanet,
  solarCameraDistance,
  solarCameraPoint,
  solarCameras,
  solarFallbackPerspective,
  solarFallbackScale,
  solarLayout,
  solarMoon,
  solarMoonOffset,
  solarOrbitPoint,
  solarPhase,
  solarPlanets,
  solarTextureNames,
  solarTextureUrl,
  solarTextureWidths,
} from "../../src/features/solar-system/domain/solar-system-scene.ts";

const versions = { earth: { 2048: "orig", 512: "small", 1024: "mid" } };
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test("texture widths are numeric ascending and a missing map throws", () => {
  assert.deepEqual(solarTextureWidths("earth", versions), [512, 1024, 2048]);
  assert.throws(() => solarTextureWidths("mars", versions), /Missing solar texture version: mars/);
  assert.throws(() => solarTextureWidths("earth", { earth: {} }), /Missing solar texture/);
});

test("texture URLs are content addressed; the original drops the width suffix", () => {
  assert.equal(solarTextureUrl("earth", versions), "/images/solar-system/earth.webp?v=orig");
  assert.equal(solarTextureUrl("earth", versions, 2048), "/images/solar-system/earth.webp?v=orig");
  assert.equal(
    solarTextureUrl("earth", versions, 512),
    "/images/solar-system/earth-512.webp?v=small",
  );
  assert.throws(() => solarTextureUrl("earth", versions, 300), /at 300/);
});

test("texture names cover the sun, every planet and the extra maps without duplicates", () => {
  assert.equal(new Set(solarTextureNames).size, solarTextureNames.length);
  for (const planet of solarPlanets) assert.ok(solarTextureNames.includes(planet.name));
  assert.ok(solarTextureNames.includes("sun"));
  assert.ok(solarTextureNames.includes("moon"));
});

test("layout is portrait only for phone-like tall frames", () => {
  assert.equal(solarLayout(390, 844), "portrait");
  assert.equal(solarLayout(1280, 720), "landscape");
  assert.equal(solarLayout(500, 500), "landscape");
  assert.equal(solarLayout(100, 1000), "landscape");
  assert.equal(solarLayout(300, 1000), "landscape");
  assert.equal(solarLayout(301, 1000), "portrait");
});

test("camera distance grows only when the viewport is narrower than tall", () => {
  const camera = solarCameras.landscape;
  const wide = solarCameraDistance(camera, 2);
  const square = solarCameraDistance(camera, 1);
  const tall = solarCameraDistance(camera, 0.5);
  near(wide, square);
  near(tall, square * 2);
  assert.ok(solarFallbackScale(camera) > 0);
  assert.ok(solarFallbackPerspective(camera) > 0);
});

test("camera projection preserves x and rotates y/z by the elevation", () => {
  const flat = { ...solarCameras.landscape, elevation: 0 } as unknown as SolarCamera;
  assert.deepEqual(solarCameraPoint(flat, { x: 1, y: 2, z: 3 }), { x: 1, y: 2, depth: 3 });
  const top = { ...solarCameras.landscape, elevation: 90 } as unknown as SolarCamera;
  const point = solarCameraPoint(top, { x: 1, y: 2, z: 3 });
  near(point.y, -3);
  near(point.depth, 2);
  near(point.x, 1);
});

test("phase uses the portrait angle only in portrait and converts to radians", () => {
  const mercury = solarPlanets[0];
  near(solarPhase(mercury, "landscape"), (mercury.phase * Math.PI) / 180);
  near(solarPhase(mercury, "portrait"), (mercury.portraitPhase * Math.PI) / 180);
});

test("orbit point solves Kepler's equation on the orbital plane", () => {
  const circular: SolarPlanet = {
    ...solarPlanets[0],
    eccentricity: 0,
    inclination: 0,
    ascendingNode: 0,
  } as unknown as SolarPlanet;
  const p = solarOrbitPoint(circular, Math.PI / 2);
  near(p.x, 0, 1e-9);
  near(p.z, circular.orbitRadius, 1e-9);
  near(p.y, 0);
  for (const planet of solarPlanets) {
    for (const angle of [0, 1, 2.5, 4, 6]) {
      const q = solarOrbitPoint(planet, angle);
      const radius = Math.hypot(q.x, q.y, q.z);
      const perihelion = planet.orbitRadius * (1 - planet.eccentricity);
      const aphelion = planet.orbitRadius * (1 + planet.eccentricity);
      assert.ok(
        radius >= perihelion - 1e-6 && radius <= aphelion + 1e-6,
        `${planet.name} ${angle}`,
      );
    }
  }
});

test("moon offset stays at its orbital distance and starts on the x axis", () => {
  const start = solarMoonOffset(0);
  near(start.x, solarMoon.distance);
  near(start.y, 0);
  near(start.z, 0);
  for (const angle of [0.5, 2, 5]) {
    const o = solarMoonOffset(angle);
    near(Math.hypot(o.x, o.y, o.z), solarMoon.distance);
  }
});
