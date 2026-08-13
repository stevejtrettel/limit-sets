/**
 * Grassmannian plane actions — the engine for limit sets in Gr(k, n).
 *
 * A point of Gr(k, n) is the column span of an n×k matrix X of rank k, exactly
 * as a point of RP^{n-1} is the span of a nonzero vector. A state here is X
 * stored COLUMN-STACKED: state[c·n + r] = X[r][c], so stateDim = n·k and each
 * column is contiguous. The group acts by X ↦ g·X (the same matvec as the
 * projective engine, once per column), so `makePlaneAction` consumes the very
 * same Alphabet as `makeMatrixAction` — which generating set you WALK remains
 * the one group-theoretic choice, made once.
 *
 * `normalize` re-orthonormalizes the columns (modified Gram–Schmidt). The
 * orthonormal frames V_k(Rⁿ) — the Stiefel manifold — cover Gr(k, n) the way
 * the unit sphere covers RP^{n-1}, and the walk lives on that cover. This
 * matters beyond overflow: iteration collapses every column toward the
 * dominant direction, so without re-orthonormalization X goes numerically
 * rank-deficient and the PLANE (not just its scale) is lost.
 *
 * The affine chart X · B⁻¹ (B = the k×k block of X at `denomRows`, chart =
 * planes transverse to the complementary coordinate subspace) is NEVER applied
 * during a walk: det B → 0 on the chart's hyperplane at infinity, which is
 * exactly where limit sets accumulate. It lives here as a per-point normalizer
 * for embeddings to call at picture time; `false` = chart-singular, skip the
 * point (the Gr analogue of chart.ts's EPS_CHART filter).
 *
 * Like all of core, this file is abilities only — which (n, k), which form, and
 * which chart entries mean something is a family's data (see examples/o42).
 */

import type { GroupAction } from './group.ts';
import type { Alphabet } from './matrixAction.ts';
import { type Mat, matDim } from './matrix.ts';

/** A GroupAction on n×k column-stacked plane states, remembering (n, k). */
export interface PlaneAction extends GroupAction {
  /** Ambient dimension (rows of X). */
  readonly n: number;
  /** Plane dimension (columns of X). */
  readonly k: number;
}

/** Chart-singular tolerance on |det B| for orthonormal frames (|det B| ≤ 1).
 *  Mirrors chart.ts's EPS_CHART. */
export const EPS_PLANE_CHART = 1e-3;

/**
 * Modified Gram–Schmidt on the k columns of the state at (buf, off), in place.
 * Leaves a (numerically) zero column untouched rather than dividing by 0 — a
 * rank-deficient frame no longer represents a plane and downstream diagnostics
 * should see it, not a fabricated axis.
 */
export function orthonormalizeColumns(
  buf: Float64Array, off: number, n: number, k: number,
): void {
  for (let c = 0; c < k; c++) {
    const cOff = off + c * n;
    for (let p = 0; p < c; p++) {
      const pOff = off + p * n;
      let dot = 0;
      for (let r = 0; r < n; r++) dot += buf[cOff + r] * buf[pOff + r];
      for (let r = 0; r < n; r++) buf[cOff + r] -= dot * buf[pOff + r];
    }
    let s = 0;
    for (let r = 0; r < n; r++) s += buf[cOff + r] * buf[cOff + r];
    if (s === 0) continue;
    const inv = 1 / Math.sqrt(s);
    for (let r = 0; r < n; r++) buf[cOff + r] *= inv;
  }
}

/**
 * Build the Gr(k, n) GroupAction from an Alphabet (n inferred from the
 * matrices). `apply` is one matvec per column; each column is snapshotted
 * before being overwritten, so in-place calls (subspace iteration) are safe.
 * `normalize` (default true) is the Stiefel orthonormalization above.
 */
