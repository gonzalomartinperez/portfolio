import { notFound } from "next/navigation";

/**
 * Sends every unknown `/es/*` URL to `src/app/es/not-found.tsx`.
 *
 * The root `not-found.tsx` cannot see the URL, so without this catch-all the Spanish site would
 * answer a missing page in English. Real routes take precedence over a catch-all segment.
 */
export function generateStaticParams() {
  return [];
}

export default function SpanishNotFound() {
  notFound();
}
