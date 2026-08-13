/**
 * Offline density render of an Sp(6) paper figure — a thin plugin over
 * scripts/render/renderDriver.ts. See that file for the shared flags and the two
 * render modes (view-preset vs auto).
 *
 *   node scripts/render/sp6-paper.ts c32 15
 *   node scripts/render/sp6-paper.ts thin-1 15 --tone 0.5 --gamma 0.8
 *
 * ids are the FIGURE ids from `@/examples/hypergeometric/paperFigures`, not
 * catalog labels: arith-1…arith-3, thin-1…thin-3, c47, c55, c32.
 *
 * FRAMING. Frame the figure in the `sp6-paper` demo and hit "save framing for
 * render"; that writes outputs/presets/sp6-paper-view-preset.json, which this
 * script reads by default and which pins the camera, the chart and the figure.
 * `--no-preset` forces the PCA autofit instead.
 *
 * That file holds ONE FRAMING PER PANEL, because the demo remembers a camera per
 * figure — the top level is the figure you framed last (so a bare
 * `node scripts/render/sp6-paper.ts` reproduces exactly what was on screen), and
 * `figures.<id>` holds every framing saved so far. Naming an id renders that
 * panel's framing, so the whole set goes out without re-framing between runs:
 *
 *   for f in arith-1 thin-1 c32 dom-nested; do node scripts/render/sp6-paper.ts $f 15; done
 *
 * A figure with no saved framing falls back to the autofit rather than borrowing
 * someone else's camera.
 *
 * DEPTH COSTS MORE THAN THE APPENDIX SET. These are degree-6 symplectic groups
 * on the 4-letter free alphabet {A, A⁻¹, B, B⁻¹}, so the word tree is 3^N,
 * against 2^N for the appendix's 3-letter free-product alphabet. Depth 15 here
 * is ≈28.7M words; the same depth in the appendix demo is ≈98k. The driver
 * streams the orbit (O(depth) memory), so this costs time rather than RAM.
 *
 * SEEDING is the pinned γ = TBT (T = A⁻¹B), the word the paper's §5 names, for
 * every figure — so a rendered figure is reproducible from the text alone rather
 * than from whatever the auto-search happened to find. The banner reports that
 * figure's spectral gap |λ₁/λ₂| and flags it when it falls under PAPER_MIN_GAP,
 * which is the point at which the basepoint stops being trustworthy.
 *
 * TONE. Figures render on white, per the house rule. A dim limit set gets fixed
 * with `--tone` (try 0.4–0.6) and `--gamma`, never with `--bg black`.
 *
 * LINEWORK. `--back-edges S` sets how much lighter linework gets for being behind
 * the body: the default 0.5 is the hidden-line cue, 1 the live viewer's uniform
 * weight (see BACK_EDGES below).
 */
import { runRender, type OverlayContext } from './renderDriver.ts';
import {
  FIGURES, ROW_TITLES, figureExample, figureAction, seedPaperFigure,
  PAPER_MIN_GAP, type PaperFigure,
} from '../../src/examples/hypergeometric/paperFigures.ts';
import { paletteForSymplectic } from '../../src/examples/hypergeometric/palette.ts';
import type { ViewPreset } from '../../src/examples/hypergeometric/viewPreset.ts';
import { framingFor } from '../../src/examples/hypergeometric/paperPreset.ts';
import { embeddingFromPreset } from '../../src/core/viewPreset.ts';
import { fitAutoChartEmbedding, type ChartEmbedding } from '../../src/core/chart.ts';
import {
  c32Chart, copiesFor, baseCopies, copyCone, copyChartPieces, copyClipExtent, coneBoundedInChart,
  DEFAULT_COORD, DEFAULT_DENOM, DEFAULT_AXES, type Copy,
} from '../../src/examples/hypergeometric/c32-domain.ts';
import { convexHull3Sparse, hullViolation, type Vec3 } from '../../src/core/hull3.ts';
import { drawConvexBody, DEFAULT_BODY_STYLE, type ConvexBodyStyle } from '../../src/render/convexBody.ts';
import type { RGB } from '../../src/render/lineRaster.ts';
import type { SceneEmbedding } from '../../src/core/scene.ts';

// ─── Domain overlay ℙ(K) — the Fig 4 figures ────────────────────────────────
//
// A FIXED-CONFIGURATION painter: the figure record says which family of copies
// to draw, and they are always wireframe + body with no container. That is why
// this does not share code with `c32.ts`, whose equivalent is
// driven by a dozen CLI flags (--domain/--copies/--container/--wire/…) and needs
// the plumbing to resolve them. Both go through the same exported primitives in
// `c32-domain` and `render/convexBody`; only the configuration differs.

const DOMAIN_OPACITY = 0.85;
/** 0xRRGGBB → an 0..255 triple — the rasterizers' color convention, NOT the
 *  0..1 floats three.js takes. Scaling these down turns every copy near-black. */
