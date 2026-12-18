// Employees: NPC-работники, найм, назначения, поиск пути и поведение по профессиям.
import * as THREE from 'three';
import type { Game } from './Game';
import { ROLES, WORKER_NAMES, ITEMS, ZONES, type ItemBag, type ItemId, type WorkerRole } from './data';
import { buildWorkerModel, type WorkerModel } from './MachineModels';
import type { Machine } from './Machines';
import { cellKey, keyX, keyZ, pick, rnd, clamp } from './utils';

export const WAREHOUSE_POS = { x: -31.5, z: 3.5 };
const GW = 72, GH = 44, OX = 36, OZ = 22;

export interface Candidate { id: number; name: string; role: WorkerRole; eff: number; salary: number; cost: number }

export class Worker {
  path: [number, number][] = [];
  onArrive: (() => void) | null = null;
  pos = new THREE.Vector3(); yaw = 0;
  atStation = false; working = false; carrying = false;
  idleT = rnd(0.5, 3);
  machineId: number | null = null;
  cargo: ItemBag = {};
  job: string | null = null; jobMachine = 0; timer = 0;
  model: WorkerModel; group = new THREE.Group();
  pathVer = -1;
  constructor(public id: number, public name: string, public role: WorkerRole, public eff: number, public salary: number) {
    this.model = buildWorkerModel(role); this.group.add(this.model.group);
  }
}

export class Employees {
  workers: Worker[] = [];
  candidates: Candidate[] = [];
  nextId = 1;
  readonly group = new THREE.Group();
  private claimed = new Set<number>();

  constructor(private g: Game) { this.genCandidates(); }

  maxWorkers() { return 6 + this.g.unlockedZones.size * 3; }
  eff(w: Worker) { return w.eff * (1 + this.g.research.fx.workers); }
  efficiencyOf(id: number | null) { const w = this.workers.find((x) => x.id === id); return w ? this.eff(w) : 0; }
  private sum(role: WorkerRole) { return this.workers.filter((w) => w.role === role).reduce((s, w) => s + this.eff(w), 0); }
  faultReduction() { return Math.min(0.7, this.sum('mechanic') * 0.2); }
  energyBonus() { return Math.min(0.15, this.sum('engineer') * 0.03); }
  researchBonus() { return Math.min(1.5, this.sum('engineer') * 0.25); }
  managerBonus() { return Math.min(0.3, this.sum('manager') * 0.05); }
  dailySalaries() { return this.workers.reduce((s, w) => s + w.salary, 0); }
  operatorAtStation(m: Machine) { const w = this.workers.find((x) => x.id === m.operatorId); return !!w && w.atStation && w.machineId === m.id; }

  genCandidates() {
    const roles = Object.keys(ROLES) as WorkerRole[];
    this.candidates = [];
    for (let i = 0; i < 5; i++) {
      const role = i < roles.length ? roles[(i + Math.floor(Math.random() * roles.length)) % roles.length] : pick(roles);
      const eff = Math.round(rnd(0.75, 1.3) * 100) / 100;
      const salary = Math.round(ROLES[role].base * (0.85 + eff * 0.3));
      this.candidates.push({ id: this.nextId++ + 1000, name: pick(WORKER_NAMES), role, eff, salary, cost: salary * 2 });
    }
  }
  hire(c: Candidate): string | null {
    if (this.workers.length >= this.maxWorkers()) return 'Достигнут лимит работников (расширьте завод)';
    if (!this.g.economy.spend(c.cost, 'salaries', `Найм: ${c.name}`, this.g.time)) return 'Недостаточно средств';
    this.addWorker(c.role, c.name, c.eff, c.salary);
    this.candidates = this.candidates.filter((x) => x.id !== c.id);
    this.g.stats.hired++;
    return null;
  }
  addWorker(role: WorkerRole, name: string, eff: number, salary: number, id?: number, x?: number, z?: number) {
    const w = new Worker(id ?? this.nextId++, name, role, eff, salary);
    if (id && id >= this.nextId) this.nextId = id + 1;
    w.pos.set(x ?? WAREHOUSE_POS.x + 1.5, 0, z ?? WAREHOUSE_POS.z - 1 + Math.random() * 2);
    w.group.position.copy(w.pos); this.group.add(w.group); this.workers.push(w);
    return w;
  }
  fire(id: number) {
    const w = this.workers.find((x) => x.id === id); if (!w) return;
    this.unassign(w); this.group.remove(w.group); this.workers = this.workers.filter((x) => x !== w);
  }
  private unassign(w: Worker) {
    const m = this.g.factory.machines().find((x) => x.id === w.machineId);
    if (m) m.operatorId = null;
    w.machineId = null; w.atStation = false; w.path = []; w.onArrive = null;
  }
  assign(wid: number, machineId: number | null) {
    const w = this.workers.find((x) => x.id === wid); if (!w || w.role !== 'operator') return;
    this.unassign(w);
    if (machineId == null) return;
    const m = this.g.factory.machines().find((x) => x.id === machineId); if (!m) return;
    const prev = this.workers.find((x) => x.id === m.operatorId); if (prev) this.unassign(prev);
    m.operatorId = w.id; w.machineId = m.id;
  }
  onMachineRemoved(id: number) { for (const w of this.workers) if (w.machineId === id) { w.machineId = null; w.atStation = false; w.path = []; w.onArrive = null; } this.claimed.delete(id); }

