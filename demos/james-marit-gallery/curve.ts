/**
 * The limit curve of the James–Marit groups, sampled once per twist and then
 * deformed linearly by the cocycle.
 *
 * Generators are 4×4 matrices M(g) = [B_g 0; v_g 1] (B_g = χ(g)ρ(g) ∈ GL(3,ℝ),
 * v_g a row vector), acting on columns (y, t). A word acts by
 *   M(g)·(y, t) = (B_g y, v_g·y + t),
 * and v_g is linear in the generator cocycle. So every limit point is
 * (y, Σᵢ αᵢ tᵢ) with y and tᵢ independent of α: the curve lies on the cone
 * from e₄ over the conic, and its "height" over the conic is a linear function
 * of the three cocycle coordinates α. We sample y and the three basis heights
 * once and recombine them live.
 *
 * Sampling: reduced words in F₂ = ⟨a, b⟩, walked depth-first. For a
 * once-punctured torus group the limit points with prefix w form an arc
 * bounded by w-images of the four ideal vertices of a fundamental
 * quadrilateral — the fixed points p, a⁻¹p, b⁻¹a⁻¹p, ab⁻¹a⁻¹p of the cyclic
 * rotations of [a,b] = aba⁻¹b⁻¹. A word is refined until the image of those
 * four points is smaller than ε, measured on the circle and in all three
 * height channels.
 */

/** One generator: 3×3 block (row-major), three bottom rows (one per basis cocycle). */
export interface Gen { B: Float64Array; r: Float64Array /* 3 × 3: r[3i + j] */ }

export interface Sample {
  count: number;
  /** conic point, normalised to the unit circle in the chart: (x, z) */
  xz: Float32Array;
  /** three basis heights per point */
  h: Float32Array;
}

/** Chart on the conic: Q(α,β,γ) = β² − 4αγ = β² + (α−γ)² − (α+γ)². */
export const conicChart = (y0: number, y1: number, y2: number): [number, number, number] => {
  const u = y0 + y2;
  return [(y0 - y2) / u, -y1 / u, u];
};

function mul3(P: Float64Array, po: number, Q: Float64Array, dst: Float64Array, d: number): void {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let k = 0; k < 3; k++) s += P[po + 3 * r + k] * Q[3 * k + c];
    dst[d + 3 * r + c] = s;
  }
}

/** The fixed point p of the unipotent commutator block: (C − I)² v. */
function cusp(gens: readonly Gen[]): Float64Array {
  const [a, A, b, B] = gens;
  let M = Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  for (const g of [a, b, A, B]) { const N = new Float64Array(9); mul3(M, 0, g.B, N, 0); M = N; }
  for (let i = 0; i < 3; i++) M[4 * i] -= 1;
  let v = [0.3, -0.2, 0.5];
  for (let it = 0; it < 2; it++) v = [0, 1, 2].map((r) => M[3 * r] * v[0] + M[3 * r + 1] * v[1] + M[3 * r + 2] * v[2]);
  const n = Math.hypot(...v);
  return Float64Array.from(v.map((x) => x / n));
}

/**
 * Sample the curve. `gens` = [a, a⁻¹, b, b⁻¹]; `w` weights the height channels
 * in the refinement test (use the largest |α| the sliders allow).
 */
