// ConveyorSystem: конвейеры, разветвители, станции загрузки/выгрузки, контейнеры, манипуляторы + рендер (InstancedMesh).
import * as THREE from 'three';
import { GridThing } from './GridThing';
import type { Game } from './Game';
import { ITEMS, ITEM_IDS, RAW_IDS, type ItemId, type BuildType } from './data';
import { DIRX, DIRZ, cellKey, keyX, keyZ } from './utils';
import { buildLogisticModel, type LogiModel } from './MachineModels';
import { itemGeo, itemMat, canvasTex } from './ModelKit';

export const SPACING = 0.34;
export interface BItem { t: number; type: ItemId; ex: number; ez: number }

export class Belt extends GridThing {
  readonly type = 'belt' as const;
  items: BItem[] = [];
  curve: -1 | 0 | 1 = 0;
  fwd: number;
  producerTargetFlag = true;
  constructor(cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 1, 1);
    this.producerTarget = true; this.height = 0.45;
    this.fwd = cellKey(cx + DIRX[rot], cz + DIRZ[rot]);
    this.updateBox();
  }
  title() { return 'Конвейер'; }
  frontCell() { return this.fwd; }
  accept(item: ItemId, _at: number, from: number): boolean {
    if (from === this.fwd) return false;
    const dx = keyX(from) - this.cx, dz = keyZ(from) - this.cz;
    if (Math.abs(dx) + Math.abs(dz) !== 1) return false;
    const last = this.items[this.items.length - 1];
    if (last && last.t < SPACING) return false;
    this.items.push({ t: 0, type: item, ex: dx, ez: dz });
    return true;
  }
  peek() { const f = this.items[0]; return f && f.t > 0.7 ? f.type : null; }
  take() { const f = this.items[0]; if (f && f.t > 0.7) { this.items.shift(); return f.type; } return null; }
  update(dt: number, g: Game) {
    if (!this.items.length) return;
    const v = g.beltSpeed();
    let lim = 1;
    for (const it of this.items) { it.t = Math.min(it.t + v * dt, lim); lim = it.t - SPACING; }
    const f = this.items[0];
    if (f.t >= 1) {
      const t = g.at(this.fwd);
      if (t && t.accept(f.type, this.fwd, this.cells[0])) this.items.shift();
    }
  }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot }; }
}

export class Junction extends GridThing {
  buffer: ItemId | null = null;
  src = 0; timer = 0; filter: ItemId | null = null; lastOut = 0;
  constructor(public readonly type: 'splitter' | 'merger' | 'sortbelt', cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 1, 1);
    this.producerTarget = true; this.height = 0.7; this.updateBox();
    this.group = new THREE.Group();
    this.model = buildLogisticModel(type);
    this.group.add(this.model.group);
    this.group.position.set(cx + 0.5, 0, cz + 0.5); this.group.rotation.y = -rot * Math.PI / 2;
    this.applyFilter();
  }
  model: LogiModel;
  title() { return this.type === 'splitter' ? 'Разветвитель' : this.type === 'merger' ? 'Объединитель' : 'Сортировщик'; }
  applyFilter() { if (this.type === 'sortbelt') this.model.setColor?.(this.filter ? parseInt(ITEMS[this.filter].color.slice(1), 16) : 0xff9a4d); }
  accept(item: ItemId, _at: number, from: number): boolean {
    if (this.buffer) return false;
    if (from === cellKey(this.cx + DIRX[this.rot], this.cz + DIRZ[this.rot])) return false;
    this.buffer = item; this.src = from; this.timer = 0;
    return true;
  }
  update(dt: number, g: Game) {
    if (!this.buffer) return;
    this.timer += dt * (g.beltSpeed() / 1.6);
    if (this.timer < 0.2) return;
    const me = this.cells[0];
    const r = this.rot;
    const front = cellKey(this.cx + DIRX[r], this.cz + DIRZ[r]);
    const s1 = cellKey(this.cx + DIRX[(r + 1) % 4], this.cz + DIRZ[(r + 1) % 4]);
    const s2 = cellKey(this.cx + DIRX[(r + 3) % 4], this.cz + DIRZ[(r + 3) % 4]);
    let cand: number[];
    if (this.type === 'merger') cand = [front];
    else if (this.type === 'sortbelt') cand = !this.filter || this.filter === this.buffer ? [front] : [s1, s2];
    else cand = [front, s1, s2];
    const n = cand.length;
    for (let i = 0; i < n; i++) {
      const c = cand[(this.lastOut + i) % n];
      if (c === this.src) continue;
      const t = g.at(c);
      if (t && t.producerTarget && t.accept(this.buffer, c, me)) { this.buffer = null; this.lastOut = (this.lastOut + i + 1) % n; return; }
    }
  }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot, filter: this.filter }; }
}

