"use client";

import type { Locale } from "@config/locales";
import { Orbit } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Button } from "../../../shared/ui/button";
import styles from "./solar-explorer.module.css";
import { selectSolarBody, setSolarExplorerHost } from "./solar-explorer-state";

const loadPanel = () => import("./solar-explorer-panel");
// The dialog, its controls and the Radix dialog code load on the first interaction, not with the page.
const SolarExplorerPanel = dynamic(loadPanel, { ssr: false });

export function SolarExplorer({ locale }: { locale: Locale }) {
  const es = locale === "es";
  const [requested, setRequested] = useState(false);
  const [open, setOpen] = useState(false);
  const scroll = useRef(0);
  const trigger = useRef<HTMLButtonElement>(null);

  function changeOpen(value: boolean) {
    if (value) scroll.current = window.scrollY;
    else {
      setSolarExplorerHost(null);
      selectSolarBody(null);
      const top = scroll.current;
      requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
    }
    setOpen(value);
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        className={styles.trigger}
        data-solar-explore
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
        onClick={() => {
          setRequested(true);
          changeOpen(true);
        }}
      >
        <Orbit aria-hidden="true" size={16} />
        {es ? "Explorar el sistema solar" : "Explore the solar system"}
      </Button>
      {requested && (
        <SolarExplorerPanel
          locale={locale}
          open={open}
          onOpenChange={changeOpen}
          returnFocus={trigger}
        />
      )}
    </>
  );
}
