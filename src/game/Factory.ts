// Factory: реестр всех построек на сетке, размещение, удаление, сериализация.
import * as THREE from 'three';
import type { Game } from './Game';
import { GridThing } from './GridThing';
import { Belt, BeltRenderer, Container, Junction, Loader, Manipulator, Unloader, createLogistic } from './ConveyorSystem';
import { Machine } from './Machines';
import { buildDef, isMachineType, type BuildType, type ItemId } from './data';
import { DIRX, DIRZ, cellKey, rotSize } from './utils';
import type { Collider } from './World';

const SOLID = new Set(['loader', 'unloader', 'container']);

export class Factory {
  things: GridThing[] = [];
  grid = new Map<number, GridThing>();
  readonly group = new THREE.Group();
  readonly belts = new BeltRenderer();
  private nextId = 1;
  private beltList: Belt[] = [];
  private otherList: GridThing[] = [];
  private machineList: Machine[] = [];
  private colliders = new Map<GridThing, Collider>();
  version = 0;

  constructor(private g: Game) { this.group.add(this.belts.group); }

  at(cell: number) { return this.grid.get(cell); }
  machines() { return this.machineList; }
  beltCount() { return this.beltList.length; }

  private reindex() {
    this.beltList = this.things.filter((t): t is Belt => t instanceof Belt);
    this.otherList = this.things.filter((t) => !(t instanceof Belt));
    this.machineList = this.things.filter((t): t is Machine => t instanceof Machine);
    this.version++; this.g.blockVersion++; this.g.world.blockedDirty = true;
  }

  /** null = можно, иначе причина */
  canPlace(type: BuildType, cx: number, cz: number, rot: number): string | null {
    const d = buildDef(type); const [w, dd] = rotSize(d.w, d.d, rot);
    for (let x = 0; x < w; x++) for (let z = 0; z < dd; z++) {
      const k = cellKey(cx + x, cz + z);
      const zone = this.g.world.zoneAt(cx + x, cz + z);
      if (!zone) return 'Здесь строить нельзя';
      if (!this.g.unlockedZones.has(zone)) return 'Зона закрыта';
      if (this.grid.has(k)) return 'Клетка занята';
    }
    if (type !== 'belt' && type !== 'splitter' && type !== 'merger' && type !== 'sortbelt' && type !== 'manipulator') {
      const p = this.g.player.pos;
      if (p.x > cx - 0.4 && p.x < cx + w + 0.4 && p.z > cz - 0.4 && p.z < cz + dd + 0.4 && p.y < 2.5) return 'Вы стоите на месте постройки';
    }
    return null;
  }

  place(type: BuildType, cx: number, cz: number, rot: number, opts: { free?: boolean; id?: number } = {}): GridThing | null {
    if (!opts.free) {
      if (this.canPlace(type, cx, cz, rot)) return null;
      const def = buildDef(type);
      if (!this.g.economy.spend(def.cost, 'machines', def.name, this.g.time)) return null;
    }
    const t: GridThing | null = isMachineType(type) ? new Machine(type, cx, cz, rot) : createLogistic(type, cx, cz, rot);
    if (!t) return null;
    t.id = opts.id ?? this.nextId++; if (opts.id && opts.id >= this.nextId) this.nextId = opts.id + 1;
    this.things.push(t);
    for (const c of t.cells) this.grid.set(c, t);
    if (t.group) this.group.add(t.group);
    if (t instanceof Machine || SOLID.has(t.type)) {
      const col: Collider = { minX: t.cx + 0.02, maxX: t.cx + t.w - 0.02, minZ: t.cz + 0.02, maxZ: t.cz + t.d - 0.02, bottom: 0, top: t.height };
      this.colliders.set(t, col); this.g.world.colliders.push(col);
    }
    this.reindex(); this.refreshVisuals(); t.onAdded(this.g);
    return t;
  }

  remove(t: GridThing, refund = true) {
    t.onRemoved(this.g);
    if (t instanceof Machine) { this.g.employees.onMachineRemoved(t.id); if (refund) t.returnInputs(this.g); }
    for (const c of t.cells) this.grid.delete(c);
    this.things = this.things.filter((x) => x !== t);
    if (t.group) this.group.remove(t.group);
    const col = this.colliders.get(t);
    if (col) { const i = this.g.world.colliders.indexOf(col); if (i >= 0) this.g.world.colliders.splice(i, 1); this.colliders.delete(t); }
    this.reindex(); this.refreshVisuals();
    if (refund) {
      const def = buildDef(t.type); const r = Math.round(def.cost * 0.7);
      this.g.economy.earn(r, 'machines', `Возврат: ${def.name}`, this.g.time);
      return r;
    }
    return 0;
  }