export class Loader extends GridThing {
  readonly type = 'loader' as const;
  item: ItemId = 'iron'; autoBuy = true; timer = 0; status = 'ok'; model: LogiModel;
  constructor(cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 2, 2); this.height = 1.9; this.updateBox();
    this.group = new THREE.Group(); this.model = buildLogisticModel('loader'); this.group.add(this.model.group);
    this.group.position.set(this.centerX, 0, this.centerZ); this.group.rotation.y = -rot * Math.PI / 2;
    this.setItem(this.item);
  }
  title() { return 'Загрузочная станция'; }
  setItem(i: ItemId) { this.item = i; this.model.setColor?.(parseInt(ITEMS[i].color.slice(1), 16)); }
  cycle() { const i = RAW_IDS.indexOf(this.item); this.setItem(RAW_IDS[(i + 1) % RAW_IDS.length]); }
  accept() { return false; }
  peek() { return this.item; }
  take(_at: number, g?: Game): ItemId | null { return g ? this.pull(g) : null; }
  pull(g: Game): ItemId | null {
    if (g.inventory.get(this.item) >= 1) { g.inventory.take(this.item, 1); this.status = 'ok'; return this.item; }
    if (this.autoBuy) { const p = g.economy.buyPrice(this.item); if (g.economy.spend(p, 'purchases', ITEMS[this.item].name, g.time)) { this.status = 'ok'; return this.item; } }
    this.status = 'empty'; return null;
  }
  update(dt: number, g: Game) {
    this.timer += dt * (g.beltSpeed() / 1.6);
    if (this.timer < 0.65) return;
    // Проверяем есть ли куда класть
    const has = this.perimeter.some((p) => { const t = g.at(p.cell); return t && t.producerTarget; });
    if (!has) return;
    const stockOk = g.inventory.get(this.item) >= 1 || (this.autoBuy && g.economy.money >= g.economy.buyPrice(this.item));
    if (!stockOk) { this.status = 'empty'; return; }
    if (this.tryOutput(g, this.item)) {
      if (g.inventory.get(this.item) >= 1) g.inventory.take(this.item, 1);
      else g.economy.spend(g.economy.buyPrice(this.item), 'purchases', ITEMS[this.item].name, g.time);
      this.timer = 0; this.status = 'ok';
    }
  }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot, item: this.item, autoBuy: this.autoBuy }; }
}

export class Unloader extends GridThing {
  readonly type = 'unloader' as const;
  mode: 'sell' | 'store' = 'sell'; received = 0; earned = 0; model: LogiModel;
  constructor(cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 2, 2); this.producerTarget = true; this.height = 1.8; this.updateBox();
    this.group = new THREE.Group(); this.model = buildLogisticModel('unloader'); this.group.add(this.model.group);
    this.group.position.set(this.centerX, 0, this.centerZ); this.group.rotation.y = -rot * Math.PI / 2;
  }
  title() { return 'Выгрузочная станция'; }
  toggle() { this.mode = this.mode === 'sell' ? 'store' : 'sell'; this.model.setLamp?.(this.mode === 'sell' ? 0x6fe0a0 : 0x6cc9e8); }
  gameRef: Game | null = null;
  accept(item: ItemId, _at: number, from: number): boolean {
    const g = this.gameRef; if (!g) return false;
    const src = g.at(from);
    if (this.mode === 'sell') { this.earned += g.sellItem(item); }
    else if (g.inventory.add(item, 1) < 1) return false;
    this.received++;
    if (src && ['belt', 'splitter', 'merger', 'sortbelt', 'manipulator'].includes(src.type)) g.stats.beltDelivered++;
    return true;
  }
  onAdded(g: Game) { this.gameRef = g; }
  update(_dt: number, g: Game) { this.gameRef = g; }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot, mode: this.mode }; }
}

