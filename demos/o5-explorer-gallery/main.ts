/**
 * o5-explorer-gallery — gallery build of the O(5) explorer: the 77 degree-5
 * orthogonal hypergeometric groups of Bajpai–Singh (arXiv:1706.08791), filtered
 * by what is known about them — thin (Fuchs–Meiri–Sarnak; Bajpai–Nitsche),
 * arithmetic (Venkataramana; Singh; Bajpai–Singh; Bajpai–Singh–Singh), or open.
 * The four definite O(5) groups are finite and have no limit set.
 *
 * Same data and recipe as demos/o5-explorer: ⟨A, B⟩ the companion pair of
 * (α, β), walked as the free product {T, B} with T = B·A⁻¹ an involution;
 * seed = attracting fixed point of an auto-found loxodromic word. Sampling and
 * picture: ../_limitcloud/cloud.ts.
 */
import { CATALOG_EXAMPLES, ORTHOGONAL_DEGREE5_WALK, type OrthogonalExample, type O5Status } from '@/examples/hypergeometric/degree5-orthogonal';
import { hypergeometricAction, WALK_LABELS, WALK_FALLBACK } from '@/examples/hypergeometric/recipe';
import { seedFromLoxodromic } from '@/core/seed';

import { addBar, el, installHouseStyle, lookFromUrl, palette } from '../_gallery/house';
import { generatorMatrices } from '../_limitcloud/cloud';
import { mountCloudViewer, pictureNote } from '../_limitcloud/viewer';
import { installCloudStyle } from '../_limitcloud/ui';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const WALK = ORTHOGONAL_DEGREE5_WALK;

const STATUSES: { key: O5Status; label: string }[] = [
  { key: 'thin', label: 'thin' },
  { key: 'open', label: 'open' },
  { key: 'arithmetic', label: 'arithmetic' },
];
const START_ID = params.get('id') ?? 'g5';

installHouseStyle(LOOK);
installCloudStyle(P);
const infoBlock = el('div', 'g-title');
const meta = el('p', 'lc-meta');
infoBlock.appendChild(meta);
document.body.appendChild(infoBlock);
const note = el('div', 'lc-note');
document.body.appendChild(note);

const viewer = mountCloudViewer(LOOK);

let status: O5Status = 'thin';
let list: OrthogonalExample[] = [];
let index = 0;

const tuple = (t: readonly string[]): string => `(${t.join(', ')})`;
const STATUS_TEXT: Record<O5Status, string> = {
  thin: 'thin: infinite index in its arithmetic group',
  arithmetic: 'arithmetic: finite index, so its limit set is the whole quadric',
  open: 'open: whether it is thin or arithmetic is not known',
  finite: 'finite',
};

function sourceOf(e: OrthogonalExample): string {
  if (e.source === '—') return '';
  return e.source.replace(' (this O(5) paper)', '');
}

function draw(ex: OrthogonalExample): string {
  const action = hypergeometricAction(ex.alpha, ex.beta, WALK);
  try {
    const seed = seedFromLoxodromic(action, { labels: WALK_LABELS[WALK], fallbackWord: WALK_FALLBACK[WALK] });
    note.textContent = '';
    return pictureNote(viewer.show(generatorMatrices(action), action.inverse, seed.basepoint, 5, 1));
  } catch {
    viewer.clear();
    note.textContent = 'No loxodromic element found to seed this one.';
    return '';
  }
}

function select(i: number): void {
  index = i;
  const e = list[i];
  pos.textContent = `${i + 1} / ${list.length}`;
  const how = draw(e);
  const src = sourceOf(e);
  meta.innerHTML =
    `<b>${e.type}</b> · Bajpai–Singh ${e.label}${e.bdnLabel ? ` · ${e.bdnLabel}` : ''}<br>` +
    `α = ${tuple(e.alpha)}<br>β = ${tuple(e.beta)}<br>` +
    `${STATUS_TEXT[e.status]}${src ? ` (${src})` : ''}` +
    `<span class="lc-how">${how}</span>`;
}

function setStatus(s: O5Status, id?: string): void {
  status = s;
  list = CATALOG_EXAMPLES.filter((e) => e.status === s).sort((a, b) => a.bsNo - b.bsNo);
  chips.forEach((c, k) => c.classList.toggle('on', STATUSES[k].key === s));
  const j = id ? list.findIndex((e) => e.id === id) : 0;
  select(Math.max(0, j));
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
const chips = STATUSES.map(({ key, label }) => {
  const n = CATALOG_EXAMPLES.filter((e) => e.status === key).length;
  const c = el('button', 'g-chip', `${label} ${n}`);
  c.addEventListener('click', () => setStatus(key));
  bar.appendChild(c);
  return c;
});
bar.appendChild(el('span', 'g-sep'));
const prev = el('button', 'g-chip lc-arrow', '‹');
const pos = el('span', 'lc-nav');
const next = el('button', 'g-chip lc-arrow', '›');
prev.title = 'previous group'; next.title = 'next group';
bar.append(prev, pos, next);
prev.addEventListener('click', () => select((index - 1 + list.length) % list.length));
next.addEventListener('click', () => select((index + 1) % list.length));

const start = CATALOG_EXAMPLES.find((e) => e.id === START_ID && e.status !== 'finite');
setStatus(start?.status ?? status, start?.id);
viewer.stage.start();
