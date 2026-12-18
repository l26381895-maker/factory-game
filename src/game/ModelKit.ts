// ModelKit: палитра, материалы, хелперы геометрии и процедурные модели предметов (Soft Clay стиль).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ItemId } from './data';

export const PAL = {
  white: 0xf4f6f8, light: 0xdde3e8, grey: 0xa4adb6, mid: 0x7c8791, dark: 0x4a525a, black: 0x2b3036,
  orange: 0xff9a4d, yellow: 0xffd25e, cyan: 0x6cc9e8, teal: 0x4fd1c5, green: 0x8fd9a8, red: 0xff6b6b, blue: 0x5aa9e6,
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function M(color: number, rough = 0.6, metal = 0.05): THREE.MeshStandardMaterial {
  const k = `${color}_${rough}_${metal}`;
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); matCache.set(k, m); }
  return m;
}
export function metal(color: number, rough = 0.35) { return M(color, rough, 0.75); }
/** Уникальный светящийся материал */
export function glow(color: number, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
}
export function glass(color = 0x9fd8ee, opacity = 0.25) {
  return new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.05, metalness: 0.1, depthWrite: false });
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
export function rboxGeo(w: number, h: number, d: number, r = 0.05) {
  const rr = Math.min(r, Math.min(w, h, d) / 2 - 0.002);
  return cached(`rb${w}_${h}_${d}_${rr}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.max(0.002, rr)));
}
function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, shadow = true): T {
  o.position.set(x, y, z);
  if ((o as unknown as THREE.Mesh).isMesh) { o.castShadow = shadow; o.receiveShadow = true; }
  return o;
}
export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = 0.05) {
  return place(new THREE.Mesh(rboxGeo(w, h, d, r), m), x, y, z);
}
export function cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  return place(new THREE.Mesh(cached(`cy${rt}_${rb}_${h}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m), x, y, z);
}
export function sph(r: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 16) {
  return place(new THREE.Mesh(cached(`sp${r}_${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2))), m), x, y, z);
}
export function tor(r: number, t: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  return place(new THREE.Mesh(cached(`to${r}_${t}_${seg}`, () => new THREE.TorusGeometry(r, t, 10, seg)), m), x, y, z);
}
export function plane(w: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const p = new THREE.Mesh(cached(`pl${w}_${h}`, () => new THREE.PlaneGeometry(w, h)), m);
  p.position.set(x, y, z);
  return p;
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!; draw(c, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function signMesh(text: string, w: number, h: number, bg: string, fg: string, sub?: string) {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, cw, ch) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, cw - 8, ch - 8, 28); c.fill();
    c.strokeStyle = fg; c.globalAlpha = 0.5; c.lineWidth = 6; c.beginPath(); c.roundRect(16, 16, cw - 32, ch - 32, 20); c.stroke(); c.globalAlpha = 1;
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `800 ${sub ? ch * 0.38 : ch * 0.46}px system-ui, sans-serif`;
    c.fillText(text, cw / 2, sub ? ch * 0.38 : ch / 2, cw - 50);
    if (sub) { c.font = `600 ${ch * 0.2}px system-ui, sans-serif`; c.globalAlpha = 0.85; c.fillText(sub, cw / 2, ch * 0.74, cw - 50); }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// ---------- Предметы (вертексные цвета, сливаются в одну геометрию) ----------
function colored(g: THREE.BufferGeometry, color: number, m?: THREE.Matrix4) {
  const c = g.index ? g.toNonIndexed() : g.clone();
  if (m) c.applyMatrix4(m);
  const col = new THREE.Color(color); const n = c.attributes.position.count; const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) c.deleteAttribute(k);
  return c;
}
const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const RB = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.001));

function gearGeo(r: number, teeth: number, depth: number) {
  // Four-point tooth profiles keep each gear legible at belt scale; a small
  // extrusion bevel catches the soft factory lighting without looking metallic-hard.
  const s = new THREE.Shape();
  const steps = 8;
  const profile = [0.78, 0.78, 0.96, 1, 1, 0.96, 0.78, 0.78];
  for (let i = 0; i < teeth * steps; i++) {
    const tooth = Math.floor(i / steps);
    const step = i % steps;
    const a = (tooth + step / steps) * Math.PI * 2 / teeth;
    const rr = r * profile[step];
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.3, 0, Math.PI * 2, true); s.holes.push(hole);
  const bevel = Math.min(depth * 0.12, r * 0.035);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel, curveSegments: 4 });
  g.translate(0, 0, -depth / 2); g.rotateX(-Math.PI / 2);
  return g;
}

function buildItemGeo(id: ItemId): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = [];
  switch (id) {
    case 'iron': P.push(colored(RB(0.34, 0.13, 0.2, 0.04), 0xa9b4c2, T(0, 0.065, 0)), colored(RB(0.26, 0.06, 0.13, 0.025), 0xcbd4de, T(0, 0.14, 0))); break;
    case 'copper': P.push(colored(new THREE.TorusGeometry(0.1, 0.055, 8, 14), 0xe58a50, T(0, 0.06, 0, Math.PI / 2)), colored(new THREE.TorusGeometry(0.1, 0.04, 8, 14), 0xf3a56f, T(0, 0.12, 0, Math.PI / 2))); break;
    case 'aluminum': P.push(colored(RB(0.34, 0.12, 0.2, 0.05), 0xdbe7ef, T(0, 0.06, 0)), colored(RB(0.2, 0.05, 0.12, 0.02), 0xf2f8fb, T(0, 0.13, 0))); break;
    case 'plastic': P.push(colored(RB(0.3, 0.16, 0.26, 0.05), 0x4fd1c5, T(0, 0.08, 0)), colored(RB(0.24, 0.04, 0.2, 0.02), 0x8ee9df, T(0, 0.18, 0))); break;
    case 'chips': P.push(colored(RB(0.34, 0.04, 0.26, 0.01), 0x6fcf97, T(0, 0.02, 0)), colored(RB(0.11, 0.05, 0.11, 0.01), 0x2b3036, T(0, 0.065, 0)), colored(RB(0.14, 0.03, 0.03, 0.005), 0xffd25e, T(0.08, 0.055, 0.08))); break;
    case 'steel': P.push(colored(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 10), 0x6f7f90, T(0, 0.07, 0, 0, 0, Math.PI / 2)), colored(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), 0xaab8c6, T(0.17, 0.07, 0, 0, 0, Math.PI / 2))); break;
    case 'bolt': P.push(colored(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 6), 0xf0b429, T(0, 0.025, 0)), colored(new THREE.CylinderGeometry(0.035, 0.035, 0.17, 8), 0xd69a1f, T(0, 0.13, 0))); break;
    case 'gear': P.push(colored(gearGeo(0.17, 9, 0.06), 0xf59e5b, T(0, 0.03, 0)), colored(gearGeo(0.08, 6, 0.09), 0xffc191, T(0, 0.045, 0))); break;
    case 'plate': P.push(colored(RB(0.36, 0.035, 0.27, 0.012), 0xcfd8e0, T(0, 0.018, 0)), colored(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 6), 0x7c8791, T(0.13, 0.03, 0.09)), colored(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 6), 0x7c8791, T(-0.13, 0.03, -0.09))); break;
    case 'part': P.push(colored(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 12), 0x8f9fb3, T(0, 0.1, 0, 0, 0, Math.PI / 2)), colored(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), 0xff9a4d, T(0, 0.1, 0, 0, 0, Math.PI / 2))); break;
    case 'tool': P.push(colored(RB(0.34, 0.05, 0.07, 0.02), 0xff7a59, T(0, 0.04, 0)), colored(new THREE.TorusGeometry(0.07, 0.03, 8, 12), 0xa4adb6, T(0.18, 0.05, 0, Math.PI / 2)), colored(RB(0.07, 0.05, 0.16, 0.02), 0xa4adb6, T(-0.17, 0.04, 0))); break;
    case 'casing': P.push(colored(RB(0.38, 0.24, 0.3, 0.05), 0xff9a4d, T(0, 0.12, 0)), colored(RB(0.4, 0.04, 0.32, 0.015), 0xffbf8a, T(0, 0.23, 0)), colored(RB(0.12, 0.02, 0.02, 0.005), 0x4a525a, T(0, 0.12, 0.155))); break;
    case 'motor': P.push(colored(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 14), 0x4cb4d9, T(0, 0.15, 0, 0, 0, Math.PI / 2)), colored(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), 0xdde3e8, T(0.2, 0.15, 0, 0, 0, Math.PI / 2)), colored(RB(0.2, 0.04, 0.2, 0.01), 0x4a525a, T(-0.02, 0.02, 0)), colored(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 14), 0x2f86a8, T(-0.07, 0.15, 0, 0, 0, Math.PI / 2))); break;
    case 'electronics': P.push(colored(RB(0.36, 0.04, 0.27, 0.01), 0x3ec1d3, T(0, 0.02, 0)), colored(RB(0.12, 0.06, 0.12, 0.01), 0x2b3036, T(-0.05, 0.07, 0)), colored(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 8), 0xffd25e, T(0.1, 0.085, 0.06)), colored(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 8), 0xff9a4d, T(0.1, 0.085, -0.06))); break;
    case 'appliance': P.push(colored(RB(0.4, 0.42, 0.38, 0.06), 0xf1f5f8, T(0, 0.21, 0)), colored(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), 0x6cc9e8, T(0, 0.24, 0.19, Math.PI / 2)), colored(new THREE.TorusGeometry(0.125, 0.02, 8, 16), 0xa4adb6, T(0, 0.24, 0.2)), colored(RB(0.3, 0.05, 0.03, 0.01), 0xff9a4d, T(0, 0.38, 0.19))); break;
    case 'device': P.push(colored(RB(0.4, 0.28, 0.3, 0.05), 0xffd25e, T(0, 0.14, 0)), colored(RB(0.22, 0.12, 0.02, 0.01), 0x2b3036, T(-0.04, 0.15, 0.155)), colored(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), 0xff6b6b, T(0.12, 0.2, 0.16, Math.PI / 2)), colored(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), 0x4a525a, T(0, 0.33, -0.05))); break;
    case 'kit': P.push(colored(RB(0.42, 0.26, 0.32, 0.04), 0xd9a066, T(0, 0.13, 0)), colored(RB(0.1, 0.27, 0.33, 0.01), 0xf4e3c3, T(0, 0.135, 0)), colored(RB(0.14, 0.04, 0.06, 0.01), 0xff9a4d, T(0.12, 0.28, 0))); break;
  }
  const g = mergeGeometries(P, false)!;
  g.computeBoundingBox();
  return g;
}
const itemGeoCache = new Map<ItemId, THREE.BufferGeometry>();
export function itemGeo(id: ItemId) {
  let g = itemGeoCache.get(id);
  if (!g) { g = buildItemGeo(id); itemGeoCache.set(id, g); }
  return g;
}
export const itemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.12 });

/** Небольшой ящик/паллета */
export function crateMesh(color = 0xd9a066) {
  const g = new THREE.Group();
  g.add(box(0.8, 0.6, 0.8, M(color, 0.7), 0, 0.3, 0, 0.06));
  g.add(box(0.84, 0.08, 0.84, M(0xf0d9b5, 0.7), 0, 0.58, 0, 0.03));
  g.add(box(0.14, 0.62, 0.84, M(0xb07c45, 0.7), 0, 0.3, 0, 0.02));
  g.add(box(0.84, 0.62, 0.14, M(0xb07c45, 0.7), 0, 0.3, 0, 0.02));
  return g;
}
