/**
 * Grandma's recipe (Mumford–Series–Wright, Indra's Pearls ch. 6) in TS — the
 * same construction, the same root choice and the same tiny perturbations as
 * Group2_fromGrandmaRecipe in kleinian.glsl, so the orbit drawn from it is an
 * independent check on what the shader's reducer draws (?check=1).
 */
type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const sqrt = (z: C): C => { const r = Math.hypot(z[0], z[1]), t = Math.atan2(z[1], z[0]); return [Math.sqrt(r) * Math.cos(t / 2), Math.sqrt(r) * Math.sin(t / 2)]; };
const sc = (a: C, s: number): C => [a[0] * s, a[1] * s];
const I: C = [0, 1];

export interface Mob { a: C; b: C; c: C; d: C }

export function grandma(ta0: C, tb0: C): { A: Mob; B: Mob } {
  const ta: C = [...ta0], tb: C = [...tb0];
  if (Math.abs(ta[1]) < 0.001 && Math.abs(Math.abs(ta[0]) - 2) < 0.001) ta[1] += 0.0005;
  if (Math.abs(tb[1]) < 0.001) tb[1] += 0.0001;
  const tmp = sc(mul(tb, ta), 0.5);
  const inner = sc(sub(sub(mul(tmp, tmp), mul(ta, ta)), mul(tb, tb)), -1);
  const tab = sub(tmp, mul(I, sqrt(inner)));
  const z0 = div(mul(sub(tab, [2, 0]), tb), add(sub(mul(tb, tab), sc(ta, 2)), mul([0, 2], tab)));
  const A: Mob = {
    a: sc(ta, 0.5),
    b: div(add(sub(mul(ta, tab), sc(tb, 2)), [0, 4]), mul(add(sc(tab, 2), [4, 0]), z0)),
    c: div(mul(sub(sub(mul(ta, tab), sc(tb, 2)), [0, 4]), z0), sub(sc(tab, 2), [4, 0])),
    d: sc(ta, 0.5),
  };
  const B: Mob = { a: sc(sub(tb, [0, 2]), 0.5), b: sc(tb, 0.5), c: sc(tb, 0.5), d: sc(add(tb, [0, 2]), 0.5) };
  return { A, B };
}

const inv = (M: Mob): Mob => ({ a: M.d, b: sc(M.b, -1), c: sc(M.c, -1), d: M.a });
const compose = (M: Mob, N: Mob): Mob => ({
  a: add(mul(M.a, N.a), mul(M.b, N.c)), b: add(mul(M.a, N.b), mul(M.b, N.d)),
  c: add(mul(M.c, N.a), mul(M.d, N.c)), d: add(mul(M.c, N.b), mul(M.d, N.d)),
});
const apply = (M: Mob, z: C): C => div(add(mul(M.a, z), M.b), add(mul(M.c, z), M.d));

/** Attracting fixed point of M (power iteration on the sphere is overkill: just iterate). */
function attractor(M: Mob): C {
  let z: C = [0.123, 0.456];
  for (let i = 0; i < 400; i++) z = apply(M, z);
  return z;
}

/**
 * Orbit of the attracting fixed points of the commutator-ish words A, B, AB…
 * under all reduced words of length ≤ depth (DFS) — a plain, unoptimised
 * limit-set sample. Returns flat xy.
 */
export function orbitSample(ta: C, tb: C, depth: number): Float32Array {
  const { A, B } = grandma(ta, tb);
  const gens = [A, B, inv(A), inv(B)];
  const seeds = [attractor(compose(A, B)), attractor(compose(inv(A), inv(B))), attractor(A), attractor(B)];
  const out: number[] = [];
  const walk = (M: Mob, last: number, d: number): void => {
    for (const s of seeds) { const p = apply(M, s); if (Number.isFinite(p[0]) && Math.abs(p[0]) < 50 && Math.abs(p[1]) < 50) out.push(p[0], p[1]); }
    if (d === depth) return;
    for (let k = 0; k < 4; k++) { if (last >= 0 && k === (last + 2) % 4) continue; walk(compose(M, gens[k]), k, d + 1); }
  };
  walk({ a: [1, 0], b: [0, 0], c: [0, 0], d: [1, 0] }, -1, 0);
  return Float32Array.from(out);
}
