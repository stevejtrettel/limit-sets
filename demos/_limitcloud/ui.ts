/** Small additions to the house CSS for the limit-set cloud demos. */
import type { palette } from '../_gallery/house';

export function installCloudStyle(p: ReturnType<typeof palette>): void {
  const css = document.createElement('style');
  css.textContent = `
    .g-title p.lc-meta { font: 400 12px/1.55 'IBM Plex Sans', 'Helvetica Neue', sans-serif; font-style: normal;
      color: ${p.secondary}; margin-top: 12px; max-width: 46ch; }
    .lc-meta b { font-weight: 500; color: ${p.ink}; }
    .lc-how { display: block; margin-top: 6px; }
    .lc-note { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); max-width: 80vw;
      font: italic 18px/1.4 'EB Garamond', Georgia, serif; color: ${p.secondary}; pointer-events: none; text-align: center; }
    .lc-nav { min-width: 5.4em; text-align: center; font-variant-numeric: tabular-nums; color: ${p.ink}; }
    .lc-arrow { padding: 6px 9px; font-size: 15px; }
    .lc-forms { display: flex; gap: 2px; }
    .g-chip.off { opacity: 0.35; }
    @media (max-width: 640px) {
      .lc-how, .lc-wide { display: none; }
      .g-title p.lc-meta { margin-top: 8px; font-size: 11px; }
      .g-bar { gap: 4px 6px; padding: 8px 10px; }
      .g-sep { display: none; }
    }
  `;
  document.head.appendChild(css);
}
