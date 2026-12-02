/**
 * Shared drawing for the gallery limit-set atlases (hypergeometric, O(5),
 * O(4,2)): a limit set in a projective space or a Grassmannian becomes a cloud
 * of ink dots in R³.
 *
 * SAMPLING. Points are w·ξ for words w = s₁s₂…s_d of the walk (non-backtracking),
 * ξ = the seed, an attracting fixed point of a loxodromic element, so every
 * point drawn is an honest point of the limit set. The tree is grown by
 * appending letters on the RIGHT, keeping the running matrix of w: then the
 * subtree under w is the cylinder w·Λ_{s_d}, which shrinks as w grows. The
 * frontier is expanded best-first — always the word whose cylinder is largest
 * (estimated by how far its children's points spread) — until the point budget
 * is spent. This gives an even resolution along the set, where a fixed-depth
 * BFS leaves gaps and clumps.
 *
 * PICTURE. A k-plane W ⊂ Rⁿ goes to its orthogonal projector P_W = X·Xᵀ (X an
 * orthonormal frame), a point of Sym(n); for lines this is the Veronese map
 * [v] ↦ vvᵀ/|v|². It is well defined on RPⁿ⁻¹ and Gr(k, n) (no sign or chart
 * choices), an embedding, and bounded — nothing is thrown to infinity by a
 * chart. Sym(n) is then projected to R³ along the three principal axes of the
 * cloud (PCA), the linear view that keeps the most of it.
 *
 * COLOUR. The fourth principal coordinate — the largest direction the 3D
 * picture leaves out — on a two-ink ramp. Strands that cross in the picture but
 * are apart in Sym(n) get different inks.
 */
import * as THREE from 'three';

import { jacobiSymmetricEig } from '@/core/linalg';
import type { GroupAction } from '@/core/group';
import { oklchLinear } from '../_gallery/house';

// ── projector features ──────────────────────────────────────────────────────

/** Projector features of an n×k column-stacked frame Y (at off), into f[fo…]:
 *  the upper triangle of X·Xᵀ (X = orthonormalized Y), off-diagonals ×√2 so
 *  that |f − f′| is the Frobenius distance of the projectors. */
function features(Y: Float64Array, off: number, n: number, k: number, f: Float32Array, fo: number, X: Float64Array): boolean {
  for (let c = 0; c < k; c++) {
    for (let r = 0; r < n; r++) X[c * n + r] = Y[off + c * n + r];
    for (let p = 0; p < c; p++) {
      let d = 0;
      for (let r = 0; r < n; r++) d += X[p * n + r] * X[c * n + r];
      for (let r = 0; r < n; r++) X[c * n + r] -= d * X[p * n + r];
    }
    let s = 0;
    for (let r = 0; r < n; r++) s += X[c * n + r] ** 2;
    if (!(s > 1e-280)) return false;
    s = 1 / Math.sqrt(s);
    for (let r = 0; r < n; r++) X[c * n + r] *= s;
  }
  let m = fo;
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let p = 0;
      for (let c = 0; c < k; c++) p += X[c * n + i] * X[c * n + j];
      f[m++] = i === j ? p : Math.SQRT2 * p;
    }
  }
  return true;
}

/** The n×n matrix of each generator code, read off a (linear) matrix action. */
export function generatorMatrices(action: GroupAction): Float64Array[] {
  const n = action.stateDim;
  const e = new Float64Array(n), col = new Float64Array(n);
  return Array.from({ length: action.numGenerators }, (_, g) => {
    const M = new Float64Array(n * n);
    for (let j = 0; j < n; j++) {
      e.fill(0); e[j] = 1;
      action.apply(g, e, 0, col, 0);
      for (let i = 0; i < n; i++) M[i * n + j] = col[i];
    }
    return M;
  });
}

/** Plücker coordinates of the orthonormal frame X (k = 1: the unit vector;
 *  k = 2: the 2×2 minors), a unit vector defined up to sign. */
function plucker(X: Float64Array, n: number, k: number, out: Float32Array, off: number): void {
  if (k === 1) { for (let i = 0; i < n; i++) out[off + i] = X[i]; return; }
  let m = off;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out[m++] = X[i] * X[n + j] - X[j] * X[n + i];
}
const pluckerDim = (n: number, k: number): number => (k === 1 ? n : (n * (n - 1)) / 2);

