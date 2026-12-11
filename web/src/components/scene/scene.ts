import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  NormalBlending,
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
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { buildPart, PART } from './part';

export type Theme = 'dark' | 'light';

export interface SceneHandle {
  setProgress(p: number): void;
  setTheme(theme: Theme): void;
  setPointer(x: number, y: number): void;
  setScroll(v: number): void;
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
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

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
  lines: LineSegments2;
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

function gridTexture(): CanvasTexture {
  const n = 512;
  const cells = 18;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = '#fff';
  for (let i = 0; i <= cells; i++) {
    const x = Math.round((i / cells) * (n - 1)) + 0.5;
    ctx.globalAlpha = i % 3 === 0 ? 0.9 : 0.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, n);
    ctx.moveTo(0, x);
    ctx.lineTo(n, x);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  const t = new CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function sliceTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 200, 200);
  return new CanvasTexture(c);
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
  const rim = new DirectionalLight(0xffffff, 0.9);
  rim.position.set(-2, 1, -7);
  scene.add(hemi, key, fill, rim);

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
  const edgeGeo = new LineSegmentsGeometry().setPositions(segs.flat());
  edgesRaw.dispose();
  const edgeCount = segs.length;
  const edgeMat = new LineMaterial({ linewidth: 1.6, transparent: true });
  const glowMat = new LineMaterial({ linewidth: 7, transparent: true, depthWrite: false });
  const glow = new LineSegments2(edgeGeo, glowMat);
  const edges = new LineSegments2(edgeGeo, edgeMat);
  part.add(glow, edges);
  const lineMats: LineMaterial[] = [edgeMat, glowMat];

  // ground grid, and the glowing slice that rises while the solid fills
  const gridMat = new MeshBasicMaterial({ map: gridTexture(), transparent: true, depthWrite: false });
  const grid = new Mesh(new PlaneGeometry(9, 9), gridMat);
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = -0.02;
  part.add(grid);
  const sliceMat = new MeshBasicMaterial({ map: sliceTexture(), transparent: true, depthWrite: false, side: DoubleSide });
  const slice = new Mesh(new PlaneGeometry(5.2, 3.6), sliceMat);
  slice.rotation.x = -Math.PI / 2;
  slice.renderOrder = 1;
  part.add(slice);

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
    const g = new LineSegmentsGeometry().setPositions(spec.segs.flat().flatMap((v) => [v.x, v.y, v.z]));
    const mat = new LineMaterial({ linewidth: 1.4, transparent: true, depthTest: false });
    lineMats.push(mat);
    const lines = new LineSegments2(g, mat);
    lines.renderOrder = 2;
    const label = new Sprite(new SpriteMaterial({ transparent: true, depthTest: false }));
    label.position.copy(spec.at);
    label.scale.set(0.8, 0.3, 1);
    label.renderOrder = 3;
    part.add(lines, label);
    return { lines, count: spec.segs.length, label, text: spec.text, from: i * 0.055 };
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
    glowMat.color = new Color(p.edge);
    glowMat.opacity = theme === 'dark' ? 0.16 : 0.06;
    glowMat.blending = theme === 'dark' ? AdditiveBlending : NormalBlending;
    gridMat.color = new Color(p.edge);
    gridMat.opacity = theme === 'dark' ? 0.22 : 0.2;
    sliceMat.color = new Color(p.edge);
    sliceMat.blending = theme === 'dark' ? AdditiveBlending : NormalBlending;
    rim.color = new Color(p.edge);
    pointsMat.color = new Color(p.edge);
    shadowMat.color = new Color(p.shadow);
    shadowMat.opacity = theme === 'dark' ? 0.55 : 0.22;
    for (const d of dims) {
      d.lines.material.color = new Color(p.dim);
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

    edgeGeo.instanceCount = Math.floor(easeIO(span(p, 0.2, 0.46)) * edgeCount);
    edges.visible = glow.visible = edgeGeo.instanceCount > 0;
    edgeMat.opacity = 0.95;

    const fillT = easeIO(span(p, 0.42, 0.68));
    const level = -0.05 + fillT * (PART.height + 0.15);
    clip.constant = part.position.y + level;
    solid.visible = fillT > 0;
    slice.position.y = level;
    sliceMat.opacity = Math.sin(Math.PI * fillT);
    slice.visible = sliceMat.opacity > 0.01;
    shadow.scale.setScalar(0.6 + 0.4 * fillT);

    for (const d of dims) {
      const t = ease(span(p, 0.66 + d.from, 0.82 + d.from));
      d.lines.geometry.instanceCount = Math.ceil(t * d.count);
      d.lines.visible = t > 0;
      (d.label.material as SpriteMaterial).opacity = span(p, 0.74 + d.from, 0.86 + d.from);
      d.label.visible = t > 0;
    }
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    for (const m of lineMats) m.resolution.set(w, h);
    camera.aspect = w / h;
    const r = 3.25;
    const vfov = (camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = r / Math.sin(Math.min(vfov, hfov) / 2);
    camera.position.copy(new Vector3(0.62, 0.42, 1).normalize().multiplyScalar(dist));
    camera.lookAt(0.12, -0.25, 0);
    camera.updateProjectionMatrix();
  }

  const pointer = { x: 0, y: 0, cx: 0, cy: 0 };
  function setPointer(x: number, y: number) {
    pointer.x = x;
    pointer.y = y;
  }

  // 0 while the hero is in view, 1 when it has scrolled away: the part turns to show its side
  const scroll = { v: 0, c: 0 };
  function setScroll(v: number) {
    scroll.v = clamp01(v);
  }

  function render(time: number) {
    pointer.cx += (pointer.x - pointer.cx) * 0.05;
    pointer.cy += (pointer.y - pointer.cy) * 0.05;
    scroll.c += (scroll.v - scroll.c) * 0.12;
    const s = easeIO(scroll.c);
    pivot.rotation.y = Math.sin(time * 0.00012) * 0.45 + pointer.cx * 0.2 - s * 1.1;
    pivot.rotation.x = pointer.cy * 0.08 + s * 0.35;
    renderer.render(scene, camera);
  }

  setTheme(opts.theme);
  setProgress(0);
  resize();

  return {
    setProgress,
    setTheme,
    setPointer,
    setScroll,
    resize,
    render,
    dispose() {
      geometry.dispose();
      edgeGeo.dispose();
      pointsGeo.dispose();
      shadow.geometry.dispose();
      shadowMat.map?.dispose();
      grid.geometry.dispose();
      slice.geometry.dispose();
      gridMat.map?.dispose();
      sliceMat.map?.dispose();
      for (const m of [solidMat, pointsMat, shadowMat, gridMat, sliceMat, ...lineMats]) m.dispose();
      for (const d of dims) {
        d.lines.geometry.dispose();
        const m = d.label.material as SpriteMaterial;
        m.map?.dispose();
        m.dispose();
      }
      renderer.dispose();
    },
  };
}