export function sampleCurve(gens: readonly Gen[], eps: number, w: number, maxDepth = 64, maxPoints = 1_500_000): Sample {
  const xz = new Float32Array(maxPoints * 2), h = new Float32Array(maxPoints * 3);
  let count = 0;

  // ideal vertices as words applied to (p, 0); words in apply order (rightmost first)
  const p = cusp(gens);
  const vy = new Float64Array(12), vt = new Float64Array(12);  // 4 vertices × (y | three t's)
  const words = [[], [1], [3, 1], [0, 3, 1]];                   // p, a⁻¹p, b⁻¹a⁻¹p, ab⁻¹a⁻¹p
  words.forEach((word, q) => {
    let y = Array.from(p), t = [0, 0, 0];
    for (let i = word.length - 1; i >= 0; i--) {
      const g = gens[word[i]];
      const ny = [0, 1, 2].map((r) => g.B[3 * r] * y[0] + g.B[3 * r + 1] * y[1] + g.B[3 * r + 2] * y[2]);
      t = [0, 1, 2].map((k) => g.r[3 * k] * y[0] + g.r[3 * k + 1] * y[1] + g.r[3 * k + 2] * y[2] + t[k]);
      y = ny;
    }
    vy.set(y, 3 * q); vt.set(t, 3 * q);
  });

  const D = maxDepth + 1;
  const GB = new Float64Array(D * 9), GR = new Float64Array(D * 9), GK = new Float64Array(D);
  const P5 = new Float64Array(D * 20);      // 4 points × (x, z, h1, h2, h3)
  const last = new Int8Array(D), next = new Int8Array(D);
  GB[0] = GB[4] = GB[8] = 1; GK[0] = 1;

  const place = (c: number): void => {
    const b = 9 * c;
    for (let q = 0; q < 4; q++) {
      const y0 = vy[3 * q], y1 = vy[3 * q + 1], y2 = vy[3 * q + 2];
      const Y0 = GB[b] * y0 + GB[b + 1] * y1 + GB[b + 2] * y2;
      const Y1 = GB[b + 3] * y0 + GB[b + 4] * y1 + GB[b + 5] * y2;
      const Y2 = GB[b + 6] * y0 + GB[b + 7] * y1 + GB[b + 8] * y2;
      const [x, z, u] = conicChart(Y0, Y1, Y2);
      const o = 20 * c + 5 * q;
      P5[o] = x; P5[o + 1] = z;
      for (let k = 0; k < 3; k++) {
        const t = GR[b + 3 * k] * y0 + GR[b + 3 * k + 1] * y1 + GR[b + 3 * k + 2] * y2 + GK[c] * vt[3 * q + k];
        P5[o + 2 + k] = t / u;
      }
    }
  };
  const diam = (c: number): number => {
    let m = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const a = 20 * c + 5 * i, bb = 20 * c + 5 * j;
      const dx = P5[a] - P5[bb], dz = P5[a + 1] - P5[bb + 1];
      const d1 = P5[a + 2] - P5[bb + 2], d2 = P5[a + 3] - P5[bb + 3], d3 = P5[a + 4] - P5[bb + 4];
      m = Math.max(m, dx * dx + dz * dz + w * w * (d1 * d1 + d2 * d2 + d3 * d3));
    }
    return Math.sqrt(m);
  };
  const emit = (c: number): void => {
    for (let q = 0; q < 4 && count < maxPoints; q++) {
      const o = 20 * c + 5 * q;
      xz[2 * count] = P5[o]; xz[2 * count + 1] = P5[o + 1];
      h[3 * count] = P5[o + 2]; h[3 * count + 1] = P5[o + 3]; h[3 * count + 2] = P5[o + 4];
      count++;
    }
  };

  place(0);
  last[0] = -1; next[0] = 0;
  let d = 0;
  while (d >= 0 && count < maxPoints) {
    const k = next[d];
    if (k > 3) { d--; continue; }
    next[d] = k + 1;
    if (last[d] >= 0 && (last[d] ^ 1) === k) continue;      // no x x⁻¹
    const c = d + 1, g = gens[k];
    // M_c = M_d · M_k = [B_d B_k, 0; r_d B_k + κ_d r_k, κ_d]   (κ_k = 1)
    mul3(GB, 9 * d, g.B, GB, 9 * c);
    mul3(GR, 9 * d, g.B, GR, 9 * c);
    for (let i = 0; i < 9; i++) GR[9 * c + i] += GK[d] * g.r[i];
    GK[c] = GK[d];
    let mx = 0;
    for (let i = 0; i < 9; i++) mx = Math.max(mx, Math.abs(GB[9 * c + i]));
    if (mx > 1e6) {
      for (let i = 0; i < 9; i++) { GB[9 * c + i] /= mx; GR[9 * c + i] /= mx; }
      GK[c] /= mx;
    }
    place(c);
    if (diam(c) < eps || c >= maxDepth) { emit(c); continue; }
    last[c] = k; next[c] = 0; d = c;
  }
  return { count, xz: xz.slice(0, 2 * count), h: h.slice(0, 3 * count) };
}