export interface Sample {
  /** Plücker vector per point (dim PD), sign arbitrary. */
  plk: Float32Array;
  PD: number;
  /** D = n(n+1)/2 projector features per point. */
  feat: Float32Array;
  D: number;
  /** first letter per point (255 = the seed itself). */
  letter: Uint8Array;
  count: number;
}

/**
 * Adaptive limit-set sample. `mats` the generator matrices (row-major n×n),
 * `inverse` the walk's inverse table, `seed` an n×k column-stacked frame of a
 * point of the limit set.
 */
const DECAY = 0.93;

/** Smallest m ≤ 120 with Sᵐ = ±λ·I (projectively trivial), else 0. */
function finiteOrder(S: Float64Array, n: number): number {
  let P = Float64Array.from(S);
  const T = new Float64Array(n * n);
  for (let m = 1; m <= 120; m++) {
    let mx = 0;
    for (let i = 0; i < n * n; i++) mx = Math.max(mx, Math.abs(P[i]));
    const d = P[0] / mx;
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      off = Math.max(off, Math.abs(P[i * n + j] / mx - (i === j ? d : 0)));
    }
    if (Math.abs(Math.abs(d) - 1) < 1e-9 && off < 1e-9) return m;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let v = 0;
      for (let l = 0; l < n; l++) v += P[i * n + l] * S[l * n + j];
      T[i * n + j] = v;
    }
    let nm = 0;
    for (let i = 0; i < n * n; i++) nm = Math.max(nm, Math.abs(T[i]));
    P = Float64Array.from(T, (v) => v / nm);
  }
  return 0;
}

/** Debug hook: called with every drawn frame (verification only). */
export let frameCheck: ((f: Float64Array) => void) | null = null;
export function setFrameCheck(f: ((f: Float64Array) => void) | null): void { frameCheck = f; }

