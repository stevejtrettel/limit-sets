/**
 * The (p,q,r) triangle group data the sampler needs: deformed reflections at
 * phase φ, and the R-Fuchsian (φ = π) triangle — reflections, outward normals
 * with Gram entries −cos(π/n), and the incentre — used to enumerate elements.
 */
import type { CMat } from '../../src/core/complexMatrix.ts';
import {
  triangleGroupMirrors, triangleGroupReflections, type TriangleOrders,
} from '../../src/examples/complex-hyperbolic/triangleGroup.ts';
import type { TriangleData } from './limitCurve.ts';

const realDot = (a: Float64Array, b: Float64Array): number => a[0] * b[0] + a[2] * b[2] - a[4] * b[4];

export function fuchsianTriangle(orders: TriangleOrders): Omit<TriangleData, 'refl'> {
  const c = triangleGroupMirrors(orders, Math.PI).map((v) => {
    const r = Float64Array.from(v);
    for (let i = 1; i < 6; i += 2) r[i] = 0;          // exactly real at φ = π
    return r;
  });
  // signs so every off-diagonal Gram entry is −cos(π/n) (outward normals)
  if (realDot(c[0], c[1]) > 0) for (let i = 0; i < 6; i++) c[1][i] *= -1;
  if (realDot(c[1], c[2]) > 0) for (let i = 0; i < 6; i++) c[2][i] *= -1;
  if (realDot(c[0], c[2]) > 0) throw new Error('triangle normals: inconsistent signs');
  // incentre x₀ = Σ aⱼ cⱼ with ⟨x₀, cₖ⟩ = −1: solve G a = −1 (Cramer)
  const G = [0, 1, 2].map((i) => [0, 1, 2].map((j) => realDot(c[i], c[j])));
  const det3 = (m: number[][]): number =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const dG = det3(G);
  const a = [0, 1, 2].map((k) => det3(G.map((row) => row.map((x, j) => (j === k ? -1 : x)))) / dG);
  const x0 = new Float64Array(6);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) x0[i] += a[j] * c[j][i];
  if (!(realDot(x0, x0) < 0)) throw new Error('triangle incentre is not timelike');
  const refl0 = triangleGroupReflections(orders, Math.PI).map((M) => {
    const r = Float64Array.from(M);
    for (let i = 1; i < 18; i += 2) r[i] = 0;
    return r as CMat;
  });
  return { refl0, normals0: c, x0 };
}

export function triangleData(orders: TriangleOrders, phase: number, fuchsian = fuchsianTriangle(orders)): TriangleData {
  return { ...fuchsian, refl: triangleGroupReflections(orders, phase) };
}
