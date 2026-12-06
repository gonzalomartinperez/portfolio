"use client";

import { workPaths } from "@config/routes";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { usePageMotionPaused } from "../../../shared/motion/motion-state";
import { heroOwnsMotion, sceneModeFor } from "../../../shared/scene/scene-host";
import type { SolarTextureVersions } from "../domain/solar-system-scene";
import styles from "./ambient-field.module.css";
import { SolarSystem } from "./solar-system";

/**
 * Chooses the background for the current route (see `sceneModeFor`). Moving between live routes
 * keeps one canvas; entering a poster route releases the WebGL context and its textures.
 */
export function AmbientField({ textureVersions }: { textureVersions: SolarTextureVersions }) {
  const pathname = usePathname();
  return sceneModeFor(pathname, workPaths) === "live" ? (
    <LiveField textureVersions={textureVersions} stillOnCompact={heroOwnsMotion(pathname)} />
  ) : (
    <PosterField />
  );
}

function LiveField({
  textureVersions,
  stillOnCompact,
}: {
  textureVersions: SolarTextureVersions;
  stillOnCompact: boolean;
}) {
  const paused = usePageMotionPaused();
  const [ready, setReady] = useState(false);
  return (
    <div
      className={styles.field}
      aria-hidden="true"
      data-ambient-field
      data-scene-mode="live"
      data-state={ready ? (paused ? "paused" : "running") : "static"}
    >
      <div className={styles.nebula} />
      <div className={styles.starsNear} />
      <div className={styles.starsFar} />
      <SolarSystem
        textureVersions={textureVersions}
        onReadyChange={setReady}
        stillOnCompact={stillOnCompact}
      />
    </div>
  );
}

/** A rendered still of the live scene, one per theme and orientation; no WebGL, no textures. */
function PosterField() {
  return (
    <div
      className={styles.field}
      aria-hidden="true"
      data-ambient-field
      data-scene-mode="poster"
      data-state="static"
    >
      <div className={styles.nebula} />
      <div className={styles.poster} />
    </div>
  );
}
