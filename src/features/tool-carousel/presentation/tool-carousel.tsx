import "server-only";

import type { Locale } from "@config/locales";
import { highlightedTechnologyCatalog, technologyGroups } from "@content/technologies";
import { buildCarouselRows } from "../domain/rows";
import "./tool-carousel.module.css";
import { ToolCarouselLazy } from "./tool-carousel-lazy";

export function ToolCarousel({ locale }: { locale: Locale }) {
  const rows = buildCarouselRows(highlightedTechnologyCatalog, technologyGroups);
  return <ToolCarouselLazy locale={locale} rows={rows} />;
}