export function makePlaneAction(
  alph: Alphabet,
  k: number,
  opts: { normalize?: boolean } = {},
): PlaneAction {
  const { matrices, inverse } = alph;
  if (matrices.length === 0) throw new Error('makePlaneAction: empty alphabet');
  const n = matDim(matrices[0]);
  for (const M of matrices) {
    if (matDim(M) !== n) throw new Error('makePlaneAction: generators have differing dimensions');
  }
  if (inverse.length !== matrices.length) {
    throw new Error('makePlaneAction: inverse[] length must match matrices[]');
  }
  if (!Number.isInteger(k) || k < 1 || k > n) {
    throw new Error(`makePlaneAction: k = ${k} out of range for n = ${n}`);
  }

  const table = new Float64Array(matrices.length * n * n);
  for (let g = 0; g < matrices.length; g++) table.set(matrices[g], g * n * n);
  const scratch = new Float64Array(n);

  function apply(
    g: number,
    src: Float64Array, sOff: number,
    dst: Float64Array, dOff: number,
  ): void {
    const base = g * n * n;
    for (let c = 0; c < k; c++) {
      const sc = sOff + c * n, dc = dOff + c * n;
      for (let r = 0; r < n; r++) scratch[r] = src[sc + r];
      for (let r = 0; r < n; r++) {
        let acc = 0;
        const rowBase = base + r * n;
        for (let j = 0; j < n; j++) acc += table[rowBase + j] * scratch[j];
        dst[dc + r] = acc;
      }
    }
  }

  const action: PlaneAction = {
    numGenerators: matrices.length,
    stateDim: n * k,
    inverse: Uint8Array.from(inverse),
    apply,
    n,
    k,
  };
  if (opts.normalize ?? true) {
    action.normalize = (buf, off) => orthonormalizeColumns(buf, off, n, k);
  }
  return action;
}

/** Column-stack k spanning vectors (each length n) into a plane state. */
export function planeFromVectors(vectors: readonly (readonly number[])[]): Float64Array {
  const k = vectors.length;
  if (k === 0) throw new Error('planeFromVectors: no vectors');
  const n = vectors[0].length;
  const state = new Float64Array(n * k);
  for (let c = 0; c < k; c++) {
    if (vectors[c].length !== n) {
      throw new Error(`planeFromVectors: vector ${c} has length ${vectors[c].length}, expected ${n}`);
    }
    for (let r = 0; r < n; r++) state[c * n + r] = vectors[c][r];
  }
  return state;
}

// ─── Isotropy refinement (invariant-form families) ──────────────────────────

/**
 * max |XᵀQX| of the plane state at (buf, off) — 0 iff the plane is isotropic
 * for the (symmetric or alternating) form Q. Representative-dependent in
 * scale; meant for orthonormal frames.
 */
export function makeIsotropyResidual(
  Q: Mat, k: number,
): (buf: Float64Array, off?: number) => number {
  const n = matDim(Q);
  return (buf, off = 0) => {
    let dev = 0;
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < k; b++) {
        let s = 0;
        for (let r = 0; r < n; r++) {
          let qx = 0;
          for (let j = 0; j < n; j++) qx += Q[r * n + j] * buf[off + b * n + j];
          s += buf[off + a * n + r] * qx;
        }
        dev = Math.max(dev, Math.abs(s));
      }
    }
    return dev;
  };
}

/**
 * One Newton step back onto the isotropic locus {X : XᵀQX = 0} of a symmetric
 * form Q: with S = XᵀQX and C = XᵀQ²X, solve the symmetric Sylvester equation
 * C·A + A·C = −S for symmetric A and update X ← X + (QX)·A, which kills the
 * residual to second order (S′ = Aᵀ(QX)ᵀQ(QX)A = O(‖S‖²)).
 *
 * Why a family whose group preserves Q wants this composed into `normalize`:
 * the locus is exactly invariant, but each apply + Gram–Schmidt injects ~ε of
 * isotropy error and the NEXT letter amplifies it by up to cond(g) — along
 * branches like gᵈ the residual grows geometrically (measured: cond(g) per
 * letter, O(1) by depth 8 for cond ≈ 90 generators). Correcting every step
 * pins the walk to the locus at machine precision; the in-locus error the
 * dynamics itself contracts toward the limit set.
 *
 * Returns a per-state refiner for orthonormal-ish frames (call AFTER
 * Gram–Schmidt). The closure owns all scratch. k(k+1)/2 stays tiny (k ≤ 3), so
 * the dense solve is negligible.
 */
