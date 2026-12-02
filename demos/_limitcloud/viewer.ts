/**
 * The shared stage for the gallery limit-set clouds: paper, drifting camera,
 * one Points object in ink. `show` samples a limit set (cloud.ts) and draws it.
 */
import * as THREE from 'three';

import { palette, type Look } from '../_gallery/house';
import { Stage } from '../_gallery/stage';
import { sampleLimitSet, projectSample, inkCloudMaterial, fillGeometry, inkWeight, inkRamp } from './cloud';

export interface CloudViewer {
  stage: Stage;
  /** Sample + draw. Returns which picture map was used, or null if nothing drawn. */
  show(mats: readonly Float64Array[], inverse: ArrayLike<number>, seed: Float64Array, n: number, k: number): 'chart' | 'projector' | null;
  clear(): void;
}

export function mountCloudViewer(look: Look, opts: { budget?: number } = {}): CloudViewer {
  const P = palette(look);
  const params = new URLSearchParams(location.search);
  const budget = Number(params.get('n') ?? opts.budget ?? 260000);
  const mapMode = (params.get('map') as 'linear' | 'projector' | null) ?? 'auto';

  const stage = new Stage({ background: P.bg, fov: 30, drift: 0.55 });
  const material = inkCloudMaterial(new THREE.Color(P.bg), look === 'dark');
  const geom = new THREE.BufferGeometry();
  const points = new THREE.Points(geom, material);
  points.frustumCulled = false;
  stage.scene.add(points);
  stage.frame(() => {
    const d = stage.camera.position.distanceTo(stage.controls.target);
    const u = material.uniforms;
    u.uRefDepth.value = d;
    u.uFogNear.value = d - 0.6;
    u.uFogFar.value = d + 1.2;
  });

  /** colour ramp for the hidden (fourth principal) coordinate: steel blue → deep rose */
  const ramp = look === 'dark'
    ? inkRamp([0.78, 0.13, 240], [0.74, 0.16, 20])
    : inkRamp([0.42, 0.16, 250], [0.55, 0.19, 15]);

  function fit(): void {
    const t = Math.tan((stage.camera.fov * Math.PI) / 360);
    const a = window.innerWidth / window.innerHeight;
    const dist = Math.max(1.05 / (t * 0.76), 1.05 / (t * a * 0.94));
    stage.camera.position.set(0.9, 0.45, 3.4).setLength(dist);
    stage.controls.target.set(0, a < 0.8 ? -0.1 : -0.04, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  let pending = 0;
  return {
    stage,
    show(mats, inverse, seed, n, k) {
      // a quick pass now, the full sample just after (so switching groups is instant)
      clearTimeout(pending);
      const draw = (b: number): 'chart' | 'projector' | null => {
        const smp = sampleLimitSet(mats, inverse, seed, n, k, { budget: b });
        if (smp.count < 2) { geom.setDrawRange(0, 0); return null; }
        const cloud = projectSample(smp, mapMode);
        fillGeometry(geom, cloud, ramp);
        const w = inkWeight(cloud.count);
        material.uniforms.uSize.value = w.size;
        material.uniforms.uAlpha.value = w.alpha;
        return cloud.linear ? 'chart' : 'projector';
      };
      const quick = Math.min(budget, 30000);
      const mode = draw(quick);
      if (mode && budget > quick) pending = window.setTimeout(() => draw(budget), 40);
      return mode;
    },
    clear() { clearTimeout(pending); geom.setDrawRange(0, 0); },
  };
}

/** One line for the meta block: how the picture was made. */
export function pictureNote(map: 'chart' | 'projector' | null, k = 1): string {
  if (map === 'chart') return 'The limit set misses a hyperplane, so it lifts to the sphere; shown along its three principal axes, coloured by a fourth.';
  if (map === 'projector') return `The limit set meets every hyperplane, so it is drawn through ${k === 1 ? 'the Veronese map' : 'the projector embedding'}; shown along its three principal axes, coloured by a fourth.`;
  return '';
}
