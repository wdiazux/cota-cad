import {
  BufferGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  Shape,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// L-bracket with a bored boss and two gussets. Units: 1 = 30 mm, y up, bottom at y = 0.
export const PART = {
  width: 4,
  depth: 2.4,
  plate: 0.3,
  uprightWidth: 2.8,
  shoulder: 1.6,
  boreY: 1.6,
  boreR: 0.6,
  bossR: 0.85,
  bossLength: 0.4,
  height: 3.0,
};

const bevel = { bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 40 };

function roundedRect(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function circle(cx: number, cy: number, r: number): Path {
  const p = new Path();
  p.absarc(cx, cy, r, 0, Math.PI * 2, true);
  return p;
}

function base(): BufferGeometry {
  const { width, depth, plate } = PART;
  const s = roundedRect(width, depth, 0.3);
  // shape y maps to -z after the rotation below
  for (const x of [-1.5, 1.5]) for (const y of [-0.55, 0.45]) s.holes.push(circle(x, y, 0.2));
  const g = new ExtrudeGeometry(s, { ...bevel, depth: plate - 0.08 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.04, 0);
  return g;
}

function upright(): BufferGeometry {
  const { uprightWidth: w, shoulder, boreY, boreR, plate, depth } = PART;
  const r = w / 2;
  const s = new Shape();
  s.moveTo(-r, 0.1);
  s.lineTo(r, 0.1);
  s.lineTo(r, shoulder);
  s.absarc(0, shoulder, r, 0, Math.PI, false);
  s.lineTo(-r, 0.1);
  s.holes.push(circle(0, boreY, boreR));
  const g = new ExtrudeGeometry(s, { ...bevel, depth: plate - 0.08 });
  g.translate(0, 0, -depth / 2 + 0.04);
  return g;
}

function boss(): BufferGeometry {
  const { boreR, bossR, bossLength, boreY, plate, depth } = PART;
  const z0 = -depth / 2 + plate - 0.02;
  const pts = [
    new Vector2(boreR, 0),
    new Vector2(bossR, 0),
    new Vector2(bossR, bossLength - 0.06),
    new Vector2(bossR - 0.06, bossLength),
    new Vector2(boreR + 0.05, bossLength),
    new Vector2(boreR, bossLength - 0.05),
    new Vector2(boreR, 0),
  ];
  const g = new LatheGeometry(pts, 64);
  g.rotateX(Math.PI / 2);
  g.translate(0, boreY, z0);
  return g;
}

function gusset(x: number): BufferGeometry {
  const { plate, depth } = PART;
  const back = -depth / 2 + plate;
  const s = new Shape();
  // shape x -> z (forward), shape y -> y
  s.moveTo(0, 0);
  s.lineTo(1.15, 0);
  s.lineTo(0, 1.15);
  s.lineTo(0, 0);
  const g = new ExtrudeGeometry(s, { ...bevel, bevelSize: 0.02, bevelThickness: 0.02, depth: 0.2 });
  g.rotateY(-Math.PI / 2);
  g.translate(x + 0.1, plate, back);
  return g;
}

export function buildPart(): BufferGeometry {
  const pieces = [base(), upright(), boss(), gusset(-1.2), gusset(1.2)].map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    return n;
  });
  const merged = mergeGeometries(pieces);
  if (!merged) throw new Error('part geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
