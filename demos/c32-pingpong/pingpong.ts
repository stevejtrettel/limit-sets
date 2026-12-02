/**
 * The C-32 ping-pong, as data for the gallery picture.
 *
 * Everything is in the u-basis, where K and the certificate live:
 *   K      = cone on the 254 extremal rays (`c32-cone`; 33 facets, 680 edges, exact)
 *   Gᵢ     = the eleven branch maps T⁻¹, ±T⁻¹Sᵏ, ±T⁻¹SᵏE (`coneCertificateMaps`),
 *            with GᵢK ⊆ K certified exactly in integers (npm run verify-c32)
 *   pieces = G_w K for words w = i₁…i_d in the eleven letters, so
 *            G_{i₁…i_d}K ⊆ G_{i₁…i_{d−1}}K ⊆ … ⊆ K.
 *
 * A limit point y ∈ ℙ(K) gets its ITINERARY by peeling: find the unique i with
 * Gᵢ⁻¹y ∈ K, replace y by Gᵢ⁻¹y, repeat. The pieces of one level have disjoint
 * interiors, so the letter is unique (checked numerically: 0 ambiguous points).
 * The rest of Λ — the part outside ℙ(K) — gets no itinerary.
 */
import { c32Cone } from '@/examples/hypergeometric/c32-cone';
import { exampleById } from '@/examples/hypergeometric/degree6-symplectic';
import { cyclotomicProduct } from '@/core/polynomial';
import { buildHyperGroup, coneCertificateMaps } from '@/examples/hypergeometric/c32-certificate/group';
import { invert6, matmul6 } from '@/examples/hypergeometric/c32-certificate/mat6';

type M6 = number[][];

const C32 = exampleById('c32');
export const C32_EXAMPLE = C32;
const GROUP = buildHyperGroup(cyclotomicProduct(C32.alpha), cyclotomicProduct(C32.beta));

/** The eleven branch maps, in the certificate's order G0…G10. */
export const BRANCH = coneCertificateMaps(GROUP.S, GROUP.Tinv, GROUP.E);
const G: M6[] = BRANCH.map((b) => b.G);
/** Gᵢ⁻¹ — integer (det ±1), snapped. */
const GINV: M6[] = G.map((m) => invert6(m).map((r) => r.map((x) => Math.round(x))));
/** P: u-basis → companion coordinates (x = P·y). */
export const P_U: M6 = GROUP.P;
const PINV: M6 = invert6(P_U);

export const K = c32Cone();
const FACETS = K.facets;

/** Letter i ↦ (k, flip): G0 = T⁻¹ (k = 0); then T⁻¹Sᵏ and T⁻¹SᵏE for k = 1…5. */
export function letterKind(i: number): { k: number; e: boolean } {
  return i === 0 ? { k: 0, e: false } : { k: (i + 1) >> 1, e: i % 2 === 0 };
}

const I6: M6 = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? 1 : 0)));

/** All words of length d (as letter arrays) with their matrices G_w = G_{i₁}⋯G_{i_d}. */
export function wordsOfLength(d: number): { w: number[]; M: M6 }[] {
  let out: { w: number[]; M: M6 }[] = [{ w: [], M: I6 }];
  for (let l = 0; l < d; l++) {
    const next: { w: number[]; M: M6 }[] = [];
    for (const { w, M } of out) for (let i = 0; i < 11; i++) next.push({ w: [...w, i], M: matmul6(M, G[i]) });
    out = next;
  }
  return out;
}

/** The rays of G_w K, carried to companion coordinates (P·G_w·r) for the chart. */
export function pieceRaysCompanion(M: M6): Float64Array {
  const PM = matmul6(P_U, M);
  const out = new Float64Array(K.rays.length * 6);
  K.rays.forEach((r, n) => {
    // scale so the chart's 1e-3 cutoff never bites on a genuine ray
    let nrm = 0;
    const v = new Array(6).fill(0);
    for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) v[i] += PM[i][j] * r[j]; nrm += v[i] * v[i]; }
    nrm = Math.sqrt(nrm);
    for (let i = 0; i < 6; i++) out[6 * n + i] = v[i] / nrm;
  });
  return out;
}

/** y ∈ K (y in u-coords, already sign-normalised to y₀ > 0)? */
function inK(y: Float64Array, tol: number): boolean {
  for (const f of FACETS) {
    let d = 0;
    for (let j = 0; j < 6; j++) d += f[j] * y[j];
    if (d < -tol) return false;
  }
  return true;
}

function normalise(y: Float64Array): void {
  let n = 0;
  for (let j = 0; j < 6; j++) n += y[j] * y[j];
  n = Math.sqrt(n) * (y[0] < 0 ? -1 : 1);
  for (let j = 0; j < 6; j++) y[j] /= n;
}

/**
 * Itineraries of the orbit points (companion coords, stateDim 6) up to `depth`
 * letters. Returns per point: −1 if outside ℙ(K), else the number of letters
 * found, with the letters packed in `letters[depth·p + l]`.
 */
export function itineraries(vecs: Float64Array, count: number, depth: number): { level: Int8Array; letters: Uint8Array } {
  const level = new Int8Array(count);
  const letters = new Uint8Array(count * depth);
  const y = new Float64Array(6), z = new Float64Array(6);
  const TOL = 1e-9;
  for (let p = 0; p < count; p++) {
    for (let i = 0; i < 6; i++) {
      let s = 0;
      for (let j = 0; j < 6; j++) s += PINV[i][j] * vecs[6 * p + j];
      y[i] = s;
    }
    normalise(y);
    if (!inK(y, TOL)) { level[p] = -1; continue; }
    let l = 0;
    for (; l < depth; l++) {
      let hit = -1;
      for (let g = 0; g < 11 && hit < 0; g++) {
        const Mi = GINV[g];
        for (let i = 0; i < 6; i++) {
          let s = 0;
          for (let j = 0; j < 6; j++) s += Mi[i][j] * y[j];
          z[i] = s;
        }
        normalise(z);
        if (inK(z, TOL)) hit = g;
      }
      if (hit < 0) break;
      letters[depth * p + l] = hit;
      y.set(z);   // the search stops on the hit, so z = Gₕᵢₜ⁻¹y
    }
    level[p] = l;
  }
  return { level, letters };
}
