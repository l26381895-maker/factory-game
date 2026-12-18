// World: просторный промышленный цех — стены, потолок, балки, свет, трубы, ворота, стеллажи, платформа, зоны, ящики.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HALL, ZONES, ITEMS, ITEM_IDS, RAW_IDS, type ZoneId, type ItemId } from './data';
import { box, cyl, sph, tor, M, metal, glow, glass, canvasTex, signMesh, PAL, crateMesh } from './ModelKit';
import { cellKey, clamp, rnd, pick } from './utils';
import type { Game } from './Game';

export interface Collider { minX: number; maxX: number; minZ: number; maxZ: number; bottom: number; top: number }
export interface Ramp { minX: number; maxX: number; minZ: number; maxZ: number; hMinZ: number; hMaxZ: number }
export interface Interactable {
  id: string; box: THREE.Box3; name(): string; prompt(): string; prompt2?(): string; use(g: Game): void; use2?(g: Game): void;
}
export interface Crate { id: number; item: ItemId; qty: number; mesh: THREE.Group; held: boolean; box: THREE.Box3 }

class Inst {
  m: THREE.InstancedMesh; n = 0; private d = new THREE.Object3D(); private col = false;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, public cap: number, shadow = true, public parent?: THREE.Object3D) {
    this.m = new THREE.InstancedMesh(geo, mat, cap); this.m.castShadow = shadow; this.m.receiveShadow = true; this.m.frustumCulled = false;
  }
  add(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, color?: number, rx = 0, rz = 0) {
    if (this.n >= this.cap) return;
    this.d.position.set(x, y, z); this.d.rotation.set(rx, ry, rz); this.d.scale.set(sx, sy, sz); this.d.updateMatrix();
    this.m.setMatrixAt(this.n, this.d.matrix);
    if (color !== undefined) { this.m.setColorAt(this.n, new THREE.Color(color)); this.col = true; }
    this.n++;
  }
  done() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; if (this.col && this.m.instanceColor) this.m.instanceColor.needsUpdate = true; return this.m; }
}
const UBOX = new THREE.BoxGeometry(1, 1, 1);
const UCYL = new THREE.CylinderGeometry(1, 1, 1, 14);

export class World {
  readonly group = new THREE.Group();
  colliders: Collider[] = [];
  ramps: Ramp[] = [];
  interactables: Interactable[] = [];
  crates: Crate[] = [];
  sun!: THREE.DirectionalLight; hemi!: THREE.HemisphereLight;
  blockedDirty = false;
  staticBlocked = new Uint8Array(72 * 44);
  private kioskCells = new Set<number>();
  private gates: { group: THREE.Group; open: number; target: number; h: number }[] = [];
  private fans: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private barriers = new Map<ZoneId, { group: THREE.Group; cols: Collider[]; mats: THREE.MeshBasicMaterial[] }>();
  private gridTex!: THREE.CanvasTexture; private gridCtx!: CanvasRenderingContext2D; gridMesh!: THREE.Mesh;
  private boardCtx!: CanvasRenderingContext2D; private boardTex!: THREE.CanvasTexture;
  private forklift!: THREE.Group; private flDir = 1;
  private crateId = 1; private crateTimer = 30;
  private lamps: THREE.PointLight[] = [];
  private t = 0;

  constructor(private g: Game, scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    scene.add(this.group);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
    this.buildLights(); this.buildOutside(); this.buildFloor(); this.buildShell(); this.buildCeiling(); this.buildPipes(); this.buildDock(); this.buildPlatform();
    this.buildProps(); this.buildZones(); this.buildBoard(); this.rasterize();
    for (let i = 0; i < 6; i++) this.spawnCrate();
  }