function sampleCore(
  mats: readonly Float64Array[], inverse: ArrayLike<number>, seed: Float64Array, m: number,
  toFrame: (v: Float64Array, out: Float64Array) => void, n: number, k: number,
  opts: { budget: number },
): Sample {
  // the walk runs in R^m (Rⁿ itself for lines, ∧²Rⁿ for planes); a state
  // vector becomes an n×k frame only for drawing
  const G = mats.length;
  const D = (n * (n + 1)) / 2;
  const nk = n * k, nn = m * m;
  const cap = opts.budget;
  const vec = new Float64Array(m);
  const seedNorm = Math.hypot(...seed);

  // y_s = s·ξ for each generator
  const ys = mats.map((S) => {
    const y = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let j = 0; j < m; j++) s += S[i * m + j] * seed[j];
      y[i] = s;
    }
    return y;
  });

  // Generators of finite order m: walk the cyclic factor in normal form
  // (runs of s at most ⌊m/2⌋, of s⁻¹ at most ⌊(m−1)/2⌋), else the tree repeats
  // itself forever without shrinking.
  const maxRun = mats.map((S, s) => {
    const o = finiteOrder(S, m);
    if (!o) return 1 << 14;
    return s <= inverse[s] ? Math.floor(o / 2) : Math.floor((o - 1) / 2);
  });

  const feat = new Float32Array((cap + 1) * D);
  const PD = pluckerDim(n, k);
  const plk = new Float32Array((cap + 1) * PD);
  const letter = new Uint8Array(cap + 1);
  const X = new Float64Array(nk), pt = new Float64Array(nk);
  const gf = new Float32Array(D);
  let count = 0;
  toFrame(seed, pt);
  if (!features(pt, 0, n, k, feat, 0, X)) return { plk, PD, feat, D, letter, count: 0 };
  plucker(X, n, k, plk, 0);
  letter[0] = 255;
  count = 1;

  // Frontier: a max-heap on cylinder size. Each node keeps its matrix (float32
  // pool, slots recycled), last letter, first letter, and its point's row in feat.
  const maxLive = Math.ceil((cap * Math.max(1, G - 2)) / Math.max(1, G - 1)) + G + 8;
  const pool = new Float64Array(maxLive * nn);
  const free: number[] = [];
  for (let i = maxLive - 1; i >= 0; i--) free.push(i);
  const hPri = new Float64Array(maxLive), hSlot = new Int32Array(maxLive);
  const nLast = new Int16Array(maxLive), nRun = new Int16Array(maxLive), nDepth = new Int16Array(maxLive), nFirst = new Uint8Array(maxLive), nRow = new Int32Array(maxLive);
  let hn = 0;
  const push = (p: number, slot: number): void => {
    let i = hn++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (hPri[up] >= p) break;
      hPri[i] = hPri[up]; hSlot[i] = hSlot[up]; i = up;
    }
    hPri[i] = p; hSlot[i] = slot;
  };
  const pop = (): number => {
    const top = hSlot[0];
    const p = hPri[--hn], s = hSlot[hn];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= hn) break;
      if (c + 1 < hn && hPri[c + 1] > hPri[c]) c++;
      if (hPri[c] <= p) break;
      hPri[i] = hPri[c]; hSlot[i] = hSlot[c]; i = c;
    }
    hPri[i] = p; hSlot[i] = s;
    return top;
  };

  const M = new Float64Array(nn), N = new Float64Array(nn);
  const seen = new Set<number>();
  /** Create node w·s from parent matrix M (last letter `last`, first `first`):
   *  emit its point, estimate its cylinder by its children's spread, queue it. */
  const create = (s: number, first: number, run: number, depth: number): void => {
    if (run > maxRun[s]) return;
    const S = mats[s];
    let mx = 0, sgn = 1;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      let v = 0;
      for (let l = 0; l < m; l++) v += M[i * m + l] * S[l * m + j];
      N[i * m + j] = v;
      if (Math.abs(v) > mx) { mx = Math.abs(v); sgn = v < 0 ? -1 : 1; }
    }
    if (!(mx > 0) || !Number.isFinite(mx)) return;
    // projectively normalized (largest entry +1), so equal group elements —
    // relations the walk does not know about — give equal matrices: skip repeats
    let h1 = 0, h2 = 0;
    for (let i = 0; i < nn; i++) {
      N[i] /= sgn * mx;
      const q = Math.round(N[i] * 1e5);
      h1 = (Math.imul(h1, 31) + q) | 0;
      h2 = (Math.imul(h2, 1000003) ^ q) | 0;
    }
    const key = h1 * 4294967296 + (h2 >>> 0);
    if (seen.has(key)) return;
    seen.add(key);
    // its point N·ξ
    for (let i = 0; i < m; i++) {
      let v = 0;
      for (let j = 0; j < m; j++) v += N[i * m + j] * seed[j];
      vec[i] = v;
    }
    // N has largest entry 1: a tiny N·ξ means ξ sits almost in the hyperplane
    // N crushes, and the point would be rounding noise — drop it
    if (Math.hypot(...vec) < 1e-7 * seedNorm) return;
    toFrame(vec, pt);
    frameCheck?.(pt);
    const row = count;
    if (!features(pt, 0, n, k, feat, row * D, X)) return;
    plucker(X, n, k, plk, row * PD);
    letter[row] = first;
    count++;
    // spread: its children's points N·y_t
    let spread = 0;
    for (let t = 0; t < G; t++) {
      if (t === inverse[s]) continue;
      const y = ys[t];
      for (let i = 0; i < m; i++) {
        let v = 0;
        for (let j = 0; j < m; j++) v += N[i * m + j] * y[j];
        vec[i] = v;
      }
      if (Math.hypot(...vec) < 1e-7 * seedNorm) continue;
      toFrame(vec, pt);
      if (!features(pt, 0, n, k, gf, 0, X)) continue;
      let dd = 0;
      for (let a = 0; a < D; a++) { const u = gf[a] - feat[row * D + a]; dd += u * u; }
      if (dd > spread) spread = dd;
    }
    const slot = free.pop();
    if (slot === undefined) return;
    pool.set(N, slot * nn);
    nLast[slot] = s; nFirst[slot] = first; nRow[slot] = row; nRun[slot] = run; nDepth[slot] = depth;
    // a slight preference for short words keeps any non-shrinking branch
    // (a relation the walk does not know about) from eating the budget
    push(spread * DECAY ** depth, slot);
  };

  // root: identity
  M.fill(0);
  for (let i = 0; i < m; i++) M[i * m + i] = 1;
  for (let s = 0; s < G; s++) create(s, s, 1, 1);
  while (hn > 0 && count + G <= cap) {
    if (hPri[0] < 1e-12) break;
    const slot = pop();
    for (let i = 0; i < nn; i++) M[i] = pool[slot * nn + i];
    const last = nLast[slot], first = nFirst[slot], run = nRun[slot], depth = nDepth[slot];
    free.push(slot);
    for (let s = 0; s < G; s++) if (s !== inverse[last]) create(s, first, s === last ? run + 1 : 1, depth + 1);
  }
  return { plk, PD, feat, D, letter, count };
}