  // ---------- Поиск пути (A*) ----------
  private walk(cx: number, cz: number) { return cx >= -OX && cx < OX && cz >= -OZ && cz < OZ && !this.g.isBlockedCell(cx, cz); }
  private nearestFree(cx: number, cz: number): [number, number] | null {
    for (let r = 0; r < 8; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      if (this.walk(cx + dx, cz + dz)) return [cx + dx, cz + dz];
    }
    return null;
  }
  private findPath(sx: number, sz: number, tx: number, tz: number): [number, number][] | null {
    const s = this.nearestFree(Math.floor(sx), Math.floor(sz)); const t = this.nearestFree(Math.floor(tx), Math.floor(tz));
    if (!s || !t) return null;
    const idx = (x: number, z: number) => (z + OZ) * GW + (x + OX);
    const gS = new Float32Array(GW * GH).fill(1e9); const from = new Int32Array(GW * GH).fill(-1); const closed = new Uint8Array(GW * GH);
    const open: number[] = []; const f = new Float32Array(GW * GH);
    const h = (x: number, z: number) => { const dx = Math.abs(x - t[0]), dz = Math.abs(z - t[1]); return dx + dz + (1.414 - 2) * Math.min(dx, dz); };
    const si = idx(s[0], s[1]); gS[si] = 0; f[si] = h(s[0], s[1]); open.push(si);
    const ti = idx(t[0], t[1]); let found = false; let it = 0;
    while (open.length && it++ < 6000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (closed[cur]) continue; closed[cur] = 1;
      if (cur === ti) { found = true; break; }
      const x = (cur % GW) - OX, z = Math.floor(cur / GW) - OZ;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz; if (!this.walk(nx, nz)) continue;
        if (dx && dz && (!this.walk(x + dx, z) || !this.walk(x, z + dz))) continue;
        const ni = idx(nx, nz); if (closed[ni]) continue;
        const ng = gS[cur] + (dx && dz ? 1.414 : 1);
        if (ng < gS[ni]) { gS[ni] = ng; from[ni] = cur; f[ni] = ng + h(nx, nz); open.push(ni); }
      }
    }
    if (!found) return null;
    const out: [number, number][] = []; let c = ti;
    while (c !== si && c >= 0) { out.push([(c % GW) - OX + 0.5, Math.floor(c / GW) - OZ + 0.5]); c = from[c]; }
    return out.reverse();
  }
  private goTo(w: Worker, x: number, z: number, then: (() => void) | null): boolean {
    const p = this.findPath(w.pos.x, w.pos.z, x, z);
    w.pathVer = this.g.blockVersion;
    if (!p) { w.path = []; w.onArrive = null; return false; }
    w.atStation = false;
    if (p.length === 0) { w.path = []; w.onArrive = null; then?.(); return true; }
    w.path = p; w.onArrive = then; return true;
  }

  // ---------- Поведение ----------
  update(dt: number) {
    const g = this.g;
    for (const w of this.workers) {
      w.working = false;
      // Движение
      if (w.path.length) {
        if (w.pathVer !== g.blockVersion && w.pathVer >= 0) { const last = w.path[w.path.length - 1]; const cb = w.onArrive; this.goTo(w, last[0], last[1], cb); }
        const [tx, tz] = w.path[0]; const dx = tx - w.pos.x, dz = tz - w.pos.z; const d = Math.hypot(dx, dz);
        const sp = 1.9 * dt;
        if (d <= sp) { w.pos.x = tx; w.pos.z = tz; w.path.shift(); }
        else { w.pos.x += (dx / d) * sp; w.pos.z += (dz / d) * sp; const ty = Math.atan2(dx, dz); let dy = ty - w.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; w.yaw += dy * Math.min(1, dt * 10); }
        if (!w.path.length && w.onArrive) { const cb = w.onArrive; w.onArrive = null; cb(); }
      } else this.think(w, dt);
      w.group.position.set(w.pos.x, 0, w.pos.z); w.group.rotation.y = w.yaw;
      const walking = w.path.length > 0;
      w.model.update(dt, walking, w.working, w.carrying);
    }
  }

  private wander(w: Worker, dt: number) {
    w.idleT -= dt; if (w.idleT > 0) return;
    w.idleT = rnd(3, 8);
    const ms = this.g.factory.machines();
    if (ms.length && Math.random() < 0.5) {
      const m = pick(ms); const v = m.stationPos(new THREE.Vector3());
      this.goTo(w, v.x, v.z, () => { w.yaw = m.facing(); w.working = true; w.idleT = rnd(3, 6); });
      return;
    }
    const zs = ZONES.filter((z) => this.g.unlockedZones.has(z.id));
    const z = pick(zs);
    this.goTo(w, rnd(z.x0 + 1, z.x1 - 1), rnd(z.z0 + 1, z.z1 - 1), null);
  }

  private think(w: Worker, dt: number) {
    const g = this.g;
    if (w.job && w.job !== 'repair' && !w.path.length && !w.onArrive) {
      // зависшее задание — освободить
      this.claimed.delete(w.jobMachine); w.job = null;
      for (const k of Object.keys(w.cargo) as ItemId[]) g.inventory.add(k, w.cargo[k] ?? 0);
      w.cargo = {}; w.carrying = false; w.idleT = 1;
    }
    switch (w.role) {
      case 'operator': {
        const m = g.factory.machines().find((x) => x.id === w.machineId);
        if (!m) { w.machineId = null; w.atStation = false; this.wander(w, dt); return; }
        if (!w.atStation) {
          const v = m.stationPos(new THREE.Vector3());
          if (Math.hypot(w.pos.x - v.x, w.pos.z - v.z) < 0.6) { w.atStation = true; return; }
          if (!this.goTo(w, v.x, v.z, () => { w.atStation = true; })) w.idleT = 1;
          return;
        }
        w.yaw = m.facing(); w.working = m.state === 'working';
        return;
      }
      case 'mechanic': {
        if (w.job === 'repair') {
          const m = g.factory.machines().find((x) => x.id === w.jobMachine);
          if (!m || !m.fault) { w.job = null; this.claimed.delete(w.jobMachine); return; }
          w.working = true; w.yaw = m.facing(); w.timer += dt * this.eff(w);
          if (w.timer >= 4) { m.repair(); g.audio.repair(); w.job = null; this.claimed.delete(m.id); g.toast(`${w.name} починил: ${m.def.name}`, 'ok'); }
          return;
        }
        const broken = g.factory.machines().find((m) => m.fault && !this.claimed.has(m.id));
        if (broken) {
          this.claimed.add(broken.id); const v = broken.stationPos(new THREE.Vector3());
          w.job = 'repair-go'; w.jobMachine = broken.id;
          const ok = this.goTo(w, v.x, v.z, () => { w.job = 'repair'; w.timer = 0; });
          if (!ok) { this.claimed.delete(broken.id); w.job = null; w.idleT = 2; }
          return;
        }
        this.wander(w, dt); return;
      }
      case 'loader': { this.thinkLoader(w, dt); return; }
      default: this.wander(w, dt);
    }
  }

  private thinkLoader(w: Worker, dt: number) {
    const g = this.g;
    if (w.job) return; // выполняется цепочка колбэков
    for (const m of g.factory.machines()) {
      if (this.claimed.has(m.id) || m.def.sorter) continue;
      // подвоз сырья
      if (!m.fault && !m.hasInLink(g) && m.recipe) {
        const r = m.recipe;
        const lacking = (Object.keys(r.inputs) as ItemId[]).filter((k) => (m.inputs[k] ?? 0) < m.needCap(k) - 1 && g.inventory.get(k) >= 1);
        const okAll = (Object.keys(r.inputs) as ItemId[]).every((k) => (m.inputs[k] ?? 0) + g.inventory.get(k) >= (r.inputs[k] ?? 1) || (m.inputs[k] ?? 0) >= (r.inputs[k] ?? 1));
        if (lacking.length && okAll) { this.feedJob(w, m); return; }
      }
      // забрать продукцию
      if (m.outTotal >= 3 && !m.hasOutLink(g) && g.inventory.total() < g.inventory.capacity() * 17) { this.collectJob(w, m); return; }
    }
    this.wander(w, dt);
  }
  private feedJob(w: Worker, m: Machine) {
    const g = this.g; this.claimed.add(m.id); w.job = 'feed'; w.jobMachine = m.id;
    const fail = () => { w.job = null; this.claimed.delete(m.id); w.idleT = 2; };
    const ok = this.goTo(w, WAREHOUSE_POS.x, WAREHOUSE_POS.z, () => {
      const r = m.recipe; if (!r) return fail();
      w.cargo = {}; let any = false;
      for (const k of Object.keys(r.inputs) as ItemId[]) {
        const want = m.needCap(k) - (m.inputs[k] ?? 0); const t = g.inventory.take(k, Math.max(0, want));
        if (t > 0) { w.cargo[k] = t; any = true; }
      }
      if (!any) return fail();
      w.carrying = true; g.audio.pickup();
      const v = m.stationPos(new THREE.Vector3());
      const ok2 = this.goTo(w, v.x, v.z, () => {
        for (const k of Object.keys(w.cargo) as ItemId[]) {
          const n = w.cargo[k] ?? 0; const room = Math.max(0, m.needCap(k) - (m.inputs[k] ?? 0)); const put = Math.min(room, n);
          m.inputs[k] = (m.inputs[k] ?? 0) + put; g.stats.loaded += put; if (n > put) g.inventory.add(k, n - put);
        }
        w.cargo = {}; w.carrying = false; w.job = null; this.claimed.delete(m.id); w.idleT = 0.5; g.audio.pickup();
      });
      if (!ok2) { for (const k of Object.keys(w.cargo) as ItemId[]) g.inventory.add(k, w.cargo[k] ?? 0); w.cargo = {}; w.carrying = false; fail(); }
    });
    if (!ok) fail();
  }
  private collectJob(w: Worker, m: Machine) {
    const g = this.g; this.claimed.add(m.id); w.job = 'collect'; w.jobMachine = m.id;
    const fail = () => { w.job = null; this.claimed.delete(m.id); w.idleT = 2; };
    const v = m.stationPos(new THREE.Vector3());
    const ok = this.goTo(w, v.x, v.z, () => {
      w.cargo = {};
      for (const k of Object.keys(m.outputs) as ItemId[]) { const n = m.outputs[k] ?? 0; if (n > 0) { w.cargo[k] = n; m.outputs[k] = 0; m.outTotal -= n; } }
      w.carrying = Object.keys(w.cargo).length > 0; g.audio.pickup();
      const ok2 = this.goTo(w, WAREHOUSE_POS.x, WAREHOUSE_POS.z, () => {
        for (const k of Object.keys(w.cargo) as ItemId[]) g.inventory.add(k, w.cargo[k] ?? 0);
        w.cargo = {}; w.carrying = false; w.job = null; this.claimed.delete(m.id); w.idleT = 0.5;
      });
      if (!ok2) { for (const k of Object.keys(w.cargo) as ItemId[]) g.inventory.add(k, w.cargo[k] ?? 0); w.cargo = {}; w.carrying = false; fail(); }
    });
    if (!ok) fail();
  }

  serialize() {
    return {
      next: this.nextId,
      workers: this.workers.map((w) => ({ id: w.id, name: w.name, role: w.role, eff: w.eff, salary: w.salary, machineId: w.machineId, x: w.pos.x, z: w.pos.z })),
    };
  }
  load(d: ReturnType<Employees['serialize']> | undefined) {
    for (const w of this.workers) this.group.remove(w.group);
    this.workers = []; this.claimed.clear();
    if (!d) return;
    this.nextId = d.next ?? 1;
    for (const s of d.workers) { const w = this.addWorker(s.role, s.name, s.eff, s.salary, s.id, s.x, s.z); w.machineId = s.machineId; }
  }
  /** После загрузки: восстановить связь оператор-станок */
  relink() {
    for (const w of this.workers) {
      if (w.machineId != null) { const m = this.g.factory.machines().find((x) => x.id === w.machineId); if (m) m.operatorId = w.id; else w.machineId = null; }
    }
  }
}
export { ITEMS, cellKey, keyX, keyZ, clamp };
