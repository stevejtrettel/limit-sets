/**
 * Symmetric bilinear forms: signature, invariance checks, and congruence.
 *
 * Different sources hand us the "same" orthogonal group preserving different
 * Gram matrices: a group with gᵀQ′g = Q′ is carried onto the group preserving
 * Q by g ↦ P g P⁻¹ for any P with PᵀQP = Q′ (then (PgP⁻¹)ᵀ Q (PgP⁻¹) =
 * P⁻ᵀ gᵀQ′g P⁻¹ = P⁻ᵀQ′P⁻¹ = Q). By Sylvester's law such a P exists exactly
 * when the signatures agree; `congruenceTransform` computes one via
 * eigendecomposition of each form (jacobiSymmetricEig), normalizing both to the
 * common diagonal (+1, …, +1, −1, …, −1). P is far from unique — any choice
 * conjugates the group into O(Q), and the limit set only moves by a projective
 * transformation.
 *
 * Abilities only, no example data: which Q a family standardizes on is catalog
 * data (e.g. examples/o42's Q_O42).
 */

import { type Mat, matDim, matMul, matInverse, matTranspose } from './matrix.ts';
import { jacobiSymmetricEig } from './linalg.ts';

export interface Signature { pos: number; neg: number; zero: number; }

/** Eigenvalue tolerance: |λ| below this counts as a zero (degenerate) direction. */
const EPS_DEGENERATE = 1e-10;

/** Signature (p, q, z) of a symmetric form (symmetry is trusted, not checked). */
export function formSignature(Q: Mat, tol: number = EPS_DEGENERATE): Signature {
  const n = matDim(Q);
  const M: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => Q[r * n + c]));
  const { vals } = jacobiSymmetricEig(M, n);
  let pos = 0, neg = 0, zero = 0;
  for (const v of vals) {
    if (v > tol) pos++;
    else if (v < -tol) neg++;
    else zero++;
  }
  return { pos, neg, zero };
}

/** max |gᵀQg − Q| — zero iff g preserves the form. */
export function formResidual(g: Mat, Q: Mat): number {
  const R = matMul(matTranspose(g), matMul(Q, g));
  let dev = 0;
  for (let i = 0; i < Q.length; i++) dev = Math.max(dev, Math.abs(R[i] - Q[i]));
  return dev;
}

/** Does g preserve Q, up to tol? */
export function preservesForm(g: Mat, Q: Mat, tol = 1e-9): boolean {
  return formResidual(g, Q) <= tol;
}

/**
 * C with CᵀQC = diag(+1, …, +1, −1, …, −1) (positives first, each group in
 * descending |λ|): columns are eigenvectors of Q scaled by 1/√|λ|. Throws on a
 * degenerate form. The fixed ordering is what lets two normalizers compose into
 * a congruence — both forms land on the SAME diagonal.
 */
function signatureNormalizer(Q: Mat): Mat {
  const n = matDim(Q);
  const M: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => Q[r * n + c]));
  const { vals, vecs } = jacobiSymmetricEig(M, n);
  const order = vals
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (a.v > 0) === (b.v > 0)
      ? Math.abs(b.v) - Math.abs(a.v)
      : (a.v > 0 ? -1 : 1));
  const C = new Float64Array(n * n);
  for (let c = 0; c < n; c++) {
    const { v, i } = order[c];
    if (Math.abs(v) < EPS_DEGENERATE) {
      throw new Error(`signatureNormalizer: form is degenerate (|λ| = ${Math.abs(v).toExponential(2)})`);
    }
    const s = 1 / Math.sqrt(Math.abs(v));
    for (let r = 0; r < n; r++) C[r * n + c] = vecs[i][r] * s;
  }
  return C;
}

/**
 * P with PᵀAP = B, for symmetric forms of equal dimension and signature
 * (throws otherwise): P = C_A · C_B⁻¹ where C_XᵀXC_X is the common signature
 * diagonal.
 */
export function congruenceTransform(A: Mat, B: Mat): Mat {
  if (matDim(A) !== matDim(B)) throw new Error('congruenceTransform: dimension mismatch');
  const sa = formSignature(A), sb = formSignature(B);
  if (sa.pos !== sb.pos || sa.neg !== sb.neg || sa.zero !== sb.zero) {
    throw new Error(
      `congruenceTransform: signatures differ — (${sa.pos},${sa.neg},${sa.zero}) vs (${sb.pos},${sb.neg},${sb.zero})`,
    );
  }
  return matMul(signatureNormalizer(A), matInverse(signatureNormalizer(B)));
}

/**
 * Conjugate a generating set preserving Q′ into the group preserving Q:
 * returns P (with PᵀQP = Q′) and gens g ↦ P g P⁻¹. Each input is checked
 * against Q′ and each output against Q, so a wrong Q′ fails loudly here, not
 * as a garbled limit set.
 */
export function conjugateToForm(
  gens: readonly Mat[],
  Qprime: Mat,
  Q: Mat,
  tol = 1e-9,
): { P: Mat; gens: Mat[] } {
  const P = congruenceTransform(Q, Qprime);
  const Pinv = matInverse(P);
  const out = gens.map((g, i) => {
    const dev = formResidual(g, Qprime);
    if (dev > tol) {
      throw new Error(`conjugateToForm: generator ${i} does not preserve Q′ (‖gᵀQ′g − Q′‖ = ${dev.toExponential(2)})`);
    }
    const h = matMul(P, matMul(g, Pinv));
    const devQ = formResidual(h, Q);
    if (devQ > Math.max(tol, 1e3 * dev + 1e-9)) {
      throw new Error(`conjugateToForm: conjugated generator ${i} fails to preserve Q (‖hᵀQh − Q‖ = ${devQ.toExponential(2)})`);
    }
    return h;
  });
  return { P, gens: out };
}