export class Container extends GridThing {
  readonly type = 'container' as const;
  items: Partial<Record<ItemId, number>> = {}; total = 0; cap = 80; timer = 0; model: LogiModel;
  constructor(cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 2, 2); this.producerTarget = true; this.height = 1.6; this.updateBox();
    this.group = new THREE.Group(); this.model = buildLogisticModel('container'); this.group.add(this.model.group);
    this.group.position.set(this.centerX, 0, this.centerZ); this.group.rotation.y = -rot * Math.PI / 2;
  }
  title() { return 'Контейнер'; }
  accept(item: ItemId): boolean {
    if (this.total >= this.cap) return false;
    this.items[item] = (this.items[item] ?? 0) + 1; this.total++; this.model.setFill?.(this.total / this.cap);
    return true;
  }
  firstItem(): ItemId | null { for (const i of ITEM_IDS) if ((this.items[i] ?? 0) > 0) return i; return null; }
  peek() { return this.firstItem(); }
  take() { const i = this.firstItem(); if (!i) return null; this.items[i]! -= 1; this.total--; this.model.setFill?.(this.total / this.cap); return i; }
  update(dt: number, g: Game) {
    this.timer += dt * (g.beltSpeed() / 1.6);
    if (this.timer < 0.45) return;
    const i = this.firstItem(); if (!i) return;
    if (this.tryOutput(g, i)) { this.items[i]! -= 1; this.total--; this.timer = 0; this.model.setFill?.(this.total / this.cap); }
  }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot, items: this.items }; }
}

export class Manipulator extends GridThing {
  readonly type = 'manipulator' as const;
  held: ItemId | null = null; swing = 0; phase: 'wait' | 'toTarget' | 'back' = 'wait'; wait = 0; model: LogiModel;
  srcCell: number; dstCell: number;
  constructor(cx: number, cz: number, rot: number) {
    super(cx, cz, rot, 1, 1); this.height = 1; this.updateBox();
    this.srcCell = cellKey(cx - DIRX[rot], cz - DIRZ[rot]); this.dstCell = cellKey(cx + DIRX[rot], cz + DIRZ[rot]);
    this.group = new THREE.Group(); this.model = buildLogisticModel('manipulator'); this.group.add(this.model.group);
    this.group.position.set(cx + 0.5, 0, cz + 0.5); this.group.rotation.y = -rot * Math.PI / 2;
    this.model.setSwing?.(0);
  }
  title() { return 'Манипулятор'; }
  accept() { return false; }
  frontCell() { return this.dstCell; }
  update(dt: number, g: Game) {
    const sp = 2.4 * (g.beltSpeed() / 1.6);
    if (this.phase === 'wait') {
      this.wait -= dt;
      if (this.wait > 0) return;
      const s = g.at(this.srcCell);
      if (!s || s === this) return;
      const it = s.peek(this.srcCell);
      if (!it) return;
      let took: ItemId | null = null;
      if (s.type === 'loader') took = (s as Loader).pull(g); else took = s.take(this.srcCell);
      if (took) { this.held = took; this.phase = 'toTarget'; }
    } else if (this.phase === 'toTarget') {
      this.swing = Math.min(1, this.swing + dt * sp);
      if (this.swing >= 1) {
        const t = g.at(this.dstCell);
        if (this.held && t && t.accept(this.held, this.dstCell, this.cells[0])) { this.held = null; this.phase = 'back'; g.audio.servo(0.6); }
      }
    } else {
      this.swing = Math.max(0, this.swing - dt * sp);
      if (this.swing <= 0) { this.phase = 'wait'; this.wait = 0.05; }
    }
    this.model.setSwing?.(this.swing);
  }
  heldPos(out: THREE.Vector3) {
    const phi = Math.PI * (1 - this.swing);
    const L = 0.8;
    out.set(this.cx + 0.5 + DIRX[this.rot] * Math.cos(phi) * L, 0.72 + Math.sin(phi) * L, this.cz + 0.5 + DIRZ[this.rot] * Math.cos(phi) * L);
    return out;
  }
  serialize() { return { x: this.cx, z: this.cz, r: this.rot }; }
}