  private feeds(cell: number, target: number): boolean {
    const t = this.grid.get(cell); if (!t) return false;
    if (t instanceof Belt) return t.fwd === target;
    if (t instanceof Manipulator) return t.dstCell === target;
    if (t instanceof Junction) return true;
    if (t instanceof Unloader) return false;
    return true;
  }
  refreshVisuals() {
    for (const b of this.beltList) {
      const r = b.rot; const me = b.cells[0];
      const back = this.feeds(cellKey(b.cx - DIRX[r], b.cz - DIRZ[r]), me);
      const l = this.feeds(cellKey(b.cx + DIRX[(r + 1) % 4], b.cz + DIRZ[(r + 1) % 4]), me);
      const rr = this.feeds(cellKey(b.cx + DIRX[(r + 3) % 4], b.cz + DIRZ[(r + 3) % 4]), me);
      b.curve = !back && l !== rr ? (l ? 1 : -1) : 0;
    }
    this.belts.rebuild(this.beltList);
  }

  update(dt: number, camPos: THREE.Vector3, farDist: number) {
    const g = this.g;
    for (const t of this.things) t.update(dt, g);
    this.belts.renderItems(dt, g.beltSpeed(), this.beltList, this.otherList);
    // LOD
    for (const m of this.machineList) { const d = Math.hypot(camPos.x - m.centerX, camPos.z - m.centerZ); m.setLOD(d > farDist); }
  }

  qualityBonus(item: ItemId) {
    let q = 0;
    for (const m of this.machineList) { const r = m.recipe; if (r && (r.outputs[item] ?? 0) > 0) q = Math.max(q, m.lv.quality * 0.05); }
    return q;
  }
  /** Станок/объект под лучом */
  raycast(ray: THREE.Ray, maxD: number): { thing: GridThing; dist: number } | null {
    let best: { thing: GridThing; dist: number } | null = null; const hit = new THREE.Vector3();
    for (const t of this.things) {
      if (ray.intersectBox(t.box, hit)) { const d = hit.distanceTo(ray.origin); if (d < maxD && (!best || d < best.dist)) best = { thing: t, dist: d }; }
    }
    return best;
  }

  clear() {
    for (const t of [...this.things]) this.remove(t, false);
    this.nextId = 1;
  }
  serialize() { return this.things.map((t) => ({ t: t.type, id: t.id, ...t.serialize() })); }
  load(list: Array<Record<string, unknown>> | undefined) {
    this.clear();
    if (!list) return;
    for (const s of list) {
      const type = s.t as BuildType;
      const t = this.place(type, s.x as number, s.z as number, s.r as number, { free: true, id: s.id as number });
      if (!t) continue;
      if (t instanceof Machine) {
        t.recipeIdx = (s.recipe as number) ?? 0; t.enabled = !!s.enabled; t.inputs = (s.inputs as Machine['inputs']) ?? {}; t.outputs = (s.outputs as Machine['outputs']) ?? {};
        t.outTotal = Object.values(t.outputs).reduce((a, b) => a + (b ?? 0), 0);
        t.lv = (s.lv as Machine['lv']) ?? t.lv; t.overclock = (s.overclock as number) ?? 1; t.wear = (s.wear as number) ?? 0; t.fault = !!s.fault;
        t.operatorId = (s.operatorId as number | null) ?? null; t.filter = (s.filter as ItemId | null) ?? null; t.progress = (s.progress as number) ?? 0; t.totalProduced = (s.total as number) ?? 0;
        if (!t.def.recipes[t.recipeIdx]) t.recipeIdx = 0;
      } else if (t instanceof Loader) { t.setItem((s.item as ItemId) ?? 'iron'); t.autoBuy = s.autoBuy !== false; }
      else if (t instanceof Unloader) { if (s.mode === 'store') t.toggle(); }
      else if (t instanceof Container) { t.items = (s.items as Container['items']) ?? {}; t.total = Object.values(t.items).reduce((a, b) => a + (b ?? 0), 0); t.model.setFill?.(t.total / t.cap); }
      else if (t instanceof Junction) { t.filter = (s.filter as ItemId | null) ?? null; t.applyFilter(); }
    }
    this.refreshVisuals();
  }
}
