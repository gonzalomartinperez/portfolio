import "server-only";

import type { Locale } from "@config/locales";
import { highlightedTechnologyCatalog, technologyGroups } from "@content/technologies";
import { selectMobileCatalogue } from "@/shared/technology/curated-catalogue";
import { buildCarouselRows } from "../domain/rows";
import { ToolCarouselClient } from "./tool-carousel-client";

export function ToolCarousel({ locale }: { locale: Locale }) {
  const rows = buildCarouselRows(highlightedTechnologyCatalog, technologyGroups);
  const featured = selectMobileCatalogue(highlightedTechnologyCatalog).map(
    ({ id, name, icon, category }) => ({ id, name, icon, category }),
  );
  return <ToolCarouselClient featured={featured} locale={locale} rows={rows} />;
}
