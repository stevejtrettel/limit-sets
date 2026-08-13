/**
 * On-disk contract between the o22 browser viewer and the offline render
 * (outputs/presets/o22-view-preset.json). Same shape as o42's: the picture is
 * framed by the nonlinear isotropic chart composed with a linear view, so
 * only the view NAME is serialised — an axis list of chart coordinates
 * ('i' or 'i,j,k') or 'pca' (refit deterministically at render time).
 */

import type { ViewPresetCamera, ViewPresetViewport } from '../../core/viewPreset.ts';

export type { ViewPresetCamera, ViewPresetViewport };

/** 'pca', or up to three of the chart coordinates as 'i[,j[,k]]'. */
export type IsoViewName = string;

export interface ViewPreset {
  exampleId: string;
  previewDepth: number;
  colorScheme: string;
  view: IsoViewName;
  camera: ViewPresetCamera;
  viewport: ViewPresetViewport;
}