export function createLogistic(type: BuildType, cx: number, cz: number, rot: number): GridThing | null {
  switch (type) {
    case 'belt': return new Belt(cx, cz, rot);
    case 'splitter': case 'merger': case 'sortbelt': return new Junction(type, cx, cz, rot);
    case 'loader': return new Loader(cx, cz, rot);
    case 'unloader': return new Unloader(cx, cz, rot);
    case 'container': return new Container(cx, cz, rot);
    case 'manipulator': return new Manipulator(cx, cz, rot);
  }
  return null;
}

// ---------------- Рендер конвейеров ----------------
const N = 12;
function beltPath(side: number, t: number): [number, number, number, number] {
  if (side === 0) return [-0.5 + t, 0, 1, 0];
  const x = 0.5 * t * t, z = 0.5 * side * (1 - t) * (1 - t);
  const tx = t, tz = -side * (1 - t); const l = Math.hypot(tx, tz) || 1;
  return [x, z, tx / l, tz / l];
}
function ribbon(side: number, off: number, hw: number, y0: number, y1: number, color: THREE.Color | null, withUV: boolean) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], uvs: number[][]) => {
    const base = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      const p = [a, b, c, d][i]; pos.push(...p); nor.push(...n); uv.push(...uvs[i]);
      if (color) col.push(color.r, color.g, color.b);
    }
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
    if (dot >= 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    const [x0, z0, tx0, tz0] = beltPath(side, t0); const [x1, z1, tx1, tz1] = beltPath(side, t1);
    const l0 = [-tz0, tx0], l1 = [-tz1, tx1];
    const P = (x: number, z: number, l: number[], o: number, y: number) => [x + l[0] * o, y, z + l[1] * o];
    const aL = P(x0, z0, l0, off - hw, y1), aR = P(x0, z0, l0, off + hw, y1), bR = P(x1, z1, l1, off + hw, y1), bL = P(x1, z1, l1, off - hw, y1);
    quad(aL, aR, bR, bL, [0, 1, 0], [[0, t0], [1, t0], [1, t1], [0, t1]]);
    if (!withUV) {
      const aL0 = P(x0, z0, l0, off - hw, y0), bL0 = P(x1, z1, l1, off - hw, y0), aR0 = P(x0, z0, l0, off + hw, y0), bR0 = P(x1, z1, l1, off + hw, y0);
      const nl = [-(l0[0] + l1[0]) / 2, 0, -(l0[1] + l1[1]) / 2], nr = [-nl[0], 0, -nl[2]];
      quad(aL0, bL0, bL, aL, nl, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      quad(aR0, bR0, bR, aR, nr, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  return { pos, nor, uv, col, idx };
}
function merged(parts: ReturnType<typeof ribbon>[], vcol: boolean) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (const p of parts) { const b = pos.length / 3; pos.push(...p.pos); nor.push(...p.nor); uv.push(...p.uv); col.push(...p.col); p.idx.forEach((i) => idx.push(i + b)); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (vcol) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export class BeltRenderer {
  readonly group = new THREE.Group();
  private meshes: { frame: THREE.InstancedMesh; surf: THREE.InstancedMesh }[] = [];
  private rollers: THREE.InstancedMesh;
  private supports: THREE.InstancedMesh;
  private spinQ = new THREE.Quaternion();
  private spinAxis = new THREE.Vector3(0, 1, 0);
  private tex: THREE.CanvasTexture;
  private itemMeshes = new Map<ItemId, THREE.InstancedMesh>();
  private counts = new Map<ItemId, number>();
  private dummy = new THREE.Object3D();
  private tmp = new THREE.Vector3();
  scroll = 0;
  constructor() {
    this.tex = canvasTex(96, 96, (c, w, h) => {
      const base = c.createLinearGradient(0, 0, w, 0); base.addColorStop(0, '#36434b'); base.addColorStop(0.5, '#46545d'); base.addColorStop(1, '#36434b');
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      // Soft molded transverse cleats and fine edge seams read as a belt
      // surface rather than a flat strip, while retaining a restrained finish.
      for (let y = 0; y < h; y += 16) {
        c.fillStyle = 'rgba(25,34,39,.45)'; c.fillRect(0, y + 12, w, 2);
        c.fillStyle = 'rgba(178,194,201,.17)'; c.beginPath(); c.roundRect(4, y + 3, w - 8, 5, 2.5); c.fill();
        c.fillStyle = 'rgba(26,36,41,.26)'; c.beginPath(); c.roundRect(4, y + 10, w - 8, 3, 1.5); c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(3, 0, 2, h); c.fillRect(w - 5, 0, 2, h);
    });
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.colorSpace = THREE.SRGBColorSpace;
    const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    const surfMat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.85 });
    const rail = new THREE.Color(0xffb347), baseC = new THREE.Color(0x5b6670);
    for (const side of [0, 1, -1]) {
      const frame = merged([ribbon(side, 0, 0.45, 0, 0.26, baseC, false), ribbon(side, 0.41, 0.05, 0.26, 0.4, rail, false), ribbon(side, -0.41, 0.05, 0.26, 0.4, rail, false)], true);
      const surf = merged([ribbon(side, 0, 0.36, 0, 0.3, null, true)], false);
      const fm = new THREE.InstancedMesh(frame, frameMat, 1200); const sm = new THREE.InstancedMesh(surf, surfMat, 1200);
      fm.receiveShadow = true; sm.receiveShadow = true; fm.frustumCulled = false; sm.frustumCulled = false; fm.count = 0; sm.count = 0;
      fm.material.side = THREE.DoubleSide; sm.material.side = THREE.DoubleSide;
      this.group.add(fm, sm); this.meshes.push({ frame: fm, surf: sm });
    }
    for (const id of ITEM_IDS) {
      const m = new THREE.InstancedMesh(itemGeo(id), itemMat, 700); m.count = 0; m.frustumCulled = false; m.castShadow = false;
      this.group.add(m); this.itemMeshes.set(id, m);
    }
    // Exposed idler rollers make the belt read as a real mechanism, while a
    // single instanced draw keeps even large logistics layouts inexpensive.
    const rollerGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12);
    this.rollers = new THREE.InstancedMesh(rollerGeo, new THREE.MeshStandardMaterial({ color: 0x87939c, roughness: 0.42, metalness: 0.55 }), 6000);
    this.rollers.castShadow = false; this.rollers.receiveShadow = true; this.rollers.frustumCulled = false; this.rollers.count = 0;
    this.group.add(this.rollers);
    const supportGeo = new THREE.BoxGeometry(0.09, 0.28, 0.09);
    this.supports = new THREE.InstancedMesh(supportGeo, new THREE.MeshStandardMaterial({ color: 0x52616b, roughness: 0.68, metalness: 0.32 }), 7200);
    this.supports.castShadow = false; this.supports.receiveShadow = true; this.supports.frustumCulled = false; this.supports.count = 0;
    this.group.add(this.supports);
  }
  /** Перестроить матрицы конвейеров */
  rebuild(belts: Belt[]) {
    const cnt = [0, 0, 0];
    let rollerCount = 0;
    let supportCount = 0;
    for (const b of belts) {
      const k = b.curve === 0 ? 0 : b.curve === 1 ? 1 : 2;
      const yaw = -b.rot * Math.PI / 2;
      this.dummy.position.set(b.cx + 0.5, 0, b.cz + 0.5); this.dummy.rotation.set(0, yaw, 0); this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.meshes[k].frame.setMatrixAt(cnt[k], this.dummy.matrix); this.meshes[k].surf.setMatrixAt(cnt[k], this.dummy.matrix); cnt[k]++;
      for (const side of [-0.34, 0.34]) {
        this.dummy.position.set(b.cx + 0.5 + Math.sin(yaw) * side, 0.14, b.cz + 0.5 + Math.cos(yaw) * side); this.dummy.rotation.set(0, yaw, 0); this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        if (supportCount < this.supports.instanceMatrix.count) this.supports.setMatrixAt(supportCount++, this.dummy.matrix);
      }
      const pieces = b.curve === 0 ? 5 : 4;
      for (let i = 0; i < pieces; i++) {
        const u = (i + 0.5) / pieces;
        const along = b.curve === 0 ? u - 0.5 : (u - 0.5) * 0.7;
        const across = b.curve === 0 ? 0 : (u - 0.5) * 0.7;
        const x = b.cx + 0.5 + Math.cos(yaw) * along + Math.sin(yaw) * across;
        const z = b.cz + 0.5 - Math.sin(yaw) * along + Math.cos(yaw) * across;
        this.dummy.position.set(x, 0.205, z); this.dummy.rotation.set(Math.PI / 2, yaw, 0); this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        if (rollerCount < this.rollers.instanceMatrix.count) this.rollers.setMatrixAt(rollerCount++, this.dummy.matrix);
      }
    }
    this.rollers.count = rollerCount;
    this.rollers.instanceMatrix.needsUpdate = true;
    this.supports.count = supportCount;
    this.supports.instanceMatrix.needsUpdate = true;
    this.meshes.forEach((m, i) => { m.frame.count = cnt[i]; m.surf.count = cnt[i]; m.frame.instanceMatrix.needsUpdate = true; m.surf.instanceMatrix.needsUpdate = true; });
  }
  private put(type: ItemId, x: number, y: number, z: number, yaw: number) {
    const m = this.itemMeshes.get(type)!; const n = this.counts.get(type) ?? 0;
    if (n >= 700) return;
    this.dummy.position.set(x, y, z); this.dummy.rotation.set(0, yaw, 0); this.dummy.scale.set(1, 1, 1); this.dummy.updateMatrix();
    m.setMatrixAt(n, this.dummy.matrix); this.counts.set(type, n + 1);
  }
  renderItems(dt: number, speed: number, belts: Belt[], others: GridThing[]) {
    this.scroll -= dt * speed;
    this.spinQ.setFromAxisAngle(this.spinAxis, dt * speed * 2.4);
    for (let i = 0; i < this.rollers.count; i++) {
      this.rollers.getMatrixAt(i, this.dummy.matrix);
      this.dummy.matrix.decompose(this.dummy.position, this.dummy.quaternion, this.dummy.scale);
      this.dummy.quaternion.multiply(this.spinQ);
      this.dummy.updateMatrix(); this.rollers.setMatrixAt(i, this.dummy.matrix);
    }
    if (this.rollers.count) this.rollers.instanceMatrix.needsUpdate = true;
    this.tex.offset.y = this.scroll % 1;
    this.counts.clear();
    for (const b of belts) {
      if (!b.items.length) continue;
      const cx = b.cx + 0.5, cz = b.cz + 0.5, dx = DIRX[b.rot], dz = DIRZ[b.rot];
      for (const it of b.items) {
        const t = it.t, u = 1 - t;
        const p0x = cx + it.ex * 0.5, p0z = cz + it.ez * 0.5, p1x = cx + dx * 0.5, p1z = cz + dz * 0.5;
        const x = u * u * p0x + 2 * u * t * cx + t * t * p1x, z = u * u * p0z + 2 * u * t * cz + t * t * p1z;
        const tx = 2 * u * (cx - p0x) + 2 * t * (p1x - cx), tz = 2 * u * (cz - p0z) + 2 * t * (p1z - cz);
        this.put(it.type, x, 0.3, z, Math.atan2(-tz, tx));
      }
    }
    for (const o of others) {
      if (o instanceof Junction && o.buffer) this.put(o.buffer, o.cx + 0.5, 0.32, o.cz + 0.5, 0);
      else if (o instanceof Manipulator && o.held) { o.heldPos(this.tmp); this.put(o.held, this.tmp.x, this.tmp.y - 0.05, this.tmp.z, 0.5); }
    }
    for (const id of ITEM_IDS) { const m = this.itemMeshes.get(id)!; m.count = this.counts.get(id) ?? 0; m.instanceMatrix.needsUpdate = true; }
  }
}
