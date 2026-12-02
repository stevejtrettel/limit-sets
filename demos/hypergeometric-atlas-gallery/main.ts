/**
 * hypergeometric-atlas-gallery — gallery build of the hypergeometric atlas,
 * degrees 2–7 in one viewer (replaces both hypergeometric-atlas and
 * hypergeometric-deg7).
 *
 * Every group ⟨A, B⟩ of the classification lists: A, B the companion matrices
 * of ∏(x − e^{2πiαⱼ}) and ∏(x − e^{2πiβⱼ}). Same data and recipe as the
 * research viewer (src/app/hypergeometricAtlas.ts): the orthogonal tables walk
 * the free product {T, B} with T = B·A⁻¹ an involution, the symplectic tables
 * the free group on {A, B}; seed = attracting fixed point of an auto-found
 * loxodromic word. Definite tables (O(n)) are finite groups with no limit set
 * and are left out of the picker.
 *
 * Sampling and picture: ../_limitcloud/cloud.ts.
 */
import { makeCatalog, type AtlasExample, type AtlasTable } from '@/examples/hypergeometric/atlasCatalog';
import { TABLES as T6, ROWS as R6 } from '@/examples/hypergeometric/degree-le6';
import { TABLES as T7, ROWS as R7 } from '@/examples/hypergeometric/degree7';
import { hypergeometricAction, WALK_LABELS, WALK_FALLBACK } from '@/examples/hypergeometric/recipe';
import { seedFromLoxodromic } from '@/core/seed';

import { addBar, el, installHouseStyle, lookFromUrl, palette } from '../_gallery/house';
import { generatorMatrices } from '../_limitcloud/cloud';
import { mountCloudViewer, pictureNote } from '../_limitcloud/viewer';
import { installCloudStyle } from '../_limitcloud/ui';

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);
const CAT = makeCatalog('degree ≤ 7', [...T6, ...T7], [...R6, ...R7]);
const TABLES = CAT.tables.filter((t) => !t.finite);
const DEGREES = [...new Set(TABLES.map((t) => t.degree))].sort((a, b) => a - b);

/** Opening group, a curated one; ?id= overrides. */
const START_ID = params.get('id') ?? 'd7-o61-24';

installHouseStyle(LOOK);
installCloudStyle(P);
const infoBlock = el('div', 'g-title');
const meta = el('p', 'lc-meta');
infoBlock.appendChild(meta);
document.body.appendChild(infoBlock);
const note = el('div', 'lc-note');
document.body.appendChild(note);

const viewer = mountCloudViewer(LOOK);

// ── state ───────────────────────────────────────────────────────────────────

let table: AtlasTable = TABLES[0];
let list: AtlasExample[] = [];
let index = 0;

const tuple = (t: readonly string[]): string => `(${t.join(', ')})`;

function draw(ex: AtlasExample): string {
  const walk = table.walk;
  const action = hypergeometricAction(ex.alpha, ex.beta, walk);
  try {
    const seed = seedFromLoxodromic(action, { labels: WALK_LABELS[walk], fallbackWord: WALK_FALLBACK[walk] });
    note.textContent = '';
    return pictureNote(viewer.show(generatorMatrices(action), action.inverse, seed.basepoint, action.stateDim, 1));
  } catch {
    viewer.clear();
    note.textContent = 'No loxodromic element found to seed this one.';
    return '';
  }
}

function showMeta(ex: AtlasExample, how: string): void {
  const walk = table.walk === 'free-product' ? 'Walked as the free product of T = BA⁻¹ and B.' : 'Walked as the free group on A and B.';
  meta.innerHTML =
    `<b>${table.form}</b> · degree ${table.degree} · ${ex.label} of ${list.length}<br>` +
    `α = ${tuple(ex.alpha)}<br>β = ${tuple(ex.beta)}` +
    `<span class="lc-how">${walk} ${how}</span>`;
}

// ── controls ────────────────────────────────────────────────────────────────

const bar = addBar();
bar.appendChild(el('span', 'g-label lc-wide', 'degree'));
const degChips = DEGREES.map((d) => {
  const c = el('button', 'g-chip', String(d));
  c.addEventListener('click', () => selectTable(TABLES.find((x) => x.degree === d)!, 0));
  bar.appendChild(c);
  return c;
});
bar.appendChild(el('span', 'g-sep'));
const formBox = el('span', 'lc-forms');
bar.appendChild(formBox);
bar.appendChild(el('span', 'g-sep'));
const prev = el('button', 'g-chip lc-arrow', '‹');
const pos = el('span', 'lc-nav');
const next = el('button', 'g-chip lc-arrow', '›');
const rand = el('button', 'g-chip', 'random');
prev.title = 'previous group'; next.title = 'next group'; rand.title = 'a random group from the whole atlas';
bar.append(prev, pos, next, rand);

prev.addEventListener('click', () => selectIndex((index - 1 + list.length) % list.length));
next.addEventListener('click', () => selectIndex((index + 1) % list.length));
rand.addEventListener('click', () => {
  const all = TABLES.flatMap((t) => CAT.examplesInTable(t.key));
  const ex = all[Math.floor(Math.random() * all.length)];
  selectTable(ex.table, CAT.examplesInTable(ex.table.key).indexOf(ex));
});

function selectTable(t: AtlasTable, i: number): void {
  table = t;
  list = CAT.examplesInTable(t.key);
  degChips.forEach((c, k) => c.classList.toggle('on', DEGREES[k] === t.degree));
  formBox.innerHTML = '';
  for (const ft of TABLES.filter((x) => x.degree === t.degree)) {
    const c = el('button', 'g-chip', ft.form);
    if (ft === t) c.classList.add('on');
    c.addEventListener('click', () => selectTable(ft, 0));
    formBox.appendChild(c);
  }
  selectIndex(i);
}

function selectIndex(i: number): void {
  index = i;
  const ex = list[i];
  pos.textContent = `${i + 1} / ${list.length}`;
  showMeta(ex, draw(ex));
}

// ── go ──────────────────────────────────────────────────────────────────────

const startEx = CAT.exampleById(START_ID);
if (startEx && !startEx.table.finite) selectTable(startEx.table, CAT.examplesInTable(startEx.table.key).indexOf(startEx));
else selectTable(TABLES[0], 0);
viewer.stage.start();
