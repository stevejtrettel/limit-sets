/**
 * Entry charts — the generic picture pipeline for flag varieties inside
 * Gr(k, n) that are coordinatized by ENTRIES of the affine-chart matrix.
 *
 * The pattern (O(4,2)'s Iso₂ is the model; O(2,2), Lagrangian Grassmannians,
 * other isotropic families fit the same shape): normalize a plane state to the
 * affine chart M = X·B⁻¹ (identity block at `denomRows`, see
 * grassmannian.ts's makePlaneChartNormalizer), then read a fixed list of
 * matrix entries of M. For a flag variety cut out of Gr(k, n) by polynomial
 * constraints, a well-chosen entry list is a global chart on the affine cell —
 * the OTHER entries are polynomial functions of the listed ones.
 *
 * The division of labour this file encodes:
 *   - The SPEC — n, k, the chart rows, WHICH entries, their names — is family
 *     DATA. It is the output of someone's Lie theory / elimination (typically
 *     derived elsewhere, e.g. in Mathematica) and lives with the family in
 *     examples/, certified by that family's gates.
 *   - Everything that is a FUNCTION of the spec — the per-point chart map, the
 *     axis-triple and PCA projections to R³, chart-singular filtering — is
 *     computed here, generically, and never per-family.
 *
 * Charts of any dimension are accepted; when fewer than 3 coordinates exist
 * (e.g. a 1-dimensional isotropic Grassmannian) the picture honestly collapses
 * to a plane or line, zero-padded — the same convention as chart.ts.
 */

import type { SceneEmbedding } from './scene.ts';
import type { Orbit } from './orbit.ts';
import { makePlaneChartNormalizer, EPS_PLANE_CHART } from './grassmannian.ts';
import { jacobiSymmetricEig } from './linalg.ts';

/** The family-supplied data of an entry chart. */
export interface EntryChartSpec {
  /** Ambient dimension (rows of the n×k plane states). */
  n: number;
  /** Plane dimension (columns). */
  k: number;
  /** Rows (0-based) carrying the identity block in the affine chart. */
  denomRows: readonly number[];
  /** (row, col) 0-based entries of the normalized M that coordinatize the
   *  flag variety in this chart, in coordinate order. */
  entries: readonly (readonly [number, number])[];
  /** Display name per coordinate (e.g. 'M₃₁'), same order as `entries`. */
  labels: readonly string[];
  /** Short family tag used in embedding labels (e.g. 'iso'). */
  tag: string;
}

export interface EntryChart {
  readonly spec: EntryChartSpec;
  /** Chart dimension = entries.length. */
  readonly dim: number;
  /** State dimension the embeddings accept = n·k. */
  readonly stateDim: number;
  /**
   * The chart map as a reusable per-point function: writes the `dim`
   * coordinates of the state at (buf, off) into out[outOff..outOff+dim);
   * false = chart-singular, skip. The closure owns all scratch.
   */
  makeCoords(eps?: number): (
    buf: Float64Array, off: number, out: Float64Array, outOff: number,
  ) => boolean;
  /** Axis view: up to 3 of the chart coordinates (fewer pad with zeros). */
  axisEmbedding(axes: readonly number[], eps?: number): SceneEmbedding;
  /** PCA view: top-3 principal axes of the orbit's chart cloud, centred on
   *  its mean. Null when no orbit point lies in the chart. */
  fitPCAEmbedding(orbit: Orbit, eps?: number): SceneEmbedding | null;
}

