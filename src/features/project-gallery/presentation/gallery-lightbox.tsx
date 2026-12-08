"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/shared/styles/cn";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { Skeleton } from "@/shared/ui/skeleton";
import styles from "./gallery-carousel.module.css";
import type { GallerySlide } from "./gallery-slide";

function EnlargedImage({ slide, locale }: { slide: GallerySlide; locale: "en" | "es" }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  return (
    <div className={styles.imageFrame} aria-busy={status === "loading"}>
      {status === "loading" && (
        <>
          <Skeleton className={styles.skeleton} />
          <span className="sr-only" role="status">
            {locale === "es" ? "Cargando imagen" : "Loading image"}
          </span>
        </>
      )}
      {status !== "error" && (
        <Image
          alt={slide.alt}
          src={slide.src}
          width={slide.width}
          height={slide.height}
          sizes="96vw"
          unoptimized
          className={styles.fullImage}
          onLoad={() => setStatus("ready")}
          onError={() => setStatus("error")}
        />
      )}
      {status === "error" && (
        <p role="alert" className={styles.imageError}>
          {locale === "es" ? "No se pudo cargar la imagen. " : "The image could not be loaded. "}
          <a href={slide.src}>
            {locale === "es" ? "Abrir el archivo original" : "Open the original file"}
          </a>
        </p>
      )}
    </div>
  );
}

export type GalleryLightboxProps = {
  open: boolean;
  frame: "natural" | "uniform";
  label: string;
  closeLabel: string;
  previousLabel: string;
  nextLabel: string;
  slideLabel: string;
  slide: GallerySlide | undefined;
  locale: "en" | "es";
  onClose: () => void;
  onNavigate: (delta: number) => void;
  onCloseFocus: () => void;
};

export function GalleryLightbox({
  open,
  frame,
  label,
  closeLabel,
  previousLabel,
  nextLabel,
  slideLabel,
  slide,
  locale,
  onClose,
  onNavigate,
  onCloseFocus,
}: GalleryLightboxProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className={cn(styles.dialog, frame === "uniform" && styles.uniformDialog)}
        closeLabel={closeLabel}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onCloseFocus();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            onNavigate(event.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        <div className={styles.toolbar}>
          <DialogTitle>{label}</DialogTitle>
          <p aria-live="polite">{slideLabel}</p>
        </div>
        <DialogDescription aria-live="polite">{slide?.alt}</DialogDescription>
        {slide && <EnlargedImage key={slide.id} slide={slide} locale={locale} />}
        <div className={styles.navigation}>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={styles.control}
            aria-label={previousLabel}
            onClick={() => onNavigate(-1)}
          >
            ← {previousLabel}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={styles.control}
            aria-label={nextLabel}
            onClick={() => onNavigate(1)}
          >
            {nextLabel} →
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