export function makeIsotropicRefine(
  Q: Mat, k: number,
): (buf: Float64Array, off: number) => void {
  const n = matDim(Q);
  const m = (k * (k + 1)) / 2;          // dof of a symmetric k×k
  const Y = new Float64Array(n * k);    // QX
  const S = new Float64Array(k * k);
  const C = new Float64Array(k * k);
  const A = new Float64Array(k * k);
  const sys = new Float64Array(m * (m + 1));  // [L | rhs] rows of the solve
  // Symmetric index pairs (i ≤ j) in a fixed order.
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < k; i++) for (let j = i; j < k; j++) pairs.push([i, j]);

  return function refine(buf, off): void {
    for (let c = 0; c < k; c++) {
      for (let r = 0; r < n; r++) {
        let acc = 0;
        for (let j = 0; j < n; j++) acc += Q[r * n + j] * buf[off + c * n + j];
        Y[c * n + r] = acc;
      }
    }
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < k; b++) {
        let s = 0, cc = 0;
        for (let r = 0; r < n; r++) {
          s += buf[off + a * n + r] * Y[b * n + r];
          cc += Y[a * n + r] * Y[b * n + r];
        }
        S[a * k + b] = s;      // XᵀQX
        C[a * k + b] = cc;     // (QX)ᵀ(QX) = XᵀQ²X
      }
    }
    // Build (C·A + A·C)[p] = −S[p] over the symmetric coordinates of A:
    // coefficient of A_{cd} (c ≤ d) in (CA+AC)_{ij} is
    //   C_ic·δ_{dj} + C_id·δ_{cj} + C_jd·δ_{ic} + C_jc·δ_{id}, halved on c = d.
    for (let p = 0; p < m; p++) {
      const [i, j] = pairs[p];
      for (let q = 0; q < m; q++) {
        const [c, d] = pairs[q];
        let coef = 0;
        if (d === j) coef += C[i * k + c];
        if (c === j) coef += C[i * k + d];
        if (i === c) coef += C[j * k + d];
        if (i === d) coef += C[j * k + c];
        if (c === d) coef *= 0.5;
        sys[p * (m + 1) + q] = coef;
      }
      sys[p * (m + 1) + m] = -S[i * k + j];
    }
    // Gaussian elimination with partial pivoting on the m×(m+1) system.
    for (let col = 0; col < m; col++) {
      let piv = col, max = Math.abs(sys[col * (m + 1) + col]);
      for (let r = col + 1; r < m; r++) {
        const v = Math.abs(sys[r * (m + 1) + col]);
        if (v > max) { max = v; piv = r; }
      }
      if (max === 0) return;   // degenerate C (e.g. Q-null frame): leave X as is
      if (piv !== col) {
        for (let q = col; q <= m; q++) {
          const t = sys[col * (m + 1) + q];
          sys[col * (m + 1) + q] = sys[piv * (m + 1) + q];
          sys[piv * (m + 1) + q] = t;
        }
      }
      const inv = 1 / sys[col * (m + 1) + col];
      for (let q = col; q <= m; q++) sys[col * (m + 1) + q] *= inv;
      for (let r = 0; r < m; r++) {
        if (r === col) continue;
        const f = sys[r * (m + 1) + col];
        if (f === 0) continue;
        for (let q = col; q <= m; q++) sys[r * (m + 1) + q] -= f * sys[col * (m + 1) + q];
      }
    }
    for (let p = 0; p < m; p++) {
      const [i, j] = pairs[p];
      const v = sys[p * (m + 1) + m];
      A[i * k + j] = v;
      A[j * k + i] = v;
    }
    // X ← X + Y·A.
    for (let c = 0; c < k; c++) {
      for (let r = 0; r < n; r++) {
        let acc = 0;
        for (let a = 0; a < k; a++) acc += Y[a * n + r] * A[a * k + c];
        buf[off + c * n + r] += acc;
      }
    }
  };
}

