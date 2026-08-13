/**
 * On-disk contract between the o42 browser viewer and the offline render
 * (outputs/presets/o42-view-preset.json). The Iso₂ picture is framed by the
 * NONLINEAR isotropic chart (state → R⁵) composed with a linear R⁵ → R³ view,
 * so unlike the projective families no chart matrix over the state space is
 * serialised — just WHICH view: an axis triple of the five chart coordinates,
 * or 'pca' (refit deterministically from the same orbit at render time).
 */

import type { ViewPresetCamera, ViewPresetViewport } from '../../core/viewPreset.ts';

export type { ViewPresetCamera, ViewPresetViewport };

/** 'pca', or three of 0..4 as 'i,j,k' (e.g. '0,2,4' = (M₃₁, M₄₁, M₁₁)). */
export type IsoViewName = string;

export interface ViewPreset {
  exampleId: string;
  previewDepth: number;
  colorScheme: string;
  view: IsoViewName;
  camera: ViewPresetCamera;
  viewport: ViewPresetViewport;
}
