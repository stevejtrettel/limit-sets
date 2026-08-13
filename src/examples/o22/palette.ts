/**
 * Palette for the O(2,2) free pair: basepoint + 4 generator colors
 * (a, a⁻¹, b, b⁻¹). categoryCount = 5 (`last-gen` / kth-last schemes).
 */

import { makePaletteSelector } from '../../render/paletteSelector.ts';
import type { Palette } from '../../render/tone.ts';

export const pairPalette: Palette = [
  [0.95, 0.95, 0.95], // 0: basepoint / uncategorized
  [0.55, 0.20, 0.10], // 1: a   — brick
  [0.80, 0.50, 0.15], // 2: a⁻¹ — ochre
  [0.20, 0.30, 0.45], // 3: b   — slate blue
  [0.30, 0.15, 0.45], // 4: b⁻¹ — violet
];

export const grayscalePalette: Palette = [
  [0.35, 0.35, 0.35],
];

export const paletteForScheme = makePaletteSelector(pairPalette, grayscalePalette);