// ─── Affine chart normalization (picture time only) ─────────────────────────

/**
 * Per-point affine-chart normalizer for Gr(k, n): writes dst = X · B⁻¹, where B
 * is the k×k block of X at `denomRows`, so dst has the identity in those rows.
 * Returns false (dst untouched) when |det B| < eps — the plane is not
 * transverse to the chart, the Gr analogue of a chart-singular projective
 * point. dst may alias src. The closure owns all scratch; no per-call
 * allocation, safe in embed hot loops.
 */
export function makePlaneChartNormalizer(
  n: number,
  k: number,
  denomRows: readonly number[],
  eps: number = EPS_PLANE_CHART,
): (src: Float64Array, sOff: number, dst: Float64Array, dOff: number) => boolean {
  if (denomRows.length !== k) {
    throw new Error(`makePlaneChartNormalizer: need ${k} denom rows, got ${denomRows.length}`);
  }
  for (const r of denomRows) {
    if (!Number.isInteger(r) || r < 0 || r >= n) {
      throw new Error(`makePlaneChartNormalizer: denom row ${r} out of range [0, ${n})`);
    }
  }
  const rows = denomRows.slice();
  const B = new Float64Array(k * k);      // Gauss-Jordan work: [B | Binv]
  const Binv = new Float64Array(k * k);
  const snap = new Float64Array(n * k);   // src snapshot (dst may alias src)

  return function chartNormalize(src, sOff, dst, dOff): boolean {
    for (let i = 0; i < n * k; i++) snap[i] = src[sOff + i];
    // B[i][j] = X[rows[i]][j];  Binv starts as I.
    Binv.fill(0);
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) B[i * k + j] = snap[j * n + rows[i]];
      Binv[i * k + i] = 1;
    }
    // Gauss-Jordan with partial pivoting, tracking det.
    let det = 1;
    for (let col = 0; col < k; col++) {
      let piv = col, max = Math.abs(B[col * k + col]);
      for (let r = col + 1; r < k; r++) {
        const v = Math.abs(B[r * k + col]);
        if (v > max) { max = v; piv = r; }
      }
      if (piv !== col) {
        det = -det;
        for (let j = 0; j < k; j++) {
          let t = B[col * k + j]; B[col * k + j] = B[piv * k + j]; B[piv * k + j] = t;
          t = Binv[col * k + j]; Binv[col * k + j] = Binv[piv * k + j]; Binv[piv * k + j] = t;
        }
      }
      const d = B[col * k + col];
      det *= d;
      if (d === 0) return false;
      const dInv = 1 / d;
      for (let j = 0; j < k; j++) { B[col * k + j] *= dInv; Binv[col * k + j] *= dInv; }
      for (let r = 0; r < k; r++) {
        if (r === col) continue;
        const f = B[r * k + col];
        if (f === 0) continue;
        for (let j = 0; j < k; j++) {
          B[r * k + j] -= f * B[col * k + j];
          Binv[r * k + j] -= f * Binv[col * k + j];
        }
      }
    }
    if (Math.abs(det) < eps) return false;
    // dst = X · B⁻¹ : dst[r][c] = Σ_j X[r][j] · Binv[j][c].
    for (let c = 0; c < k; c++) {
      for (let r = 0; r < n; r++) {
        let acc = 0;
        for (let j = 0; j < k; j++) acc += snap[j * n + r] * Binv[j * k + c];
        dst[dOff + c * n + r] = acc;
      }
    }
    return true;
  };
}