/** ∧²M on ∧²Rⁿ, basis e_i∧e_j (i < j) in lexicographic order. */
function wedge2(M: Float64Array, n: number): Float64Array {
  const m = (n * (n - 1)) / 2;
  const W = new Float64Array(m * m);
  let r = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++, r++) {
    let c = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++, c++) {
      W[r * m + c] = M[i * n + a] * M[j * n + b] - M[i * n + b] * M[j * n + a];
    }
  }
  return W;
}

/** A frame (n×2, column-stacked) of the plane with Plücker vector p: two
 *  independent columns of the antisymmetric matrix P with P_ij = p_ij. */
function frameFromPlucker(n: number): (p: Float64Array, out: Float64Array) => void {
  const P = new Float64Array(n * n);
  return (p, out) => {
    let r = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++, r++) { P[i * n + j] = p[r]; P[j * n + i] = -p[r]; }
    // column of largest norm, then the column farthest from it
    let best = 0, bn = -1;
    for (let c = 0; c < n; c++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += P[i * n + c] ** 2;
      if (s > bn) { bn = s; best = c; }
    }
    const inv = 1 / Math.sqrt(bn || 1);
    for (let i = 0; i < n; i++) out[i] = P[i * n + best] * inv;
    let best2 = 0, b2 = -1;
    for (let c = 0; c < n; c++) {
      if (c === best) continue;
      let d = 0, s = 0;
      for (let i = 0; i < n; i++) d += P[i * n + c] * out[i];
      for (let i = 0; i < n; i++) s += (P[i * n + c] - d * out[i]) ** 2;
      if (s > b2) { b2 = s; best2 = c; }
    }
    for (let i = 0; i < n; i++) out[n + i] = P[i * n + best2];
  };
}

/**
 * Adaptive limit-set sample. `mats` the generator matrices (row-major n×n),
 * `inverse` the walk's inverse table, `seed` an n×k column-stacked frame of a
 * point of the limit set (k = 1: a line; k = 2: a plane). Planes are walked as
 * lines in ∧²Rⁿ — products of long words crush a 2-frame toward its first
 * singular direction and lose the plane to rounding, while its Plücker line
 * stays well conditioned.
 */
export function sampleLimitSet(
  mats: readonly Float64Array[], inverse: ArrayLike<number>, seed: Float64Array, n: number, k: number,
  opts: { budget: number },
): Sample {
  if (k === 1) return sampleCore(mats, inverse, seed, n, (v, out) => out.set(v), n, 1, opts);
  if (k !== 2) throw new Error('sampleLimitSet: k must be 1 or 2');
  const p = new Float64Array((n * (n - 1)) / 2);
  let r = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++, r++) p[r] = seed[i] * seed[n + j] - seed[j] * seed[n + i];
  return sampleCore(mats.map((M) => wedge2(M, n)), inverse, p, p.length, frameFromPlucker(n), n, 2, opts);
}

// ── projection to R³ ────────────────────────────────────────────────────────

export interface Cloud {
  /** xyz per point, scaled so the 99.5th-percentile radius is 1. */
  pos: Float32Array;
  /** the 4th principal coordinate (the first one the picture cannot show),
   *  scaled to [−1, 1] by its 2nd/98th percentiles; 0 when there is none. */
  hidden: Float32Array;
  letter: Uint8Array;
  count: number;
}

