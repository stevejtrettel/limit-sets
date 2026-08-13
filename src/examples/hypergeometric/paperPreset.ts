/**
 * The on-disk framing file for the paper's figure set — the contract between the
 * `sp6-paper` demo (which writes it) and `scripts/render/sp6-paper.ts` (which
 * renders from it).
 *
 * Every other family saves ONE framing per file, and the render driver reads that
 * file as a flat `ViewPreset`. This demo needs nine — a panel per figure, each
 * with its own camera and chart — so the file is both:
 *
 *     { …the framing of the figure saved last…,        ← flat ViewPreset
 *       "figures": { "<id>": ViewPreset, … } }         ← every framing saved
 *
 * The flat top level is what keeps the demo interchangeable with the others: a
 * bare `node scripts/render/sp6-paper.ts` renders exactly what was on screen when
 * you hit save. `figures` is what lets the same file render any other panel by
 * id, so the nine-panel set goes out without re-framing between runs.
 *
 * Both directions live here so they cannot drift apart — a writer that stopped
 * emitting the flat level, or a reader that ignored `figures`, is precisely the
 * failure this module exists to prevent.
 */

import type { ViewPreset } from './viewPreset.ts';

/** The file: a flat `ViewPreset` (when anything is framed) plus the whole set. */
export interface PaperPresetFile extends Partial<ViewPreset> {
  figures?: Record<string, ViewPreset>;
}

/**
 * Build the file. `current` is the framing of the figure on screen — repeated at
 * the top level so the render script's no-argument run reproduces it — and may be
 * null when that figure has no framing (the set is then carried alone).
 */
export function paperPresetFile(
  current: ViewPreset | null,
  framings: Readonly<Record<string, ViewPreset>>,
): PaperPresetFile {
  const figures = { ...framings };
  return current ? { ...current, figures } : { figures };
}

/**
 * The framing to render: the one named by `requestedId`, or — with no id on the
 * command line — the flat top-level one, i.e. whatever was framed last.
 *
 * Returns null when the file holds nothing for that figure, which the render
 * driver reads as "fall back to the autofit". Borrowing another panel's camera
 * would silently render the wrong view, so it is deliberately not a fallback.
 */
export function framingFor(raw: unknown, requestedId: string | null): ViewPreset | null {
  const file = (raw ?? {}) as PaperPresetFile;
  const top = file.camera && file.projection && file.exampleId ? (file as ViewPreset) : null;
  const id = requestedId ?? top?.exampleId ?? null;
  if (!id) return null;
  return file.figures?.[id] ?? (top?.exampleId === id ? top : null);
}

/** Every framing in the file, keeping only ids the caller still recognises (a
 *  renamed figure orphans its camera rather than resurrecting it). */
export function framingsFrom(
  raw: unknown,
  isKnownId: (id: string) => boolean,
): Map<string, ViewPreset> {
  const file = (raw ?? {}) as PaperPresetFile;
  const out = new Map<string, ViewPreset>();
  for (const [id, p] of Object.entries(file.figures ?? {})) {
    if (isKnownId(id)) out.set(id, p);
  }
  return out;
}
