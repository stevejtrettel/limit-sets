/**
 * o42-flag-manifold-gallery — gallery build of the O(4,2) flag-manifold demo:
 * limit sets in the isotropic Grassmannian Iso₂(R^{4,2}) of the 154 degree-6
 * hypergeometric groups with O(4,2) monodromy (atlas table d6-o42).
 *
 * Same data and recipe as demos/o42-flag-manifold: the companion pair
 * conjugated into O(Q) from its exact invariant form
 * (examples/o42/fromHypergeometric), walked as the free product {T, B},
 * T = B·A⁻¹; seed = the attracting isotropic 2-plane of the shortest
 * certified P₂-proximal word (seedO42). The orbit is of 2-planes, not lines.
 *
 * Picture: each plane W goes to its orthogonal projector (or, when the set
 * misses a hyperplane of ∧²R⁶, its Plücker vector on the sphere) and then
 * to the cloud's three principal axes; colour is a fourth. ../_limitcloud.
 */
import { hypergeometricO42Examples, buildHypergeometricO42 } from '@/examples/o42/fromHypergeometric';
import { o42ActionsFromAlphabet, seedO42 } from '@/examples/o42/recipe';
import { companionPairAlphabet, WALK_LABELS, WALK_FALLBACK } from '@/examples/hypergeometric/recipe';

import { addBar, el, installHouseStyle, lookFromUrl, palette } from '../_gallery/house';
import { generatorMatrices, setFrameCheck } from '../_limitcloud/cloud';
import { Q_O42 } from '@/examples/o42/handwritten';
import { mountCloudViewer, pictureNote } from '../_limitcloud/viewer';
import { installCloudStyle } from '../_limitcloud/ui';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const LIST = hypergeometricO42Examples();
const START_ID = params.get('id') ?? 'd6-o42-76';

installHouseStyle(LOOK);
installCloudStyle(P);
const infoBlock = el('div', 'g-title');
const meta = el('p', 'lc-meta');
infoBlock.appendChild(meta);
document.body.appendChild(infoBlock);
const note = el('div', 'lc-note');
document.body.appendChild(note);

const viewer = mountCloudViewer(LOOK, { budget: 160000 });
const tuple = (t: readonly string[]): string => `(${t.join(', ')})`;
let index = 0;

function select(i: number): void {
  index = i;
  const e = LIST[i];
  pos.textContent = `${i + 1} / ${LIST.length}`;
  let how = '';
  const t0 = performance.now();
  try {
    const g = buildHypergeometricO42(e.id);
    const actions = o42ActionsFromAlphabet(companionPairAlphabet(g.A, g.B, 'free-product'));
    const seed = seedO42(actions, { labels: WALK_LABELS['free-product'], fallbackWord: WALK_FALLBACK['free-product'] });
    note.textContent = '';
    let worst = 0, nChk = 0;
    if (params.has('check')) setFrameCheck((f) => {
      // |Q(x,x)|, |Q(x,y)|, |Q(y,y)| for the orthonormalized frame
      const n = 6, x = f.slice(0, 6), y = f.slice(6, 12);
      const nx = Math.hypot(...x); for (let i = 0; i < n; i++) x[i] /= nx;
      let d = 0; for (let i = 0; i < n; i++) d += x[i] * y[i];
      for (let i = 0; i < n; i++) y[i] -= d * x[i];
      const ny = Math.hypot(...y); for (let i = 0; i < n; i++) y[i] /= ny;
      const q = (u: Float64Array, v: Float64Array): number => { let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += u[i] * Q_O42[i * n + j] * v[j]; return s; };
      const r = Math.max(Math.abs(q(x, x)), Math.abs(q(x, y)), Math.abs(q(y, y))); worst = Math.max(worst, r); if (r > 1e-6) nChk++;
    });
    how = pictureNote(viewer.show(generatorMatrices(actions.vecAction), actions.vecAction.inverse, seed.basepoint, 6, 2), 2);
    if (params.has('check')) { console.warn('ms', (performance.now() - t0).toFixed(0), 'isotropy residual max', worst.toExponential(2), 'bad', nChk); setFrameCheck(null); }
  } catch {
    viewer.clear();
    note.textContent = 'No proximal element found to seed this one.';
  }
  meta.innerHTML =
    `<b>O(4,2)</b> · degree 6 · ${e.label} of ${LIST.length}<br>` +
    `α = ${tuple(e.alpha)}<br>β = ${tuple(e.beta)}` +
    `<span class="lc-how">Each point is an isotropic plane. ${how}</span>`;
}

const bar = addBar();
const prev = el('button', 'g-chip lc-arrow', '‹');
const pos = el('span', 'lc-nav');
const next = el('button', 'g-chip lc-arrow', '›');
const rand = el('button', 'g-chip', 'random');
prev.title = 'previous group'; next.title = 'next group'; rand.title = 'a random group';
bar.append(prev, pos, next, rand);
prev.addEventListener('click', () => select((index - 1 + LIST.length) % LIST.length));
next.addEventListener('click', () => select((index + 1) % LIST.length));
rand.addEventListener('click', () => select(Math.floor(Math.random() * LIST.length)));

select(Math.max(0, LIST.findIndex((e) => e.id === START_ID)));
viewer.stage.start();
