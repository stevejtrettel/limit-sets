/**
 * A minimal three.js stage for gallery limit sets: paper background, a
 * perspective camera with OrbitControls and a slow drift that stops when the
 * user grabs the view, and an "ink points" material — round dots of ink with
 * depth cueing (far dots fade toward the paper), so a dense orbit reads as a
 * fine pen line with depth.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface StageOptions {
  background: string;
  fov?: number;
  /** Drift speed for OrbitControls.autoRotate (0 = none). */
  drift?: number;
  /** 2D stage: no rotation, pan/zoom only. */
  flat?: boolean;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  private onFrame: (() => void)[] = [];

  constructor(o: StageOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // inks are exact OKLCH; unlit
    document.body.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(o.background);

    this.camera = new THREE.PerspectiveCamera(o.fov ?? 35, window.innerWidth / window.innerHeight, 0.01, 200);
    this.camera.position.set(0, 0, 6);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    if (o.flat) {
      this.controls.enableRotate = false;
      this.controls.screenSpacePanning = true;
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    }
    if (o.drift) {
      this.controls.autoRotate = true;
      this.controls.autoRotateSpeed = o.drift;
      this.controls.addEventListener('start', () => { this.controls.autoRotate = false; });
    }
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      for (const m of inkMaterials) m.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    });
  }

  frame(fn: () => void): void { this.onFrame.push(fn); }

  start(): void {
    const tick = (): void => {
      requestAnimationFrame(tick);
      for (const f of this.onFrame) f();
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }
}

const inkMaterials: THREE.ShaderMaterial[] = [];

/**
 * Ink dots. Attributes: `position`, `color` (linear RGB). Size is in CSS px at
 * view distance `uRefDepth`, scaled by perspective. Depth cue: dots between
 * `uFogNear` and `uFogFar` (view depth) fade toward `uPaper` by up to `uFog`.
 */
export function inkPointsMaterial(o: { paper: THREE.Color; size: number; fog?: number; pixelRatio: number }): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uSize: { value: o.size },
      uPixelRatio: { value: o.pixelRatio },
      uRefDepth: { value: 6 },
      uPaper: { value: o.paper },
      uFog: { value: o.fog ?? 0.6 },
      uFogNear: { value: 4 },
      uFogFar: { value: 8 },
    },
    vertexShader: /* glsl */`
      uniform float uSize, uPixelRatio, uRefDepth;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vDepth = -mv.z;
        gl_PointSize = max(1.0, uSize * uPixelRatio * clamp(uRefDepth / vDepth, 0.6, 1.8));
        vColor = color;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uPaper;
      uniform float uFog, uFogNear, uFogFar;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float f = uFog * smoothstep(uFogNear, uFogFar, vDepth);
        gl_FragColor = vec4(mix(vColor, uPaper, f), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  inkMaterials.push(m);
  return m;
}

/** Linear-RGB Color from a CSS hex (for uniforms). */
export const linearFromHex = (hex: string): THREE.Color => new THREE.Color(hex);