const hex = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

/**
 * FRONT VS BACK LINEWORK — how much lighter an edge gets for being round the
 * back, as one fraction applied to both its width and its opacity.
 *
 * The figure wants the hidden-line cue, so 0.5 is the default: buried linework is
 * thinned and lightened AND laid under the glass, which is what makes a wireframe
 * read as a solid on the page. This is the one place the offline figure knowingly
 * departs from the screen — the live viewer has no such cue, drawing every edge
 * as one tube of one weight and letting the translucent body (which writes no
 * depth) dim whatever falls behind it. `--back-edges 1` reproduces that.
 *
 *   --back-edges 0.5     the hidden-line cue (default, as scripts/render/c32.ts)
 *   --back-edges 1       screen parity — one weight, dimmed only by the glass
 */
const BACK_EDGES = (() => {
  const i = process.argv.indexOf('--back-edges');
  const v = i >= 0 && i + 1 < process.argv.length ? parseFloat(process.argv[i + 1]) : NaN;
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
})();

/** The chart the render is going through: the preset's, or ℙ(K)-adapted. */
const domainChart = (preset: ViewPreset | null, fig: PaperFigure): ChartEmbedding =>
  preset ? embeddingFromPreset(preset.projection)
         : c32Chart(fig.domain?.coord ?? DEFAULT_COORD, DEFAULT_DENOM, DEFAULT_AXES);

function projectRays(rays: readonly (readonly number[])[], embedding: SceneEmbedding): (Vec3 | null)[] {
  const out = new Float64Array(3);
  return rays.map((r) => {
    const buf = new Float64Array(r);
    return embedding.embed(buf, 0, out, 0) ? [out[0], out[1], out[2]] as Vec3 : null;
  });
}

/** A copy in its own hue — the normal weight for the bodies the figure is about. */
function copyStyle(copy: Copy, scale: number): ConvexBodyStyle {
  return {
    ...DEFAULT_BODY_STYLE,
    faceColor: hex(copy.body), edgeColor: hex(copy.edge), vertexColor: hex(copy.vertex),
    frontOpacity: DEFAULT_BODY_STYLE.frontOpacity * DOMAIN_OPACITY,
    backOpacity: DEFAULT_BODY_STYLE.backOpacity * DOMAIN_OPACITY,
    edgeWidth: DEFAULT_BODY_STYLE.edgeWidth * scale,
    vertexRadius: 0,
    backWidthScale: BACK_EDGES, backOpacityScale: BACK_EDGES,
  };
}

/**
 * The containing K: light gray, half the body opacity, a thinner wire. It has to
 * read as the room the copies sit in rather than as a seventh copy — it is the
 * only body in the picture that is not one of the images being shown.
 */
const FAINT: RGB = [154, 164, 174];
function containerStyle(scale: number): ConvexBodyStyle {
  return {
    ...DEFAULT_BODY_STYLE,
    faceColor: FAINT, edgeColor: FAINT, vertexColor: FAINT,
    frontOpacity: DEFAULT_BODY_STYLE.frontOpacity * DOMAIN_OPACITY * 0.5,
    backOpacity: DEFAULT_BODY_STYLE.backOpacity * DOMAIN_OPACITY * 0.5,
    edgeWidth: DEFAULT_BODY_STYLE.edgeWidth * scale * 0.7,
    vertexRadius: 0,
    backWidthScale: BACK_EDGES, backOpacityScale: BACK_EDGES,
  };
}

function drawCopy(
  ctx: OverlayContext, copy: Copy, chart: ChartEmbedding, extent: number, style: ConvexBodyStyle,
  parts: { faces: boolean; edges: boolean } = { faces: true, edges: true },
): void {
  const pieces = copyChartPieces(copy.g, chart, extent);
  if (pieces.length === 0) { ctx.log(`  ${copy.label}: degenerate in this chart, skipped`); return; }
  for (const piece of pieces) {
    const pts = projectRays(piece.rays, ctx.embedding);
    const hull = convexHull3Sparse(pts);
    if (hull.degenerate) continue;
    const live = pts.filter((p): p is Vec3 => p !== null);
    const r = drawConvexBody(ctx.rgba, ctx.imgW, ctx.imgH, {
      points: pts, hull, camera: ctx.camera,
      style,
      // The hull's OWN edges — the boundary structure of the projected shadow,
      // which is what the demo draws (`hullEdges: true` in coneDomainMesh) and so
      // what "render what I see" has to mean here. The cone's true 1-skeleton in
      // ℝ⁶ is the other option and it is not this picture: its chords cut through
      // the interior of the shadow, so every edge of the polytope lands on the
      // figure whether or not it is on the boundary in ℝ³.
      edges: undefined,
      drawFaces: parts.faces, drawEdges: parts.edges, drawVertices: false,
      clipExtent: piece.clipped ? extent : undefined,
    });
    if (!parts.faces) continue;                 // the linework-only pass reports nothing new
    const residual = hullViolation(live, hull);
    const tag = piece.clipped ? `${copy.label} (half ${piece.sign > 0 ? '+' : '−'})` : copy.label;
    ctx.log(`  ${tag}: ${hull.faces.length} faces, ${live.length} corners, ` +
      `${r.pixelsCovered.toLocaleString()} px` +
      (residual > 1e-9 ? `  ⚠ hull residual ${residual.toExponential(1)}` : ''));
  }
}

