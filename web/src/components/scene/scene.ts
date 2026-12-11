import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { buildPart, PART } from './part';

export type Theme = 'dark' | 'light';

export interface SceneHandle {
  setProgress(p: number): void;
  setTheme(theme: Theme): void;
  setPointer(x: number, y: number): void;
  resize(): void;
  render(time: number): void;
  dispose(): void;
}

interface Palette {
  edge: string;
  dim: string;
  solid: string;
  shadow: string;
}

function token(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function palette(theme: Theme): Palette {
  const dark = theme === 'dark';
  return {
    edge: token('--accent', dark ? '#3ec6e8' : '#0b6f8f'),
    dim: token('--cta', dark ? '#ff8a3d' : '#b8470a'),
    solid: dark ? token('--line-strong', '#3d4854') : token('--line', '#d6cdb8'),
    shadow: dark ? '#000000' : '#3c2d14',
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function labelTexture(text: string, color: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.font = '600 52px "JetBrains Mono Variable", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 50);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

interface Dim {
  lines: LineSegments;
  count: number;
  label: Sprite;
  text: string;
  from: number;
}

// Each dimension: segments as pairs of points, label position, text. Values follow PART (1 unit = 30 mm).
function dimensionSpecs() {
  const { width, depth, height, boreY, boreR, bossLength, plate } = PART;
  const hw = width / 2;
  const hd = depth / 2;
  const back = -hd + plate;
  const t = 0.09;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  return [
    {
      text: String(Math.round(width * 30)),
      at: v(0, 0.18, hd + 0.62),
      segs: [
        [v(-hw, 0, hd + 0.08), v(-hw, 0, hd + 0.7)],
        [v(hw, 0, hd + 0.08), v(hw, 0, hd + 0.7)],
        [v(-hw, 0, hd + 0.55), v(hw, 0, hd + 0.55)],
        [v(-hw - t, 0, hd + 0.55 + t), v(-hw + t, 0, hd + 0.55 - t)],
        [v(hw - t, 0, hd + 0.55 + t), v(hw + t, 0, hd + 0.55 - t)],
      ],
    },
    {
      text: String(Math.round(height * 30)),
      at: v(hw + 0.72, height / 2, -hd),
      segs: [
        [v(0.2, height, -hd), v(hw + 0.62, height, -hd)],
        [v(hw + 0.08, 0, -hd), v(hw + 0.62, 0, -hd)],
        [v(hw + 0.5, 0, -hd), v(hw + 0.5, height, -hd)],
        [v(hw + 0.5 - t, height - t, -hd), v(hw + 0.5 + t, height + t, -hd)],
        [v(hw + 0.5 - t, -t, -hd), v(hw + 0.5 + t, t, -hd)],
      ],
    },
    {
      text: `Ø${Math.round(boreR * 2 * 30)}`,
      at: v(-hw - 0.15, boreY + 1.3, back + bossLength),
      segs: [
        [v(-boreR * 0.7, boreY + boreR * 0.7, back + bossLength), v(-1.45, boreY + 1.1, back + bossLength)],
        [v(-1.45, boreY + 1.1, back + bossLength), v(-hw + 0.2, boreY + 1.1, back + bossLength)],
      ],
    },
    {
      text: String(Math.round(depth * 30)),
      at: v(-hw - 0.62, 0.18, 0),
      segs: [
        [v(-hw - 0.08, 0, -hd), v(-hw - 0.7, 0, -hd)],
        [v(-hw - 0.08, 0, hd), v(-hw - 0.7, 0, hd)],
        [v(-hw - 0.55, 0, -hd), v(-hw - 0.55, 0, hd)],
        [v(-hw - 0.55 - t, 0, -hd - t), v(-hw - 0.55 + t, 0, -hd + t)],
        [v(-hw - 0.55 - t, 0, hd - t), v(-hw - 0.55 + t, 0, hd + t)],
      ],
    },
  ];
}

function shadowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/**
 * Hero object: a bracket that gathers from scan points, draws its edges, fills to a solid,
 * then gets its dimensions. setProgress(1) equals the finished still.
 * Throws when WebGL is unavailable so the page keeps its still.
 */
export function mountScene(
  canvas: HTMLCanvasElement,
  opts: { theme: Theme; still?: boolean },
): SceneHandle {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: !!opts.still,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = NoToneMapping;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const pivot = new Group();
  const part = new Group();
  scene.add(pivot);
  pivot.add(part);
  part.position.y = -PART.height / 2 + 0.1;

  const hemi = new HemisphereLight(0xffffff, 0x445566, 1.1);
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 7, 5);
  const fill = new DirectionalLight(0xffffff, 0.6);
  fill.position.set(-6, 2, -3);
  scene.add(hemi, key, fill);

  // solid, revealed bottom-up by a clipping plane
  const geometry = buildPart();
  const clip = new Plane(new Vector3(0, -1, 0), 0);
  const solidMat = new MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.15,
    clippingPlanes: [clip],
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const solid = new Mesh(geometry, solidMat);
  part.add(solid);

  // edges, sorted bottom to top so they draw upward
  const edgesRaw = new EdgesGeometry(geometry, 30);
  const ep = edgesRaw.getAttribute('position').array as Float32Array;
  const segs: number[][] = [];
  for (let i = 0; i < ep.length; i += 6) segs.push(Array.from(ep.slice(i, i + 6)));
  segs.sort((a, b) => a[1] + a[4] - (b[1] + b[4]));
  const edgeGeo = new BufferGeometry();
  edgeGeo.setAttribute('position', new Float32BufferAttribute(segs.flat(), 3));
  edgesRaw.dispose();
  const edgeCount = segs.length * 2;
  const edgeMat = new LineBasicMaterial({ transparent: true });
  const edges = new LineSegments(edgeGeo, edgeMat);
  part.add(edges);

  // scan points: targets on the surface, starting scattered with outliers
  const N = 2600;
  const rand = seeded(7);
  const sampler = new MeshSurfaceSampler(solid).build();
  const target = new Float32Array(N * 3);
  const start = new Float32Array(N * 3);
  const tmp = new Vector3();
  for (let i = 0; i < N; i++) {
    sampler.sample(tmp);
    target.set([tmp.x, tmp.y, tmp.z], i * 3);
    const far = rand() < 0.08 ? 2.2 : 0.6;
    for (let k = 0; k < 3; k++) start[i * 3 + k] = target[i * 3 + k] + (rand() * 2 - 1) * far * (0.3 + rand());
  }
  const pointsGeo = new BufferGeometry();
  const pointPos = new BufferAttribute(new Float32Array(start), 3);
  pointsGeo.setAttribute('position', pointPos);
  const pointsMat = new PointsMaterial({ size: 0.035, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const points = new Points(pointsGeo, pointsMat);
  part.add(points);

  // dimensions
  const dims: Dim[] = dimensionSpecs().map((spec, i) => {
    const g = new BufferGeometry().setFromPoints(spec.segs.flat());
    const lines = new LineSegments(g, new LineBasicMaterial({ transparent: true, depthTest: false }));
    lines.renderOrder = 2;
    const label = new Sprite(new SpriteMaterial({ transparent: true, depthTest: false }));
    label.position.copy(spec.at);
    label.scale.set(0.8, 0.3, 1);
    label.renderOrder = 3;
    part.add(lines, label);
    return { lines, count: spec.segs.length * 2, label, text: spec.text, from: i * 0.055 };
  });

  // contact shadow
  const shadowMat = new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  const shadow = new Mesh(new PlaneGeometry(6.5, 4.5), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.005;
  part.add(shadow);

  function setTheme(theme: Theme) {
    const p = palette(theme);
    solidMat.color = new Color(p.solid);
    edgeMat.color = new Color(p.edge);
    pointsMat.color = new Color(p.edge);
    shadowMat.color = new Color(p.shadow);
    shadowMat.opacity = theme === 'dark' ? 0.55 : 0.22;
    for (const d of dims) {
      (d.lines.material as LineBasicMaterial).color = new Color(p.dim);
      const m = d.label.material as SpriteMaterial;
      m.map?.dispose();
      m.map = labelTexture(d.text, p.dim);
      m.needsUpdate = true;
    }
  }

  function setProgress(p: number) {
    const gather = ease(span(p, 0, 0.3));
    const arr = pointPos.array as Float32Array;
    for (let i = 0; i < arr.length; i++) arr[i] = start[i] + (target[i] - start[i]) * gather;
    pointPos.needsUpdate = true;
    pointsMat.opacity = 0.9 * (1 - span(p, 0.45, 0.62));
    points.visible = pointsMat.opacity > 0;

    edgeGeo.setDrawRange(0, Math.floor(ease(span(p, 0.22, 0.46)) * edgeCount / 2) * 2);
    edgeMat.opacity = 0.95;

    const fillT = ease(span(p, 0.42, 0.66));
    clip.constant = -0.05 + fillT * (PART.height + 0.2);
    solid.visible = fillT > 0;
    shadowMat.visible = true;
    shadow.scale.setScalar(0.6 + 0.4 * fillT);

    for (const d of dims) {
      const t = ease(span(p, 0.66 + d.from, 0.82 + d.from));
      d.lines.geometry.setDrawRange(0, Math.floor(t * d.count / 2) * 2);
      d.lines.visible = t > 0;
      (d.label.material as SpriteMaterial).opacity = span(p, 0.74 + d.from, 0.86 + d.from);
      d.label.visible = t > 0;
    }
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const r = 3.05;
    const vfov = (camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = r / Math.sin(Math.min(vfov, hfov) / 2);
    camera.position.copy(new Vector3(0.62, 0.42, 1).normalize().multiplyScalar(dist));
    camera.lookAt(0, -0.25, 0);
    camera.updateProjectionMatrix();
  }

  const pointer = { x: 0, y: 0, cx: 0, cy: 0 };
  function setPointer(x: number, y: number) {
    pointer.x = x;
    pointer.y = y;
  }

  function render(time: number) {
    pointer.cx += (pointer.x - pointer.cx) * 0.05;
    pointer.cy += (pointer.y - pointer.cy) * 0.05;
    pivot.rotation.y = Math.sin(time * 0.00012) * 0.45 + pointer.cx * 0.2;
    pivot.rotation.x = pointer.cy * 0.08;
    renderer.render(scene, camera);
  }

  setTheme(opts.theme);
  setProgress(0);
  resize();

  return {
    setProgress,
    setTheme,
    setPointer,
    resize,
    render,
    dispose() {
      geometry.dispose();
      edgeGeo.dispose();
      pointsGeo.dispose();
      shadow.geometry.dispose();
      shadowMat.map?.dispose();
      for (const m of [solidMat, edgeMat, pointsMat, shadowMat]) m.dispose();
      for (const d of dims) {
        d.lines.geometry.dispose();
        (d.lines.material as LineBasicMaterial).dispose();
        const m = d.label.material as SpriteMaterial;
        m.map?.dispose();
        m.dispose();
      }
      renderer.dispose();
    },
  };
}