export function makeEntryChart(spec: EntryChartSpec): EntryChart {
  const { n, k, denomRows, entries, labels, tag } = spec;
  const dim = entries.length;
  const stateDim = n * k;
  if (labels.length !== dim) {
    throw new Error(`makeEntryChart: ${labels.length} labels for ${dim} entries`);
  }
  for (const [r, c] of entries) {
    if (r < 0 || r >= n || c < 0 || c >= k) {
      throw new Error(`makeEntryChart: entry (${r}, ${c}) out of range for ${n}×${k}`);
    }
  }
  // Column-stacked state layout: M(r, c) lives at c·n + r.
  const idx = entries.map(([r, c]) => c * n + r);

  function makeCoords(eps: number = EPS_PLANE_CHART) {
    const normalize = makePlaneChartNormalizer(n, k, denomRows, eps);
    const M = new Float64Array(stateDim);
    return (
      buf: Float64Array, off: number, out: Float64Array, outOff: number,
    ): boolean => {
      if (!normalize(buf, off, M, 0)) return false;
      for (let i = 0; i < dim; i++) out[outOff + i] = M[idx[i]];
      return true;
    };
  }

  /** Chart coords, then the affine projection out = rows · (coords − center). */
  function composed(
    rows: readonly (readonly number[])[],
    center: readonly number[],
    label: string,
    pretty: string,
    eps: number,
  ): SceneEmbedding {
    const coordsOf = makeCoords(eps);
    const c = new Float64Array(dim);
    return {
      stateDim,
      label,
      pretty,
      embed(buf, off, out, outOff): boolean {
        if (!coordsOf(buf, off, c, 0)) return false;
        for (let r = 0; r < 3; r++) {
          let s = 0;
          for (let j = 0; j < dim; j++) s += rows[r][j] * (c[j] - center[j]);
          out[outOff + r] = s;
        }
        return true;
      },
    };
  }

  const zeroRow = (): number[] => new Array<number>(dim).fill(0);

  function axisEmbedding(
    axes: readonly number[], eps: number = EPS_PLANE_CHART,
  ): SceneEmbedding {
    if (axes.length < 1 || axes.length > 3) {
      throw new Error(`axisEmbedding: need 1–3 axes, got ${axes.length}`);
    }
    for (const a of axes) {
      if (!Number.isInteger(a) || a < 0 || a >= dim) {
        throw new Error(`axisEmbedding: axis ${a} out of range 0..${dim - 1}`);
      }
    }
    const rows: number[][] = [];
    for (let r = 0; r < 3; r++) {
      const row = zeroRow();
      if (r < axes.length) row[axes[r]] = 1;   // missing axes pad with zeros
      rows.push(row);
    }
    const names = axes.map((a) => labels[a]);
    return composed(
      rows, zeroRow(),
      `${tag}-${axes.map((a) => a + 1).join('')}`,
      `(${names.join(', ')}) of the ${tag} chart`,
      eps,
    );
  }

  function fitPCAEmbedding(
    orbit: Orbit, eps: number = EPS_PLANE_CHART,
  ): SceneEmbedding | null {
    if (orbit.stateDim !== stateDim) {
      throw new Error(`fitPCAEmbedding: orbit stateDim ${orbit.stateDim} != ${stateDim}`);
    }
    const coordsOf = makeCoords(eps);
    const c = new Float64Array(dim);

    const mean = zeroRow();
    let kept = 0;
    for (let i = 0; i < orbit.count; i++) {
      if (!coordsOf(orbit.vecs, i * stateDim, c, 0)) continue;
      kept++;
      for (let j = 0; j < dim; j++) mean[j] += c[j];
    }
    if (kept === 0) return null;
    for (let j = 0; j < dim; j++) mean[j] /= kept;

    const cov: number[][] = Array.from({ length: dim }, () => zeroRow());
    for (let i = 0; i < orbit.count; i++) {
      if (!coordsOf(orbit.vecs, i * stateDim, c, 0)) continue;
      for (let a = 0; a < dim; a++) {
        for (let b = a; b < dim; b++) cov[a][b] += (c[a] - mean[a]) * (c[b] - mean[b]);
      }
    }
    for (let a = 0; a < dim; a++) {
      for (let b = a; b < dim; b++) {
        cov[a][b] /= kept;
        if (a !== b) cov[b][a] = cov[a][b];
      }
    }

    const { vals, vecs } = jacobiSymmetricEig(cov, dim);
    const order = vals
      .map((v, i) => ({ v, i }))
      .sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      .map((x) => x.i);
    // Fewer than 3 principal axes (dim < 3): pad with zero rows.
    const rows: number[][] = [];
    for (let r = 0; r < 3; r++) rows.push(r < dim ? vecs[order[r]] : zeroRow());

    return composed(rows, mean, `${tag}-pca`, `PCA of the ${tag} chart cloud`, eps);
  }

  return { spec, dim, stateDim, makeCoords, axisEmbedding, fitPCAEmbedding };
}