/**
 * When the limit set misses a hyperplane c^⊥ (it lies in one affine chart),
 * the sign of each Plücker vector can be fixed by ⟨p, c⟩ > 0, and the set
 * lifts continuously to the sphere — a LINEAR picture (a conic stays an
 * ellipse), where the projector map is quadratic. c = the dominant axis of
 * Σ ppᵀ; accepted when every point has |⟨p, c⟩| ≥ 0.08. Returns the
 * sign-fixed vectors, or null.
 */
function linearLift(s: Sample, force: boolean): Float32Array | null {
  const { plk, PD, count } = s;
  const C: number[][] = Array.from({ length: PD }, () => Array(PD).fill(0));
  const step = Math.max(1, Math.floor(count / 40000));
  for (let i = 0; i < count; i += step) {
    const o = i * PD;
    for (let a = 0; a < PD; a++) for (let b = a; b < PD; b++) C[a][b] += plk[o + a] * plk[o + b];
  }
  for (let a = 0; a < PD; a++) for (let b = 0; b < a; b++) C[a][b] = C[b][a];
  const { vals, vecs } = jacobiSymmetricEig(C, PD);
  let top = 0;
  for (let i = 1; i < PD; i++) if (vals[i] > vals[top]) top = i;
  let c = vecs.map((row) => row[top]);
  const out = new Float32Array(count * PD);
  let minDot = Infinity;
  // refine c toward the centre of the sign-fixed cloud (for a cone section the
  // dominant moment axis need not separate; the mean of the lifted points does)
  for (let it = 0; it < 8; it++) {
    const mean = new Float64Array(PD);
    minDot = Infinity;
    for (let i = 0; i < count; i++) {
      const o = i * PD;
      let d = 0;
      for (let a = 0; a < PD; a++) d += plk[o + a] * c[a];
      const sg = d < 0 ? -1 : 1;
      minDot = Math.min(minDot, Math.abs(d));
      for (let a = 0; a < PD; a++) { out[o + a] = sg * plk[o + a]; mean[a] += out[o + a]; }
    }
    if (minDot >= 0.08) break;
    const nm = Math.hypot(...mean);
    if (!(nm > 0)) break;
    c = Array.from(mean, (v) => v / nm);
  }
  return force || minDot >= 0.08 ? out : null;
}

/** PCA of the sample (linear lift or projector features) → R³. */
export function projectSample(s: Sample, mode: 'auto' | 'linear' | 'projector' = 'auto'): Cloud & { linear: boolean } {
  const lin = mode === 'projector' ? null : linearLift(s, mode === 'linear');
  const feat = lin ?? s.feat, D = lin ? s.PD : s.D;
  const count = s.count;
  const step = Math.max(1, Math.floor(count / 40000));
  const mean = new Float64Array(D);
  const cov = new Float64Array(D * D);
  let m = 0;
  for (let i = 0; i < count; i += step) {
    const o = i * D;
    for (let a = 0; a < D; a++) {
      mean[a] += feat[o + a];
      for (let b = a; b < D; b++) cov[a * D + b] += feat[o + a] * feat[o + b];
    }
    m++;
  }
  for (let a = 0; a < D; a++) mean[a] /= m;
  const C: number[][] = [];
  for (let a = 0; a < D; a++) {
    C.push([]);
    for (let b = 0; b < D; b++) C[a].push((a <= b ? cov[a * D + b] : cov[b * D + a]) / m - mean[a] * mean[b]);
  }
  const { vals, vecs: E } = jacobiSymmetricEig(C, D);
  const order = vals.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]).map((p) => p[1]);
  const axes = [0, 1, 2, 3].map((j) => Float64Array.from({ length: D }, (_, r) => (j < D ? E[r][order[j]] : 0)));

  const pos = new Float32Array(count * 3);
  const hidden = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * D;
    for (let j = 0; j < 4; j++) {
      const ax = axes[j];
      let t = 0;
      for (let a = 0; a < D; a++) t += (feat[o + a] - mean[a]) * ax[a];
      if (j < 3) pos[3 * i + j] = t; else hidden[i] = t;
    }
  }
  {
    const hs: number[] = [];
    for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 5000))) hs.push(hidden[i]);
    hs.sort((a, b) => a - b);
    const lo = hs[Math.floor(hs.length * 0.02)] ?? 0, hi = hs[Math.floor(hs.length * 0.98)] ?? 0;
    const span = hi - lo > 1e-9 && vals[order[3]] > 1e-8 * vals[order[0]] ? hi - lo : 0;
    for (let i = 0; i < count; i++) hidden[i] = span ? Math.max(-1, Math.min(1, (2 * (hidden[i] - lo)) / span - 1)) : 0;
  }
  const sstep = Math.max(1, Math.floor(count / 5000));
  const radii: number[] = [];
  for (let i = 0; i < count; i += sstep) radii.push(Math.hypot(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]));
  radii.sort((a, b) => a - b);
  const r = radii[Math.floor(radii.length * 0.995)] || 1;
  for (let i = 0; i < count * 3; i++) pos[i] /= r;
  return { pos, hidden, letter: s.letter.subarray(0, count), count, linear: !!lin };
}