function drawDomain(ctx: OverlayContext, fig: PaperFigure): void {
  if (!fig.domain) return;
  const preset = ctx.preset as ViewPreset | null;
  const chart = domainChart(preset, fig);
  const copies = copiesFor(fig.domain.copies);
  // Stroke weights are quoted for a ~2000px figure and scale up from there.
  const scale = Math.max(1, Math.max(ctx.imgW, ctx.imgH) / 2000);
  const extent = copyClipExtent(fig.domain.copies, ctx.embedding);
  const unbounded = copies.filter((c) => !coneBoundedInChart(copyCone(c.g), chart)).length;
  const container = fig.domain.container ? baseCopies()[0] : null;
  ctx.log(`[sp6-paper-render] domain: ${copies.length} copies (${fig.domain.copies}), wireframe + body`
    + (container ? ', inside a faint K' : '')
    + (unbounded ? `, ${unbounded} unbounded in this chart → drawn as truncated halves` : ''));
  // K is drawn in two passes around the copies: its GLASS goes down first, so the
  // copies composite over it and read as being inside; its LINEWORK goes on last,
  // because six bodies painted over a gray outline bury it completely and the
  // containment T⁻¹Sᵏ·K ⊆ K stops being visible — which is the whole figure. On
  // screen this needs no special handling: the bodies write no depth there, so
  // K's wire shows through them by itself.
  const kExtent = container ? copyClipExtent('base', ctx.embedding) : 0;
  const kStyle = containerStyle(scale);
  if (container) drawCopy(ctx, container, chart, kExtent, kStyle, { faces: true, edges: false });
  for (const copy of copies) drawCopy(ctx, copy, chart, extent, copyStyle(copy, scale));
  if (container) drawCopy(ctx, container, chart, kExtent, kStyle, { faces: false, edges: true });
}

await runRender<PaperFigure>({
  family: 'sp6-paper', defaultExampleId: FIGURES[0].id, defaultDepth: 15,
  resolveExample: (id) => FIGURES.find((f) => f.id === id),
  exampleId: (f) => f.id,
  banner: (f) => `${f.label} — ${ROW_TITLES[f.row]} · ${figureExample(f).label} · ${f.caption}`,
  makeAction: (f) => figureAction(f),
  findSeed: (action) => {
    const s = seedPaperFigure(action);
    const warn = s.meetsGap ? '' : `  ⚠ gap below ${PAPER_MIN_GAP}`;
    return {
      basepoint: s.basepoint,
      note: `γ = ${s.name} (pinned), |λ₁| ≈ ${s.lambdaMax.toFixed(4)}, `
        + `gap |λ₁/λ₂| = ${s.gap.toFixed(2)}, drift = ${s.drift.toExponential(2)}${warn}`,
    };
  },
  paletteForScheme: paletteForSymplectic,

  // A domain figure defaults to the ℙ(K)-adapted chart, where the copies are
  // bounded convex bodies; in a PCA chart they cross the hyperplane at infinity
  // and come out as truncated halves. Other figures keep the PCA autofit.
  fitEmbedding: (pilot, f) =>
    (f.domain ? c32Chart(f.domain.coord, DEFAULT_DENOM, DEFAULT_AXES) : fitAutoChartEmbedding(pilot)),
  // Nine panels, nine cameras, one file — `paperPreset` owns that shape for both
  // the demo that writes it and this script.
  selectPreset: (raw, requestedId) => framingFor(raw, requestedId),
  // So the driver does not read `--back-edges`' value as the positional figure id.
  extraValueFlags: ['--back-edges'],
  presetEmbedding: (preset) => embeddingFromPreset((preset as unknown as ViewPreset).projection),

  // Λ alone would set the frame and crop the domain, so hand the autofit every
  // copy's projected corners too.
  autofitExtras: (embedding, f) => {
    if (!f.domain) return new Float64Array(0);
    const bodies = f.domain.container
      ? [...copiesFor(f.domain.copies), ...baseCopies()]   // K frames the picture too
      : copiesFor(f.domain.copies);
    const pts: number[] = [];
    for (const copy of bodies) {
      for (const p of projectRays(copyCone(copy.g).rays, embedding)) {
        if (p) pts.push(p[0], p[1], p[2]);
      }
    }
    return new Float64Array(pts);
  },

  overlay: (ctx, f) => drawDomain(ctx, f),
});
