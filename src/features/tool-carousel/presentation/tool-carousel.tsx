import "server-only";

import type { Locale } from "@config/locales";
import { highlightedTechnologyCatalog, technologyGroups } from "@content/technologies";
import { selectMobileCatalogue } from "@/shared/technology/curated-catalogue";
import { buildCarouselRows } from "../domain/rows";
import "./tool-carousel.module.css";
import { ToolCarouselLazy } from "./tool-carousel-lazy";

export function ToolCarousel({ locale }: { locale: Locale }) {
  const rows = buildCarouselRows(highlightedTechnologyCatalog, technologyGroups);
  const featured = selectMobileCatalogue(highlightedTechnologyCatalog).map(
    ({ id, name, icon, category }) => ({ id, name, icon, category }),
  );
  return <ToolCarouselLazy featured={featured} locale={locale} rows={rows} />;
}
