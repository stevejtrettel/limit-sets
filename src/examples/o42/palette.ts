/**
 * Palette for the O(4,2) free pair: basepoint + 4 generator colors
 * (a, a⁻¹, b, b⁻¹). categoryCount = 5 (`last-gen` / kth-last schemes).
 */

import { makePaletteSelector } from '../../render/paletteSelector.ts';
import type { Palette } from '../../render/tone.ts';

export const pairPalette: Palette = [
  [0.95, 0.95, 0.95], // 0: basepoint / uncategorized
  [0.60, 0.15, 0.35], // 1: a   — magenta-red
  [0.75, 0.35, 0.20], // 2: a⁻¹ — burnt orange
  [0.15, 0.35, 0.20], // 3: b   — forest green
  [0.10, 0.30, 0.55], // 4: b⁻¹ — deep blue
];

export const grayscalePalette: Palette = [
  [0.35, 0.35, 0.35],
];

export const paletteForScheme = makePaletteSelector(pairPalette, grayscalePalette);