  // ---------- Свет ----------
  private buildLights() {
    this.hemi = new THREE.HemisphereLight(0xeaf4ff, 0xe8dccb, 0.55); this.group.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.0);
    this.sun.position.set(18, 40, 14); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 5; sc.far = 110;
    this.group.add(this.sun, this.sun.target);
    for (const [x, z, c] of [[-15, 0, 0xffe2b8], [15, 0, 0xcfeaff], [0, -16, 0xdfffe8], [0, 16, 0xffe9d0]] as [number, number, number][]) {
      const l = new THREE.PointLight(c, 60, 32, 2); l.position.set(x, 8, z); this.group.add(l); this.lamps.push(l);
    }
  }
  setShadows(on: boolean, size: number) {
    this.sun.castShadow = on;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }

  // ---------- Окружение ----------
  private buildOutside() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x8cc9ee) }, bot: { value: new THREE.Color(0xf1f7f9) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: 'varying vec3 p; uniform vec3 top; uniform vec3 bot; void main(){ float h = clamp(normalize(p).y*1.4+0.1,0.0,1.0); gl_FragColor = vec4(mix(bot, top, pow(h,0.7)),1.0);} ',
    }));
    this.group.add(sky);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), M(0xbfdcb8, 0.95)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; ground.receiveShadow = true; this.group.add(ground);
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(150, 110), M(0x9aa5ae, 0.9)); yard.rotation.x = -Math.PI / 2; yard.position.y = -0.04; yard.receiveShadow = true; this.group.add(yard);
    const trunk = new Inst(new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6), M(0x9b7a56, 0.9), 40);
    const crown = new Inst(new THREE.IcosahedronGeometry(1.8, 1), M(0x8fd39a, 0.8), 40);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + rnd(-0.1, 0.1); const r = rnd(75, 120); const x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r; const s = rnd(0.9, 1.9);
      trunk.add(x, 1.2 * s, z, s, s, s); crown.add(x, 3.6 * s, z, s * 1.2, s, s * 1.2, 0, [0x8fd39a, 0x7bc98a, 0xa4dba0][i % 3]);
    }
    this.group.add(trunk.done(), crown.done());
    for (let i = 0; i < 3; i++) { // холмы
      const h = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xa9d8b0, 1)); h.position.set(-160 + i * 150, -2, -190 - i * 20); h.scale.y = 0.45; this.group.add(h);
    }
    for (let i = 0; i < 2; i++) { // силосы и труба
      const s = cyl(5, 5, 16, M(PAL.light, 0.6), 50 + i * 12, 8, -58, 20); const cap = sph(5, M(PAL.orange, 0.6), 50 + i * 12, 16, -58, 16); this.group.add(s, cap);
    }
    this.group.add(cyl(1.6, 2.2, 28, M(0xe9d6c8, 0.8), -46, 14, -48, 14), cyl(1.7, 1.7, 1.2, M(PAL.red, 0.6), -46, 28.4, -48, 14));
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group(); const m = M(0xffffff, 1);
      for (let j = 0; j < 5; j++) c.add(sph(rnd(5, 9), m, j * 7 - 14, rnd(0, 3), rnd(-3, 3), 10));
      c.position.set(rnd(-250, 250), rnd(70, 110), rnd(-250, 100)); c.children.forEach((o) => { o.castShadow = false; }); this.group.add(c); this.clouds.push(c);
    }
  }

  // ---------- Пол ----------
  private buildFloor() {
    const S = 32;
    const tex = canvasTex(72 * S, 44 * S, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#b8c0c7'); gr.addColorStop(1, '#aab3bb'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '120,130,140'},${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 14, 2 + Math.random() * 10); }
      c.strokeStyle = 'rgba(120,132,144,0.28)'; c.lineWidth = 2;
      for (let x = 0; x <= 72; x += 4) { c.beginPath(); c.moveTo(x * S, 0); c.lineTo(x * S, h); c.stroke(); }
      for (let z = 0; z <= 44; z += 4) { c.beginPath(); c.moveTo(0, z * S); c.lineTo(w, z * S); c.stroke(); }
      const P = (x: number, z: number) => [(x + 36) * S, (z + 22) * S];
      // тонировка зон
      const tints: Record<string, string> = { A: 'rgba(255,255,255,0.0)', B: 'rgba(108,201,232,0.10)', C: 'rgba(143,217,168,0.12)', D: 'rgba(255,154,77,0.09)' };
      for (const z of ZONES) { const [px, pz] = P(z.x0, z.z0); c.fillStyle = tints[z.id]; c.fillRect(px, pz, (z.x1 - z.x0) * S, (z.z1 - z.z0) * S); }
      // пешеходные дорожки по периметру
      const lane = (x0: number, z0: number, x1: number, z1: number) => { const [ax, az] = P(x0, z0); c.fillStyle = 'rgba(122,204,150,0.55)'; c.fillRect(ax, az, (x1 - x0) * S, (z1 - z0) * S); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 4; c.strokeRect(ax + 2, az + 2, (x1 - x0) * S - 4, (z1 - z0) * S - 4); };
      lane(30.4, -20, 32, 20); lane(-30.4 - 1.6, -20, -30.4, -13); lane(-32, 13, -30.4, 20); lane(-30, 20.2, 30.2, 21.6); lane(-30, -21.6, 30.2, -20.2);
      // зебры
      for (const [zx, zz] of [[-15, 12.2], [15, -12.8], [0, 12.2]]) { for (let i = 0; i < 7; i++) { const [ax, az] = P(zx - 1.5 + i * 0.5, zz); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(ax, az, 14, 0.6 * S); } }
      // зебра-полосы границ зон
      const hazard = (x0: number, z0: number, x1: number, z1: number) => {
        const [ax, az] = P(x0, z0); const ww = (x1 - x0) * S, hh = (z1 - z0) * S;
        c.save(); c.beginPath(); c.rect(ax, az, ww, hh); c.clip(); c.fillStyle = '#ffd25e'; c.fillRect(ax, az, ww, hh); c.fillStyle = '#3a4046';
        for (let k = -60; k < 200; k++) { c.beginPath(); c.moveTo(ax + k * 18, az); c.lineTo(ax + k * 18 + 9, az); c.lineTo(ax + k * 18 + 9 - hh, az + hh); c.lineTo(ax + k * 18 - hh, az + hh); c.fill(); }
        c.restore();
      };
      hazard(-0.1, -12, 0.1, 12); hazard(-30, -12.1, 30, -11.9); hazard(-30, 11.9, 30, 12.1);
      hazard(-30.15, -12, -29.85, 12);
      // Док погрузки
      const [dx, dz] = P(-36, -12); c.fillStyle = 'rgba(255,210,94,0.18)'; c.fillRect(dx, dz, 6 * S, 24 * S);
      c.strokeStyle = '#ffd25e'; c.lineWidth = 6; c.setLineDash([40, 24]); c.strokeRect(dx + 20, dz + 20, 6 * S - 40, 24 * S - 40); c.setLineDash([]);
      c.fillStyle = 'rgba(70,80,90,0.55)'; c.font = '800 70px system-ui'; c.textAlign = 'center';
      c.save(); c.translate((-33 + 36) * S, 22 * S); c.rotate(-Math.PI / 2); c.fillText('ДОК · ПОГРУЗКА', 0, 20); c.restore();
      // подписи зон
      c.font = '800 120px system-ui'; c.fillStyle = 'rgba(90,100,112,0.16)';
      for (const z of ZONES) { const [px, pz] = P((z.x0 + z.x1) / 2, z.z0 + 2.5); c.fillText(z.name.split(' · ')[0], px, pz + 40); }
      // стрелки на проходе
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (let x = -28; x < 30; x += 6) { const [ax, az] = P(x, 21); c.beginPath(); c.moveTo(ax, az - 14); c.lineTo(ax + 28, az); c.lineTo(ax, az + 14); c.fill(); }
    });
    tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(72, 44), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.45 }));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; this.group.add(f);
    // Сетка для режима строительства
    const GS = 16; const cv = document.createElement('canvas'); cv.width = 72 * GS; cv.height = 44 * GS; this.gridCtx = cv.getContext('2d')!;
    this.gridTex = new THREE.CanvasTexture(cv); this.gridTex.colorSpace = THREE.SRGBColorSpace;
    this.gridMesh = new THREE.Mesh(new THREE.PlaneGeometry(72, 44), new THREE.MeshBasicMaterial({ map: this.gridTex, transparent: true, depthWrite: false, toneMapped: false }));
    this.gridMesh.rotation.x = -Math.PI / 2; this.gridMesh.position.y = 0.025; this.gridMesh.visible = false; this.group.add(this.gridMesh);
  }
  refreshGrid(unlocked: Set<ZoneId>) {
    const c = this.gridCtx, GS = 16; c.clearRect(0, 0, 72 * GS, 44 * GS);
    for (const z of ZONES) {
      const px = (z.x0 + 36) * GS, pz = (z.z0 + 22) * GS, w = (z.x1 - z.x0) * GS, h = (z.z1 - z.z0) * GS;
      if (unlocked.has(z.id)) {
        c.strokeStyle = 'rgba(255,255,255,0.38)'; c.lineWidth = 1; c.beginPath();
        for (let x = 0; x <= z.x1 - z.x0; x++) { c.moveTo(px + x * GS + 0.5, pz); c.lineTo(px + x * GS + 0.5, pz + h); }
        for (let y = 0; y <= z.z1 - z.z0; y++) { c.moveTo(px, pz + y * GS + 0.5); c.lineTo(px + w, pz + y * GS + 0.5); }
        c.stroke();
      } else { c.fillStyle = 'rgba(255,107,107,0.22)'; c.fillRect(px, pz, w, h); }
    }
    this.gridTex.needsUpdate = true;
  }

  // ---------- Оболочка здания ----------
  private wallBox(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat: THREE.Material, col = true) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); b.castShadow = true; b.receiveShadow = true; this.group.add(b);
    if (col) this.colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, bottom: y0, top: y1 });
  }
  private buildShell() {
    const lowM = M(0xe7ebee, 0.85), upM = M(0xf3f5f6, 0.85), pillar = M(0xffffff, 0.7), stripe = M(PAL.teal, 0.6);
    const { x0, x1, z0, z1, h } = HALL; const T = 0.5;
    // Северная / южная / восточная стены
    const longWall = (z: number, sgn: number) => {
      this.wallBox(x0 - T, x1 + T, z, z + sgn * T, 0, 3.4, lowM); this.wallBox(x0 - T, x1 + T, z, z + sgn * T, 8.8, h, upM, false);
      this.wallBox(x0 - T, x1 + T, z + sgn * 0.02, z + sgn * (T - 0.02), 3.4, 3.6, stripe, false);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 5.4), glass(0xb8e3f5, 0.14)); gl.position.set(0, 6.1, z + sgn * T / 2); gl.material.side = THREE.DoubleSide; this.group.add(gl);
      this.colliders.push({ minX: x0 - T, maxX: x1 + T, minZ: Math.min(z, z + sgn * T), maxZ: Math.max(z, z + sgn * T), bottom: 0, top: h });
    };
    longWall(z0, -1); longWall(z1, 1);
    this.wallBox(x1, x1 + T, z0, z1, 0, 3.4, lowM); this.wallBox(x1, x1 + T, z0, z1, 8.8, h, upM, false);
    const egl = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, 5.4), glass(0xb8e3f5, 0.14)); egl.rotation.y = Math.PI / 2; egl.position.set(x1 + T / 2, 6.1, 0); egl.material.side = THREE.DoubleSide; this.group.add(egl);
    // Западная стена с воротами
    const gz = [-8, 0, 8]; const segs: [number, number][] = [[z0 - T, -10.5], [-5.5, -2.5], [2.5, 5.5], [10.5, z1 + T]];
    for (const [a, b] of segs) this.wallBox(x0 - T, x0, a, b, 0, h, lowM);
    for (const z of gz) this.wallBox(x0 - T, x0, z - 2.5, z + 2.5, 5.2, h, upM, false);
    // Колонны и переплёты
    const pil = new Inst(UBOX, pillar, 80, true); const band = new Inst(UBOX, M(PAL.yellow, 0.6), 80, false);
    for (let x = x0 + 6; x < x1; x += 6) { for (const z of [z0 + 0.15, z1 - 0.15]) { pil.add(x, 6.1, z, 0.55, 5.4, 0.3); } }
    for (let z = z0 + 5.5; z < z1; z += 5.5) pil.add(x1 - 0.15, 6.1, z, 0.3, 5.4, 0.55);
    // силовые колонны
    for (let x = x0 + 6; x < x1; x += 6) for (const z of [z0 + 0.45, z1 - 0.45]) {
      pil.add(x, 5.5, z, 0.9, 11, 0.9); band.add(x, 0.55, z, 0.96, 1.1, 0.96);
      this.colliders.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45, bottom: 0, top: h });
    }
    for (let z = z0 + 5.5; z < z1 - 1; z += 5.5) {
      pil.add(x1 - 0.45, 5.5, z, 0.9, 11, 0.9); band.add(x1 - 0.45, 0.55, z, 0.96, 1.1, 0.96);
      this.colliders.push({ minX: x1 - 0.9, maxX: x1, minZ: z - 0.45, maxZ: z + 0.45, bottom: 0, top: h });
    }
    for (const z of [-11, 11, -16.5, 16.5]) { pil.add(x0 + 0.45, 5.5, z, 0.9, 11, 0.9); band.add(x0 + 0.45, 0.55, z, 0.96, 1.1, 0.96); this.colliders.push({ minX: x0, maxX: x0 + 0.9, minZ: z - 0.45, maxZ: z + 0.45, bottom: 0, top: h }); }
    this.group.add(pil.done(), band.done());
    // Горизонтальные импосты окон
    const im = new Inst(UBOX, M(0xdfe5ea, 0.6), 12, false);
    im.add(0, 6.1, z0 + 0.1, x1 - x0, 0.14, 0.14); im.add(0, 6.1, z1 - 0.1, x1 - x0, 0.14, 0.14); im.add(x1 - 0.1, 6.1, 0, 0.14, 0.14, z1 - z0);
    this.group.add(im.done());
    // Внешние колл. стены нет — края цеха закрыты
  }

  private buildCeiling() {
    const { x0, x1, z0, z1, h } = HALL;
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 1, z1 - z0 + 1), M(0xe9eef1, 0.9)); roof.rotation.x = Math.PI / 2; roof.position.y = h; roof.receiveShadow = true; this.group.add(roof);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2, z1 - z0 + 2), M(0xcfd6db, 0.9)); outer.rotation.x = -Math.PI / 2; outer.position.y = h + 0.1; this.group.add(outer);
    const chord = new Inst(UBOX, M(0xb9c3cc, 0.5, 0.4), 60); const diag = new Inst(UBOX, M(PAL.orange, 0.55, 0.2), 500);
    const L = z1 - z0 - 1;
    for (let x = -33; x <= 33; x += 6) {
      chord.add(x, 10.55, 0, 0.28, 0.25, L); chord.add(x, 9.35, 0, 0.28, 0.25, L);
      const n = 16, sl = L / n;
      for (let i = 0; i < n; i++) { const zc = -L / 2 + sl * (i + 0.5); const len = Math.hypot(sl, 1.2); const ang = Math.atan2(1.2, sl) * (i % 2 ? 1 : -1); diag.add(x, 9.95, zc, 0.16, 0.16, len, 0, undefined, ang, 0); }
    }
    for (let z = -20; z <= 20; z += 8) chord.add(0, 10.75, z, x1 - x0, 0.2, 0.2);
    this.group.add(chord.done(), diag.done());
    // Окна в потолке
    const sky = new Inst(UBOX, new THREE.MeshBasicMaterial({ color: 0xeaf6ff, toneMapped: false }), 40, false);
    for (let x = -30; x <= 30; x += 12) for (const z of [-14, 0, 14]) sky.add(x, h - 0.05, z, 5, 0.1, 1.4);
    this.group.add(sky.done());
    // Светильники
    const shade = new Inst(new THREE.CylinderGeometry(0.2, 0.75, 0.4, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0f3f5, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }), 80);
    const bulb = new Inst(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dc, toneMapped: false }), 80, false);
    const cord = new Inst(UBOX, M(PAL.dark, 0.6), 80, false);
    for (let x = -30; x <= 30; x += 7.5) for (let z = -18; z <= 18; z += 6) { shade.add(x, 8.6, z); bulb.add(x, 8.42, z); cord.add(x, 9.4, z, 0.04, 1.9, 0.04); }
    this.group.add(shade.done(), bulb.done(), cord.done());
    // Кабельные лотки
    const tray = new Inst(UBOX, metal(PAL.grey, 0.5), 6); const cab = new Inst(UCYL, M(PAL.black, 0.6), 30, false);
    for (const z of [-17, 17, 0]) {
      tray.add(0, 9.0, z, 66, 0.1, 0.7);
      for (let i = 0; i < 4; i++) cab.add(0, 9.1, z - 0.22 + i * 0.15, 0.04, 66, 0.04, 0, [0xff6b6b, 0x5aa9e6, 0x2b3036, 0xffd25e][i], 0, Math.PI / 2);
    }
    this.group.add(tray.done(), cab.done());
    // Спуски кабелей с коробками
    for (const [x, z] of [[-20, -17], [8, 17], [24, -17], [-12, 17]]) {
      this.group.add(cyl(0.05, 0.05, 3.2, M(PAL.black, 0.6), x, 7.3, z, 6), box(0.5, 0.4, 0.3, M(PAL.light, 0.5), x, 5.5, z, 0.05));
    }
  }

  private buildPipes() {
    const { x0, x1, z0, z1 } = HALL;
    const defs: [number, number, number][] = [[6.9, 0.2, PAL.teal], [7.45, 0.13, PAL.orange], [7.95, 0.16, PAL.yellow]];
    const brk = new Inst(UBOX, metal(PAL.dark, 0.5), 80, false);
    const couplers = new Inst(new THREE.CylinderGeometry(1, 1, 1, 16), metal(0xc3cbd0, 0.38), 240, false);
    for (const [y, r, c] of defs) {
      const p = cyl(r, r, x1 - x0 - 1, M(c, 0.4, 0.3), 0, y, z0 + 0.55, 14); p.rotation.z = Math.PI / 2; this.group.add(p);
      const q = cyl(r, r, x1 - x0 - 1, M(c, 0.4, 0.3), 0, y - 0.1, z1 - 0.6, 14); q.rotation.z = Math.PI / 2; this.group.add(q);
      const e = cyl(r, r, z1 - z0 - 1, M(c, 0.4, 0.3), x1 - 0.7, y + 0.1, 0, 14); e.rotation.x = Math.PI / 2; this.group.add(e);
      // Repeated bolted couplings break up the long pipe runs and make the
      // overhead utility network feel assembled and serviceable.
      for (let x = -30; x <= 30; x += 10) {
        couplers.add(x, y, z0 + 0.55, r * 1.52, 0.1, r * 1.52, 0, undefined, 0, Math.PI / 2);
        couplers.add(x, y - 0.1, z1 - 0.6, r * 1.52, 0.1, r * 1.52, 0, undefined, 0, Math.PI / 2);
      }
    }
    for (let x = x0 + 3; x < x1; x += 4) { brk.add(x, 7.4, z0 + 0.4, 0.12, 1.6, 0.3); brk.add(x, 7.3, z1 - 0.45, 0.12, 1.6, 0.3); }
    this.group.add(brk.done(), couplers.done());
    for (let x = x0 + 8; x < x1; x += 14) { // вентили
      this.group.add(sph(0.26, M(PAL.red, 0.5), x, 6.9, z0 + 0.55, 10), tor(0.22, 0.04, M(PAL.red, 0.5), x, 7.25, z0 + 0.55, 14));
    }
    // Вентиляционный короб
    const duct = box(66, 0.9, 1.1, metal(0xdde5ec, 0.4), 0, 8.1, -9, 0.1); this.group.add(duct);
    const duct2 = box(66, 0.9, 1.1, metal(0xdde5ec, 0.4), 0, 8.1, 9, 0.1); this.group.add(duct2);
    for (let x = -30; x <= 30; x += 10) for (const z of [-9, 9]) { this.group.add(cyl(0.45, 0.45, 0.9, metal(0xdde5ec, 0.4), x, 7.35, z, 16)); this.group.add(cyl(0.6, 0.6, 0.05, M(PAL.white, 0.5), x, 6.9, z, 16)); }
    // Вентиляторы на стене
    for (const x of [-24, -8, 8, 24]) for (const z of [z0 + 0.3, z1 - 0.3]) {
      const f = new THREE.Group(); f.position.set(x, 9.9, z);
      f.add(tor(0.9, 0.08, M(PAL.grey, 0.5, 0.4), 0, 0, 0, 24));
      const rot = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = box(0.12, 0.8, 0.04, M(PAL.light, 0.5), 0, 0.4, 0, 0.01); const s = new THREE.Group(); s.rotation.z = (i * Math.PI) / 2; s.add(b); rot.add(s); }
      rot.add(cyl(0.12, 0.12, 0.1, M(PAL.dark, 0.5), 0, 0, 0, 10).rotateX(Math.PI / 2)); f.add(rot); rot.name = 'rot'; this.group.add(f); this.fans.push(f);
    }
  }

  // ---------- Док ----------
  private rack(x: number, z: number, ry = 0) {
    const g = new THREE.Group(); const fr = M(0x5aa9e6, 0.5, 0.2), sh = M(PAL.orange, 0.5, 0.2);
    for (const dx of [-1.4, 1.4]) for (const dz of [-0.5, 0.5]) g.add(box(0.1, 3.4, 0.1, fr, dx, 1.7, dz, 0.02));
    const cart = [0xd9a066, 0xe8c08a, 0xc99356, 0xf0d9b5, 0x8fd9a8, 0x6cc9e8];
    for (let i = 0; i < 3; i++) {
      g.add(box(2.9, 0.08, 1.1, sh, 0, 0.35 + i * 1.1, 0, 0.02));
      for (let j = 0; j < 3; j++) if (Math.random() > 0.2) g.add(box(0.8, 0.5 + Math.random() * 0.2, 0.8, M(pick(cart), 0.7), -0.95 + j * 0.95, 0.64 + i * 1.1, 0, 0.05));
    }
    g.position.set(x, 0, z); g.rotation.y = ry; this.group.add(g);
    const w = ry === 0 ? [1.55, 0.6] : [0.6, 1.55];
    this.colliders.push({ minX: x - w[0], maxX: x + w[0], minZ: z - w[1], maxZ: z + w[1], bottom: 0, top: 3.4 });
  }
  private buildDock() {
    const { x0 } = HALL;
    // Ворота
    const slat = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#e4e9ee'; c.fillRect(0, 0, w, h); for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#d3dae1' : '#e9eef2'; c.fillRect(0, i * 20, w, 18); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, i * 20 + 18, w, 2); } c.fillStyle = '#ffd25e'; c.fillRect(0, 0, w, 14); });
    [-8, 0, 8].forEach((z, idx) => {
      const gg = new THREE.Group(); gg.position.set(x0 - 0.35, 0, z);
      const panel = box(0.12, 5.2, 4.9, new THREE.MeshStandardMaterial({ map: slat, roughness: 0.5, metalness: 0.3 }), 0, 2.6, 0, 0.02); gg.add(panel);
      this.group.add(gg); this.gates.push({ group: gg, open: 0, target: 0, h: 5.0 });
      this.group.add(box(0.5, 5.3, 0.3, M(PAL.yellow, 0.55), x0 + 0.1, 2.65, z - 2.65, 0.04), box(0.5, 5.3, 0.3, M(PAL.yellow, 0.55), x0 + 0.1, 2.65, z + 2.65, 0.04), box(0.5, 0.35, 5.6, M(PAL.yellow, 0.55), x0 + 0.1, 5.35, z, 0.04));
      const lamp = glow(0xff9a4d, 1.6); this.group.add(sph(0.18, lamp, x0 + 0.5, 5.9, z, 10));
      const bx = new THREE.Box3(new THREE.Vector3(x0 - 1, 0, z - 2.6), new THREE.Vector3(x0 + 1.2, 5.4, z + 2.6));
      this.interactables.push({
        id: `gate${idx}`, box: bx, name: () => 'Ворота погрузки', prompt: () => (this.gates[idx].target ? 'Нажмите E, чтобы закрыть ворота' : 'Нажмите E, чтобы открыть ворота'),
        use: (g) => { this.gates[idx].target = this.gates[idx].target ? 0 : 1; g.audio.door(); g.stats.doors++; },
      });
      const stop = box(0.4, 0.5, 4.6, M(PAL.black, 0.7), x0 + 0.5, 0.25, z, 0.05); this.group.add(stop);
    });
    // Грузовики снаружи
    for (const z of [-8, 8]) {
      const t = new THREE.Group(); t.position.set(x0 - 11, 0, z);
      t.add(box(10.5, 3.2, 2.7, M(0xf4f6f8, 0.6), -0.2, 2.6, 0, 0.1), box(10.6, 0.5, 2.75, M(PAL.orange, 0.6), -0.2, 1.4, 0, 0.05), box(2.0, 2.4, 2.5, M(0x6cc9e8, 0.5), 6.4, 1.9, 0, 0.15), box(0.1, 1.0, 2.1, glass(0xcfeaff, 0.6), 7.42, 2.4, 0, 0.02));
      for (const dx of [-3.8, -2.5, 6.1]) for (const dz of [-1.35, 1.35]) { const w = cyl(0.6, 0.6, 0.4, M(PAL.black, 0.8), dx, 0.6, dz, 14); w.rotation.x = Math.PI / 2; t.add(w); }
      t.position.x = x0 - 8; t.rotation.y = Math.PI; this.group.add(t);
    }
    // Стеллажи
    for (const z of [-20.2, -17, -13.8]) this.rack(x0 + 1.6, z, Math.PI / 2);
    for (const z of [20.2, 17, 13.8]) this.rack(x0 + 1.6, z, Math.PI / 2);
    for (const z of [-20.2, -17]) this.rack(x0 + 4.6, z, Math.PI / 2);
    for (const z of [20.2, 17]) this.rack(x0 + 4.6, z, Math.PI / 2);
    // Паллеты
    const pal = new Inst(UBOX, M(0xc99356, 0.8), 30), carton = new Inst(UBOX, M(0xffffff, 0.7), 120);
    const cs = [0xd9a066, 0x6cc9e8, 0xffd25e, 0x8fd9a8, 0xf0d9b5];
    for (const [x, z] of [[-33, -5.2], [-33, -3.4], [-33, 6.3], [-33, 8.3], [-34.4, 11.5], [-34.4, -11.5]]) {
      pal.add(x, 0.08, z, 1.2, 0.16, 1.0);
      const lv = 2 + Math.floor(Math.random() * 2);
      for (let l = 0; l < lv; l++) for (let a = 0; a < 2; a++) carton.add(x - 0.25 + a * 0.5, 0.45 + l * 0.5, z, 0.46, 0.46, 0.9, 0, pick(cs));
      this.colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.5, maxZ: z + 0.5, bottom: 0, top: 1.5 });
    }
    this.group.add(pal.done(), carton.done());
    // Терминал склада
    const desk = new THREE.Group(); desk.position.set(-34.7, 0, 3.5);
    desk.add(box(0.9, 1.0, 2.2, M(PAL.light, 0.5), 0, 0.5, 0, 0.06));
    const scr = glow(0x6cc9e8, 0.9); const sc = box(0.06, 0.6, 1.2, scr, 0.2, 1.4, 0, 0.02); sc.rotation.z = 0.15; desk.add(sc);
    desk.add(box(0.08, 0.25, 0.08, metal(PAL.grey), 0.3, 1.1, 0, 0.01), signMesh('СКЛАД', 1.8, 0.5, '#ff9a4d', '#ffffff')); (desk.children[desk.children.length - 1] as THREE.Mesh).position.set(0.3, 2.5, 0); (desk.children[desk.children.length - 1] as THREE.Mesh).rotation.y = Math.PI / 2;
    this.group.add(desk); this.colliders.push({ minX: -35.2, maxX: -34.2, minZ: 2.4, maxZ: 4.6, bottom: 0, top: 1.0 });
    this.interactables.push({
      id: 'warehouse', box: new THREE.Box3(new THREE.Vector3(-35.4, 0, 2.2), new THREE.Vector3(-33.8, 2.0, 4.8)), name: () => 'Терминал склада', prompt: () => 'Нажмите E, чтобы открыть склад',
      use: (g) => g.openTablet('warehouse'),
    });
    // Погрузчик
    const fl = new THREE.Group();
    fl.add(box(1.0, 0.7, 1.9, M(PAL.orange, 0.5), 0, 0.7, 0, 0.1), box(1.0, 0.5, 0.8, M(PAL.dark, 0.6), 0, 1.1, -0.7, 0.1), box(0.08, 2.2, 0.08, metal(PAL.grey), -0.3, 1.5, 1.0, 0.01), box(0.08, 2.2, 0.08, metal(PAL.grey), 0.3, 1.5, 1.0, 0.01));
    fl.add(box(0.8, 0.06, 0.9, metal(PAL.grey), 0, 0.25, 1.4, 0.01), box(0.06, 1.2, 0.06, metal(PAL.grey), -0.4, 1.7, 0.1, 0.01), box(0.06, 1.2, 0.06, metal(PAL.grey), 0.4, 1.7, 0.1, 0.01), box(1.0, 0.06, 1.2, metal(PAL.grey), 0, 2.3, 0.0, 0.01));
    fl.add(sph(0.13, glow(0xffd25e, 2), 0, 2.45, 0.1, 10));
    for (const [wx, wz] of [[-0.55, 0.6], [0.55, 0.6], [-0.55, -0.6], [0.55, -0.6]]) { const w = cyl(0.3, 0.3, 0.2, M(PAL.black, 0.8), wx, 0.3, wz, 12); w.rotation.z = Math.PI / 2; fl.add(w); }
    fl.position.set(-31.6, 0, -18); this.forklift = fl; this.group.add(fl);
    // Столбики разделения
    const bol = new Inst(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 10), M(PAL.yellow, 0.5), 20);
    for (let z = -12; z <= 12; z += 2) bol.add(-30.4, 0.45, z);
    this.group.add(bol.done());
    // Знаки
    const s1 = signMesh('ДОК ПОГРУЗКИ', 5, 1.2, '#ffd25e', '#2b3036', 'Приём сырья · Отгрузка'); s1.position.set(x0 + 0.3, 6.4, 0); s1.rotation.y = Math.PI / 2; this.group.add(s1);
  }

  // ---------- Платформа ----------
  private buildPlatform() {
    const PL = 3.4; const g = this.group;
    g.add(box(6, 0.4, 12, M(0xdfe5ea, 0.5), 33, PL - 0.2, 0, 0.04));
    const plateStripe = box(5.8, 0.02, 0.3, M(PAL.yellow, 0.6), 33, PL + 0.01, 5.7, 0.005); g.add(plateStripe);
    for (const [x, z] of [[30.3, -5.7], [30.3, 5.7], [35.7, -5.7], [35.7, 5.7]]) g.add(box(0.4, PL, 0.4, M(PAL.light, 0.5), x, PL / 2, z, 0.05));
    this.colliders.push({ minX: 30, maxX: 36, minZ: -6, maxZ: 6, bottom: PL - 0.4, top: PL });
    this.ramps.push({ minX: 31, maxX: 33, minZ: 6, maxZ: 14, hMinZ: PL, hMaxZ: 0.1 });
    const stairs = new Inst(UBOX, M(0xdfe5ea, 0.55), 40);
    const N = 17; for (let i = 0; i < N; i++) { const top = (PL * (i + 1)) / N; stairs.add(32, top / 2, 14 - (i + 0.5) * (8 / N), 2, top, 8 / N + 0.02); }
    g.add(stairs.done());
    const railM = M(PAL.yellow, 0.5);
    // Перила платформы
    const post = new Inst(UBOX, railM, 60);
    const rail = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0); const n = Math.max(2, Math.round(len / 1.2));
      for (let i = 0; i <= n; i++) post.add(x0 + ((x1 - x0) * i) / n, PL + 0.55, z0 + ((z1 - z0) * i) / n, 0.07, 1.1, 0.07);
      const r = box(Math.abs(x1 - x0) || 0.07, 0.07, Math.abs(z1 - z0) || 0.07, railM, (x0 + x1) / 2, PL + 1.05, (z0 + z1) / 2, 0.02); g.add(r);
      const r2 = box(Math.abs(x1 - x0) || 0.05, 0.05, Math.abs(z1 - z0) || 0.05, railM, (x0 + x1) / 2, PL + 0.55, (z0 + z1) / 2, 0.02); g.add(r2);
    };
    rail(30.1, -6, 30.1, 6); rail(30.1, -6, 36, -6); rail(30.1, 6, 31, 6); rail(33, 6, 36, 6);
    this.colliders.push({ minX: 30, maxX: 30.2, minZ: -6, maxZ: 6, bottom: PL, top: PL + 1.2 }, { minX: 30, maxX: 36, minZ: -6.1, maxZ: -5.9, bottom: PL, top: PL + 1.2 },
      { minX: 30, maxX: 31, minZ: 5.9, maxZ: 6.1, bottom: PL, top: PL + 1.2 }, { minX: 33, maxX: 36, minZ: 5.9, maxZ: 6.1, bottom: PL, top: PL + 1.2 },
      { minX: 30.8, maxX: 31, minZ: 6, maxZ: 14, bottom: 0, top: 6 }, { minX: 33, maxX: 33.2, minZ: 6, maxZ: 14, bottom: 0, top: 6 });
    // Перила лестницы
    for (const x of [30.9, 33.1]) {
      const len = Math.hypot(8, PL); const r = box(0.07, 0.07, len, railM, x, PL / 2 + 1.0, 10, 0.02); r.rotation.x = Math.atan2(PL, 8); g.add(r);
      for (let i = 0; i <= 8; i++) post.add(x, (PL * (1 - i / 8)) + 0.5 * 1 - 0.0, 6 + i, 0.07, 1.0, 0.07);
    }
    g.add(post.done());
    // Диспетчерский пульт
    g.add(box(0.9, 1.0, 4, M(PAL.light, 0.5), 35.2, PL + 0.5, 0, 0.06));
    const scrs = [glow(0x6cc9e8, 0.9), glow(0x8fd9a8, 0.9), glow(0xffd25e, 0.9)];
    [-1.2, 0, 1.2].forEach((z, i) => { const s = box(0.06, 0.6, 1.0, scrs[i], 35.3, PL + 1.5, z, 0.02); s.rotation.y = 0.2 * (1 - i); g.add(s); g.add(box(0.1, 0.3, 0.1, metal(PAL.grey), 35.4, PL + 1.15, z, 0.01)); });
    g.add(box(0.6, 0.1, 0.6, M(PAL.dark, 0.6), 34, PL + 0.5, 0, 0.03), cyl(0.05, 0.05, 0.5, metal(PAL.grey), 34, PL + 0.25, 0, 8), box(0.1, 0.8, 0.6, M(PAL.dark, 0.6), 34.3, PL + 1.0, 0, 0.04));
    g.add(sph(0.35, M(0x8fd9a8, 0.8), 35.3, PL + 0.35, 4.8, 10), cyl(0.3, 0.2, 0.4, M(PAL.orange, 0.6), 35.3, PL + 0.2, 4.8, 12));
    const sign = signMesh('ДИСПЕТЧЕРСКАЯ', 3.2, 0.8, '#6cc9e8', '#ffffff'); sign.position.set(30.15, PL + 2.8, 0); sign.rotation.y = Math.PI / 2; g.add(sign);
    this.colliders.push({ minX: 34.7, maxX: 35.7, minZ: -2, maxZ: 2, bottom: PL, top: PL + 1.0 });
    this.interactables.push({
      id: 'terminal', box: new THREE.Box3(new THREE.Vector3(34, PL, -2.2), new THREE.Vector3(35.8, PL + 2, 2.2)), name: () => 'Диспетчерский терминал', prompt: () => 'Нажмите E, чтобы открыть планшет управления',
      use: (g2) => g2.openTablet('overview'),
    });
  }

  // ---------- Прочие детали ----------
  private buildProps() {
    const { z1, z0 } = HALL;
    // Электрощиты на южной и северной стенах
    const led = new Inst(UBOX, new THREE.MeshBasicMaterial({ color: 0x6fe0a0, toneMapped: false }), 80, false);
    for (const [zw, dir] of [[z1, -1], [z0, 1]] as [number, number][]) for (let x = -27; x <= 27; x += 9) {
      if (Math.abs(x) < 1 && dir === 1) continue;
      const z = zw + dir * 0.4;
      this.group.add(box(1.5, 2.1, 0.45, M(0xb7c2cb, 0.5, 0.3), x, 1.4, z, 0.05), box(1.3, 1.9, 0.04, M(0xc9d3da, 0.5, 0.3), x, 1.4, z + dir * 0.23, 0.02), box(0.5, 0.4, 0.02, M(PAL.yellow, 0.5), x, 2.0, z + dir * 0.26, 0.01));
      for (let i = 0; i < 4; i++) led.add(x - 0.4 + i * 0.27, 1.0, z + dir * 0.26, 0.08, 0.08, 0.03);
      this.group.add(cyl(0.06, 0.06, 7, M(PAL.grey, 0.5, 0.4), x + 0.5, 6.5, z, 8));
      this.colliders.push({ minX: x - 0.75, maxX: x + 0.75, minZ: z - 0.25 - (dir > 0 ? 0 : 0.0), maxZ: z + 0.25, bottom: 0, top: 2.5 });
    }
    this.group.add(led.done());
    // Двери (южная стена)
    [-14, 14].forEach((x, i) => {
      const dg = new THREE.Group(); dg.position.set(x, 0, z1 - 0.02);
      dg.add(box(2.6, 3.0, 0.2, M(0xf0f3f5, 0.6), 0, 1.5, 0, 0.03));
      const leaf = new THREE.Group(); leaf.add(box(1.2, 2.7, 0.12, M(PAL.teal, 0.5), 0, 1.4, -0.05, 0.03), box(0.5, 0.8, 0.02, glass(0xcfeaff, 0.5), 0, 2.0, -0.12, 0.01), box(0.05, 0.3, 0.12, metal(PAL.grey), 0.4, 1.2, -0.12, 0.01)); leaf.position.x = -0.6; dg.add(leaf);
      this.group.add(dg);
      const s = signMesh('ВЫХОД', 1.6, 0.5, '#2fbf71', '#ffffff'); s.position.set(x, 3.5, z1 - 0.3); s.rotation.y = Math.PI; this.group.add(s);
      let open = 0; let target = 0; const doorState = { open: 0 };
      this.interactables.push({
        id: `door${i}`, box: new THREE.Box3(new THREE.Vector3(x - 1.4, 0, z1 - 1.5), new THREE.Vector3(x + 1.4, 3.2, z1 + 0.3)), name: () => 'Служебная дверь', prompt: () => (target ? 'Нажмите E, чтобы закрыть дверь' : 'Нажмите E, чтобы открыть дверь'),
        use: (g2) => { target = target ? 0 : 1; g2.audio.door(); g2.stats.doors++; },
      });
      this.doorAnims.push((dt) => { open += (target - open) * Math.min(1, dt * 4); doorState.open = open; leaf.position.x = -0.6 + open * -0.0; leaf.rotation.y = -open * 1.4; });
    });
    // Знаки по залу
    const signs: [string, string, string, string, number, number, number, number, string?][] = [
      ['ЦЕХ А · ОСНОВНОЙ', '#ffffff', '#2b3036', '', -15, 7.3, -2.5, 0, 'Токарные · Прессы · Печи'],
      ['ЦЕХ Б · СБОРОЧНЫЙ', '#ffffff', '#2b3036', '', 15, 7.3, -2.5, 0, 'Роботы · Упаковка'],
      ['ЦЕХ В · СЕВЕР', '#ffffff', '#2b3036', '', 0, 7.3, -15.5, 0, 'Резка · Печать'],
      ['ЦЕХ Г · ЮГ', '#ffffff', '#2b3036', '', 0, 7.3, 15.5, 0, 'Сортировка · Склад'],
    ];
    for (const [t, bg, fg, , x, y, z, ry, sub] of signs) {
      const s = signMesh(t, 6, 1.4, bg, fg, sub); s.position.set(x, y, z); s.rotation.y = ry; this.group.add(s);
      this.group.add(cyl(0.025, 0.025, 2.0, M(PAL.dark, 0.6), x - 2.6, y + 1.7, z, 6), cyl(0.025, 0.025, 2.0, M(PAL.dark, 0.6), x + 2.6, y + 1.7, z, 6));
    }
    const warn = [['КАСКИ ОБЯЗАТЕЛЬНЫ', '#ffd25e', '#2b3036'], ['ПРОХОД СВОБОДЕН', '#8fd9a8', '#2b3036'], ['ОСТОРОЖНО: ПОГРУЗЧИК', '#ff9a4d', '#ffffff'], ['ТБ · ЗАЩИТНЫЕ ОЧКИ', '#6cc9e8', '#ffffff']];
    warn.forEach(([t, bg, fg], i) => { const s = signMesh(t, 2.4, 0.7, bg, fg); s.position.set(-24 + i * 16, 2.6, z1 - 0.9); s.rotation.y = Math.PI; this.group.add(s); });
    const s2 = signMesh('MOTIVA FACTORY', 7, 1.6, '#4a525a', '#ffd25e', 'Качество · Скорость · Мотивация'); s2.position.set(0, 4.2, z0 + 0.3); this.group.add(s2);
    // Ограждения у платформы в зале
    const fence = new Inst(UBOX, M(PAL.yellow, 0.5), 30);
    for (let z = 15; z <= 21; z += 2) fence.add(29.2, 0.5, z, 0.08, 1, 0.08);
    this.group.add(fence.done());
    // Урны / контейнеры сбоку
    this.group.add(box(1.2, 0.9, 0.8, M(PAL.green, 0.7), 34.5, 0.45, 18, 0.1), box(1.2, 0.9, 0.8, M(PAL.blue, 0.7), 34.5, 0.45, 19.2, 0.1));
    this.colliders.push({ minX: 33.9, maxX: 35.1, minZ: 17.6, maxZ: 19.6, bottom: 0, top: 0.9 });
  }
  private doorAnims: ((dt: number) => void)[] = [];

  // ---------- Зоны ----------
  private buildZones() {
    const kiosks: Record<string, { x: number; z: number; ry: number; cells: [number, number][] }> = {
      B: { x: -1.7, z: 0, ry: -Math.PI / 2, cells: [[-2, -1], [-2, 0]] },
      C: { x: 0, z: -11.5, ry: 0, cells: [[-1, -12], [0, -12]] },
      D: { x: 0, z: 11.5, ry: Math.PI, cells: [[-1, 11], [0, 11]] },
    };
    for (const z of ZONES) {
      if (z.id === 'A') continue;
      // барьеры
      const gr = new THREE.Group(); const mats: THREE.MeshBasicMaterial[] = []; const cols: Collider[] = [];
      const m = new THREE.MeshBasicMaterial({ color: 0xff9a4d, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }); mats.push(m);
      const inset = 0.15; const rx0 = z.x0 + inset, rx1 = z.x1 - inset, rz0 = z.z0 + inset, rz1 = z.z1 - inset;
      const edge = (ax: number, az: number, bx: number, bz: number) => {
        const len = Math.hypot(bx - ax, bz - az); const p = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.6), m); p.position.set((ax + bx) / 2, 1.3, (az + bz) / 2); p.rotation.y = az === bz ? 0 : Math.PI / 2; gr.add(p);
        const line = box(len, 0.06, 0.06, glow(0xffb36b, 1.5), (ax + bx) / 2, 2.6, (az + bz) / 2, 0.01); if (az !== bz) line.rotation.y = Math.PI / 2; gr.add(line);
        const line2 = box(len, 0.06, 0.06, glow(0xffb36b, 1.0), (ax + bx) / 2, 0.05, (az + bz) / 2, 0.01); if (az !== bz) line2.rotation.y = Math.PI / 2; gr.add(line2);
        for (let i = 0; i <= Math.round(len / 3); i++) { const px = ax + ((bx - ax) * i) / Math.round(len / 3), pz = az + ((bz - az) * i) / Math.round(len / 3); gr.add(cyl(0.1, 0.12, 2.7, M(PAL.dark, 0.5, 0.3), px, 1.35, pz, 8), sph(0.14, glow(0xff9a4d, 1.4), px, 2.75, pz, 8)); }
        cols.push({ minX: Math.min(ax, bx) - 0.12, maxX: Math.max(ax, bx) + 0.12, minZ: Math.min(az, bz) - 0.12, maxZ: Math.max(az, bz) + 0.12, bottom: 0, top: 4 });
      };
      edge(rx0, rz0, rx1, rz0); edge(rx0, rz1, rx1, rz1); edge(rx0, rz0, rx0, rz1); edge(rx1, rz0, rx1, rz1);
      this.group.add(gr); this.colliders.push(...cols); this.barriers.set(z.id, { group: gr, cols, mats });
      // киоск
      const k = kiosks[z.id]; const kg = new THREE.Group(); kg.position.set(k.x, 0, k.z); kg.rotation.y = k.ry;
      kg.add(box(0.9, 1.1, 0.5, M(PAL.light, 0.5), 0, 0.55, 0, 0.07), box(0.7, 0.45, 0.04, glow(0xffb36b, 1.0), 0, 1.15, 0.26, 0.02));
      const sg = signMesh(z.name, 3.6, 0.9, '#ff9a4d', '#ffffff', `Расширение · $${z.cost.toLocaleString('ru-RU')}`); sg.position.set(0, 2.9, 0); kg.add(sg);
      kg.add(cyl(0.03, 0.03, 1.2, M(PAL.dark, 0.6), -1.5, 2.2, 0, 6), cyl(0.03, 0.03, 1.2, M(PAL.dark, 0.6), 1.5, 2.2, 0, 6));
      this.group.add(kg);
      for (const [cx, cz] of k.cells) this.kioskCells.add(cellKey(cx, cz));
      this.colliders.push({ minX: k.x - 0.5, maxX: k.x + 0.5, minZ: k.z - 0.5, maxZ: k.z + 0.5, bottom: 0, top: 1.3 });
      const zid = z.id;
      this.interactables.push({
        id: `kiosk${zid}`, box: new THREE.Box3(new THREE.Vector3(k.x - 0.8, 0, k.z - 0.8), new THREE.Vector3(k.x + 0.8, 2, k.z + 0.8)),
        name: () => `Киоск расширения: ${z.name}`, prompt: () => (this.g.unlockedZones.has(zid) ? 'Зона уже открыта' : `Нажмите E, чтобы открыть зону ($${z.cost.toLocaleString('ru-RU')})`),
        use: (g2) => g2.buyZone(zid),
      });
    }
  }
  unlockZone(id: ZoneId) {
    const b = this.barriers.get(id); if (!b) return;
    b.group.visible = false; for (const c of b.cols) { const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1); }
    this.refreshGrid(this.g.unlockedZones);
  }
  lockAll() {
    for (const [id, b] of this.barriers) {
      b.group.visible = true; for (const c of b.cols) if (!this.colliders.includes(c)) this.colliders.push(c);
      void id;
    }
  }
  zoneAt(cx: number, cz: number): ZoneId | null {
    if (this.kioskCells.has(cellKey(cx, cz))) return null;
    for (const z of ZONES) if (cx >= z.x0 && cx < z.x1 && cz >= z.z0 && cz < z.z1) return z.id;
    return null;
  }

  // ---------- Табло производства ----------
  private buildBoard() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 384; this.boardCtx = cv.getContext('2d')!;
    this.boardTex = new THREE.CanvasTexture(cv); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.75), new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false }));
    m.position.set(-10, 5.1, HALL.z0 + 0.32); this.group.add(m, box(10.4, 4.15, 0.12, M(PAL.dark, 0.5), -10, 5.1, HALL.z0 + 0.25, 0.05));
    const m2 = m.clone(); m2.position.set(-10, 5.1, HALL.z1 - 0.32); m2.rotation.y = Math.PI; this.group.add(m2, box(10.4, 4.15, 0.12, M(PAL.dark, 0.5), -10, 5.1, HALL.z1 - 0.25, 0.05));
  }
  updateBoard(lines: { title: string; value: string; color: string }[], clock: string) {
    const c = this.boardCtx; c.fillStyle = '#20262c'; c.fillRect(0, 0, 1024, 384);
    c.fillStyle = '#ffd25e'; c.font = '800 54px system-ui'; c.textAlign = 'left'; c.fillText('MOTIVA FACTORY · ТАБЛО', 40, 80);
    c.textAlign = 'right'; c.fillStyle = '#6cc9e8'; c.fillText(clock, 984, 80);
    c.strokeStyle = '#3b444c'; c.lineWidth = 3; c.beginPath(); c.moveTo(40, 105); c.lineTo(984, 105); c.stroke();
    lines.forEach((l, i) => { const y = 170 + i * 62; c.textAlign = 'left'; c.fillStyle = '#9aa4ad'; c.font = '600 40px system-ui'; c.fillText(l.title, 40, y); c.textAlign = 'right'; c.fillStyle = l.color; c.font = '800 46px system-ui'; c.fillText(l.value, 984, y); });
    this.boardTex.needsUpdate = true;
  }

  // ---------- Ящики ----------
  spawnCrate(x?: number, z?: number, item?: ItemId, qty?: number) {
    const it = item ?? pick(RAW_IDS); const q = qty ?? Math.round(rnd(10, 25));
    const mesh = crateMesh(); const tag = box(0.4, 0.2, 0.02, M(parseInt(ITEMS[it].color.slice(1), 16), 0.5), 0, 0.4, 0.42, 0.02); mesh.add(tag);
    const px = x ?? rnd(-34.5, -31.4), pz = z ?? pick([rnd(-10, -6.8), rnd(-1.5, 1.5), rnd(-12, -11)]);
    mesh.position.set(px, 0, pz); mesh.rotation.y = rnd(0, Math.PI); this.group.add(mesh);
    const c: Crate = { id: this.crateId++, item: it, qty: q, mesh, held: false, box: new THREE.Box3() };
    this.updateCrateBox(c); this.crates.push(c); return c;
  }
  updateCrateBox(c: Crate) { const p = c.mesh.position; c.box.set(new THREE.Vector3(p.x - 0.5, p.y, p.z - 0.5), new THREE.Vector3(p.x + 0.5, p.y + 0.8, p.z + 0.5)); }
  removeCrate(c: Crate) { this.group.remove(c.mesh); this.crates = this.crates.filter((x) => x !== c); }

  // ---------- Статический блок-битмап для NPC ----------
  private rasterize() {
    for (const c of this.colliders) {
      if (c.bottom > 1.2) continue;
      const x0 = Math.floor(c.minX), x1 = Math.ceil(c.maxX) - 1, z0 = Math.floor(c.minZ), z1 = Math.ceil(c.maxZ) - 1;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { if (x < -36 || x >= 36 || z < -22 || z >= 22) continue; this.staticBlocked[(z + 22) * 72 + (x + 36)] = 1; }
    }
    // Не блокируем точку склада
    for (let x = -33; x <= -30; x++) for (let z = 0; z <= 6; z++) this.staticBlocked[(z + 22) * 72 + (x + 36)] = 0;
    for (const x of [-36, 35]) for (let z = -22; z < 22; z++) this.staticBlocked[(z + 22) * 72 + (x + 36)] = 1;
  }
  isStaticBlocked(cx: number, cz: number) {
    if (cx < -36 || cx >= 36 || cz < -22 || cz >= 22) return true;
    return this.staticBlocked[(cz + 22) * 72 + (cx + 36)] === 1;
  }

  /** Высота поверхности под (x,z) для игрока */
  groundAt(x: number, z: number, feet: number, step: number): number {
    let best = 0;
    for (const c of this.colliders) {
      if (x > c.minX - 0.15 && x < c.maxX + 0.15 && z > c.minZ - 0.15 && z < c.maxZ + 0.15 && c.top <= feet + step && c.top > best && c.bottom <= feet + step) best = c.top;
    }
    for (const r of this.ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const h = r.hMinZ + (r.hMaxZ - r.hMinZ) * ((z - r.minZ) / (r.maxZ - r.minZ));
        if (h <= feet + step && h > best) best = h;
      }
    }
    return best;
  }

  update(dt: number, player: THREE.Vector3, showGrid: boolean) {
    this.t += dt;
    for (const f of this.fans) { const r = f.getObjectByName('rot'); if (r) r.rotation.z += dt * 3; }
    for (const gt of this.gates) { gt.open += (gt.target - gt.open) * Math.min(1, dt * 1.6); gt.group.position.y = gt.open * gt.h; }
    for (const a of this.doorAnims) a(dt);
    for (const c of this.clouds) { c.position.x += dt * 1.2; if (c.position.x > 280) c.position.x = -280; }
    // погрузчик
    const fl = this.forklift; fl.position.z += this.flDir * dt * 1.3;
    if (fl.position.z > -11.5) this.flDir = -1; if (fl.position.z < -19.5) this.flDir = 1; fl.rotation.y = this.flDir > 0 ? 0 : Math.PI;
    // барьеры мерцают
    for (const b of this.barriers.values()) if (b.group.visible) b.mats[0].opacity = 0.16 + Math.sin(this.t * 2.5) * 0.06;
    this.gridMesh.visible = showGrid;
    // следование тени за игроком
    this.sun.target.position.set(Math.round(player.x), 0, Math.round(player.z));
    this.sun.position.set(this.sun.target.position.x + 18, 40, this.sun.target.position.z + 14);
    // ящики
    this.crateTimer -= dt;
    if (this.crateTimer <= 0) { this.crateTimer = 50; if (this.crates.filter((c) => !c.held).length < 7) this.spawnCrate(); }
    void clamp; void ITEM_IDS;
  }
}