/**
 * Distance between the spans of two column-stacked ORTHONORMAL n×k frames:
 * ‖Y − X(XᵀY)‖_F = ‖sin Θ‖_F over the principal angles (0 = same plane,
 * √k = orthogonal planes). Symmetric in its arguments up to O(orthonormality
 * error), and — being a residual — accurate down to ~machine epsilon for
 * nearby planes.
 */
export function planeDistance(
  x: Float64Array, y: Float64Array, n: number, k: number,
): number {
  const gram = new Float64Array(k * k);   // gram[a·k + b] = ⟨x_a, y_b⟩
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) {
      let dot = 0;
      for (let r = 0; r < n; r++) dot += x[a * n + r] * y[b * n + r];
      gram[a * k + b] = dot;
    }
  }
  let sum = 0;
  for (let b = 0; b < k; b++) {
    for (let r = 0; r < n; r++) {
      let proj = 0;
      for (let a = 0; a < k; a++) proj += x[a * n + r] * gram[a * k + b];
      const res = y[b * n + r] - proj;
      sum += res * res;
    }
  }
  return Math.sqrt(sum);
}

// ─── Proximal plane via subspace iteration ──────────────────────────────────

export interface ProximalPlane {
  /** Column-stacked orthonormal n×k frame of the attracting k-plane. */
  basepoint: Float64Array;
  /** Frobenius-norm growth of one more unnormalized γ step (≈ |λ₁|·√k scale;
   *  informative iff normalize is set). */
  lambdaMax: number;
  /**
   * Distance between the PLANES before and after one more normalized γ step:
   * ‖X′ − X(XᵀX′)‖_F, the component of the stepped frame outside the old span
   * (= ‖sin Θ‖_F over the principal angles, for orthonormal frames). This —
   * not column drift — is the right convergence measure: when the top of the
   * spectrum is a complex pair (or the dominant eigenvalue is negative) the
   * frame keeps rotating INSIDE a fully converged plane forever. Computed as a
   * residual, not via √(2k − 2‖X′ᵀX‖²) — that form subtracts O(1) quantities
   * and would amplify orthonormality error δ into a √δ noise floor.
   */
  drift: number;
}

/** Deterministic generic n×k frame: mixed signs, irrational-looking magnitudes,
 *  distinct per column — the plane analogue of orbit.ts's defaultSeed. */
function defaultPlaneSeed(n: number, k: number): Float64Array {
  const v = new Float64Array(n * k);
  for (let c = 0; c < k; c++) {
    for (let r = 0; r < n; r++) {
      v[c * n + r] = Math.sin((r + 1) * 1.732 + 0.41 + (c + 1) * 0.977);
    }
  }
  return v;
}

/**
 * Subspace-iterate `word` (apply-order generator codes) on a generic k-plane:
 * repeated apply + Stiefel orthonormalization converges to the span of the top
 * k eigendirections whenever |λ_k| > |λ_{k+1}| (certify with
 * seed.ts's `makeProximalGapCriterion(k)` on the VECTOR action, whose
 * eigenvalues are the true spectrum of the word).
 */
export function computeProximalPlane(
  action: PlaneAction,
  word: readonly number[],
  iterations: number,
  seed?: Float64Array,
): ProximalPlane {
  const { n, k, stateDim } = action;
  const v = seed ? new Float64Array(seed) : defaultPlaneSeed(n, k);
  if (action.normalize) action.normalize(v, 0);

  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < word.length; i++) action.apply(word[i], v, 0, v, 0);
    if (action.normalize) action.normalize(v, 0);
  }

  const tmp = new Float64Array(v);
  for (let i = 0; i < word.length; i++) action.apply(word[i], tmp, 0, tmp, 0);
  let fro2 = 0;
  for (let i = 0; i < stateDim; i++) fro2 += tmp[i] * tmp[i];
  const lambdaMax = Math.sqrt(fro2);

  if (action.normalize) action.normalize(tmp, 0);
  const drift = planeDistance(tmp, v, n, k);

  return { basepoint: v, lambdaMax, drift };
}