// ── the ink material ────────────────────────────────────────────────────────

const mats: THREE.ShaderMaterial[] = [];
window.addEventListener('resize', () => {
  for (const m of mats) m.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
});

/**
 * Translucent round ink dots: alpha-blended so density reads as darker ink
 * (like the offline accumulation renders), with a depth cue — dots behind the
 * centre fade toward the paper and shrink slightly.
 */
export function inkCloudMaterial(paper: THREE.Color, dark: boolean): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uSize: { value: 2.0 },
      uAlpha: { value: 0.5 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uRefDepth: { value: 4 },
      uPaper: { value: paper },
      uFog: { value: 0.7 },
      uFogNear: { value: 3 },
      uFogFar: { value: 5 },
    },
    vertexShader: /* glsl */`
      uniform float uSize, uPixelRatio, uRefDepth;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vDepth = -mv.z;
        gl_PointSize = max(1.0, uSize * uPixelRatio * clamp(uRefDepth / vDepth, 0.6, 1.6));
        vColor = color;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uPaper;
      uniform float uFog, uFogNear, uFogFar, uAlpha;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float f = uFog * smoothstep(uFogNear, uFogFar, vDepth);
        float a = uAlpha * (1.0 - smoothstep(0.5, 1.0, r2)) * (1.0 - 0.7 * f);
        gl_FragColor = vec4(mix(vColor, uPaper, f * 0.55), a);
        #include <colorspace_fragment>
      }`,
  });
  mats.push(m);
  return m;
}

/** A two-ink OKLCH ramp, sampled: t ∈ [−1, 1] → linear RGB. Interpolated in
 *  OKLCH (lightness, chroma, hue), so the middle stays saturated. */
export function inkRamp(a: readonly [number, number, number], b: readonly [number, number, number], steps = 64): Float32Array {
  const out = new Float32Array(steps * 3);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    let dh = b[2] - a[2];
    if (dh > 180) dh -= 360;
    if (dh < -180) dh += 360;
    out.set(oklchLinear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + dh * t), 3 * i);
  }
  return out;
}

/** Build/refresh the Points geometry; colour = the hidden coordinate on `ramp`. */
export function fillGeometry(geom: THREE.BufferGeometry, c: Cloud, ramp: Float32Array): void {
  const steps = ramp.length / 3;
  const col = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) {
    const k = Math.round(((c.hidden[i] + 1) / 2) * (steps - 1)) * 3;
    col[3 * i] = ramp[k]; col[3 * i + 1] = ramp[k + 1]; col[3 * i + 2] = ramp[k + 2];
  }
  geom.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geom.setDrawRange(0, c.count);
}

/** Dot size + alpha for a cloud of `count` points: sparse clouds draw bolder. */
export function inkWeight(count: number): { size: number; alpha: number } {
  const t = Math.min(1, Math.max(0, Math.log10(count / 5000) / Math.log10(300000 / 5000)));
  return { size: 3.2 - 1.2 * t, alpha: 0.9 - 0.45 * t };
}
