// Machines: станки с состояниями, рецептами, улучшениями, авариями и анимацией.
import * as THREE from 'three';
import { GridThing } from './GridThing';
import type { Game } from './Game';
import { MACHINES, ITEMS, KWH_PRICE, TIME_SCALE, MAX_UPGRADE, type MachineDef, type MachineType, type MState, type ItemId, type ItemBag, type Recipe } from './data';
import { buildMachineModel, STATE_COLORS, type MModel } from './MachineModels';
import { box, M } from './ModelKit';
import { clamp, damp, DIRX, DIRZ } from './utils';

export type UpgradeKind = 'speed' | 'energy' | 'quality';
export const UPGRADE_NAMES: Record<UpgradeKind, string> = { speed: 'Скорость', energy: 'Энергоэффективность', quality: 'Качество' };
export const STATE_NAMES: Record<MState, string> = {
  off: 'Выключена', idle: 'Ожидает сырьё', working: 'Работает', producing: 'Производит продукцию', overload: 'Перегружена', fault: 'Неисправна',
};

export class Machine extends GridThing {
  readonly type: MachineType;
  def: MachineDef;
  recipeIdx = 0;
  enabled = false;
  state: MState = 'off';
  reason = 'Выключен';
  progress = 0;
  inputs: ItemBag = {};
  outputs: ItemBag = {};
  outTotal = 0; outCap = 12;
  lv: Record<UpgradeKind, number> = { speed: 0, energy: 0, quality: 0 };
  overclock = 1; heat = 0; wear = 0; fault = false; overheated = false;
  operatorId: number | null = null; operatorPresent = false;
  flash = 0; k = 0; powerKW = 0; speedNow = 1;
  filter: ItemId | null = null; buffer: ItemId | null = null; sortT = 0; blocked = 0;
  rate = 0; private rateAcc = 0; private rateT = 0;
  model: MModel; detail = new THREE.Group(); proxy: THREE.Mesh;
  private outTimer = 0; private t = Math.random() * 10; far = false;
  totalProduced = 0;

  constructor(type: MachineType, cx: number, cz: number, rot: number) {
    const def = MACHINES[type];
    super(cx, cz, rot, def.w, def.d, );
    this.type = type; this.def = def; this.height = def.h;
    this.producerTarget = !!def.sorter;
    this.updateBox();
    this.model = buildMachineModel(type);
    this.group = new THREE.Group();
    if (def.sorter) this.model.group.rotation.y = Math.PI / 2;
    this.detail.add(this.model.group);
    this.group.add(this.detail);
    this.proxy = box(def.w - 0.2, def.h, def.d - 0.2, M(def.color, 0.7), 0, def.h / 2, 0, 0.1); this.proxy.visible = false; this.proxy.castShadow = false;
    this.group.add(this.proxy);
    this.group.position.set(this.centerX, 0, this.centerZ);
    this.group.rotation.y = -rot * Math.PI / 2;
    if (def.sorter) this.proxy.rotation.y = Math.PI / 2;
  }

  title() { return this.def.name; }
  get recipe(): Recipe | null { return this.def.recipes[this.recipeIdx] ?? null; }
  /** Видимое состояние */
  get shown(): MState { return this.state === 'working' && this.flash > 0 ? 'producing' : this.state; }
  stationPos(out: THREE.Vector3) {
    const fx = -DIRZ[this.rot], fz = DIRX[this.rot]; const half = this.def.d / 2 + 0.9;
    return out.set(this.centerX + fx * half, 0, this.centerZ + fz * half);
  }
  facing() { return Math.atan2(DIRZ[this.rot], -DIRX[this.rot]) ; }

  needCap(item: ItemId) { const n = this.recipe?.inputs[item] ?? 0; return Math.max(3, n * 3); }
  speedMult(g: Game) {
    const op = this.operatorPresent ? 0.25 * g.employees.efficiencyOf(this.operatorId) : 0;
    return (1 + 0.12 * this.lv.speed + g.research.fx.speed) * this.overclock * (1 + op);
  }
  energyFactor(g: Game) { return 1 - Math.min(0.8, 0.08 * this.lv.energy + g.research.fx.energy + g.employees.energyBonus()); }
  perMinute(g: Game) { const r = this.recipe; if (!r) return 0; const n = Object.values(r.outputs).reduce((s, v) => s + (v ?? 0), 0); return (n / r.time) * 60 * this.speedMult(g); }
  upgradeCost(k: UpgradeKind) { return Math.round(this.def.cost * 0.35 * (this.lv[k] + 1)); }
  repairCost() { return Math.round(40 + this.def.cost * 0.02); }

  // ----- Ввод / вывод -----
  accept(item: ItemId, _at: number, _from: number): boolean {
    if (this.def.sorter) {
      if (!this.enabled || this.fault || this.buffer) return false;
      this.buffer = item; this.sortT = 0; return true;
    }
    if (this.fault) return false;
    const need = this.recipe?.inputs[item]; if (!need) return false;
    if ((this.inputs[item] ?? 0) >= this.needCap(item)) return false;
    this.inputs[item] = (this.inputs[item] ?? 0) + 1;
    this.gameRef!.stats.loaded++;
    return true;
  }
  gameRef: Game | null = null;
  onAdded(g: Game) { this.gameRef = g; }
  firstOut(): ItemId | null { for (const k of Object.keys(this.outputs) as ItemId[]) if ((this.outputs[k] ?? 0) > 0) return k; return null; }
  peek() { return this.def.sorter ? null : this.firstOut(); }
  take() { const i = this.firstOut(); if (!i || this.def.sorter) return null; this.outputs[i]! -= 1; this.outTotal--; return i; }

  /** Загрузить сырьё со склада */
  loadFromStock(g: Game): number {
    const r = this.recipe; if (!r) return 0; let n = 0;
    for (const k of Object.keys(r.inputs) as ItemId[]) {
      const want = this.needCap(k) - (this.inputs[k] ?? 0);
      if (want <= 0) continue;
      const t = g.inventory.take(k, want);
      if (t > 0) { this.inputs[k] = (this.inputs[k] ?? 0) + t; n += t; g.stats.loaded += t; }
    }
    return n;
  }
  returnInputs(g: Game) { for (const k of Object.keys(this.inputs) as ItemId[]) { const v = this.inputs[k] ?? 0; if (v > 0) g.inventory.add(k, v); } this.inputs = {}; }
  collectOutput(g: Game): number {
    let n = 0;
    for (const k of Object.keys(this.outputs) as ItemId[]) {
      const v = this.outputs[k] ?? 0; if (v <= 0) continue;
      const a = g.inventory.add(k, v); this.outputs[k] = v - a; this.outTotal -= a; n += a;
    }
    return n;
  }
  setRecipe(i: number, g: Game) {
    if (i === this.recipeIdx || !this.def.recipes[i]) return;
    this.returnInputs(g); this.progress = 0; this.recipeIdx = i;
  }
  setPower(on: boolean, g: Game) {
    if (this.enabled === on) return;
    this.enabled = on;
    if (on) { g.stats.started++; g.audio.start(); } else g.audio.stop();
  }
  repair() { this.fault = false; this.wear = 0; this.heat = 0; this.overheated = false; }

  update(dt: number, g: Game) {
    this.gameRef = g; this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.operatorPresent = g.employees.operatorAtStation(this);
    const sm = this.speedMult(g); this.speedNow = sm;
    const ef = this.energyFactor(g);
    let kw = 0;

    if (!this.enabled) { this.state = 'off'; this.reason = 'Выключен'; }
    else if (this.fault) { this.state = 'fault'; this.reason = 'Неисправность — нужен ремонт'; }
    else if (this.def.sorter) {
      if (this.buffer) {
        this.sortT += dt * sm;
        if (this.sortT >= 0.4) {
          const matched = !this.filter || this.filter === this.buffer;
          if (this.tryOutput(g, this.buffer, matched ? ['front'] : ['left', 'right'])) { this.buffer = null; this.blocked = 0; this.flash = 0.2; }
          else this.blocked += dt;
        }
        if (this.blocked > 1.5) { this.state = 'overload'; this.reason = 'Выход заблокирован'; } else { this.state = 'working'; this.reason = 'Сортирует'; }
        kw = this.def.power * ef;
      } else { this.state = 'idle'; this.reason = 'Ожидает предметы'; kw = this.def.power * ef * 0.12; }
    } else {
      const r = this.recipe!;
      // Нагрев при разгоне
      if (this.overclock > 1 && this.state === 'working') this.heat = Math.min(100, this.heat + (this.overclock - 1) * 16 * dt);
      else this.heat = Math.max(0, this.heat - 7 * dt);
      if (this.heat >= 100) this.overheated = true;
      if (this.overheated && this.heat < 35) this.overheated = false;

      if (this.overheated) { this.state = 'overload'; this.reason = 'Перегрев — остывает'; kw = this.def.power * ef * 0.3; }
      else if (this.progress > 0) {
        this.state = 'working'; this.reason = `Производит: ${r.name}`;
        this.progress += dt * sm;
        this.wear = Math.min(100, this.wear + dt * 0.12 * this.overclock);
        const chance = 0.0035 * (1 + this.wear / 50) * this.overclock * this.overclock * (this.operatorPresent ? 0.5 : 1) * (1 - g.employees.faultReduction());
        if (Math.random() < chance * dt) { this.fault = true; g.onFault(this); }
        if (this.progress >= r.time) {
          this.progress = 0; this.flash = 0.7;
          for (const k of Object.keys(r.outputs) as ItemId[]) { const n = r.outputs[k] ?? 0; this.outputs[k] = (this.outputs[k] ?? 0) + n; this.outTotal += n; this.totalProduced += n; this.rateAcc += n; g.onProduced(k, n, this); }
        }
        kw = this.def.power * ef * Math.pow(this.overclock, 1.4);
      } else if (this.outTotal >= this.outCap) { this.state = 'overload'; this.reason = 'Выход переполнен — заберите продукцию'; kw = this.def.power * ef * 0.15; }
      else {
        let missing: ItemId | null = null;
        for (const k of Object.keys(r.inputs) as ItemId[]) if ((this.inputs[k] ?? 0) < (r.inputs[k] ?? 0)) { missing = k; break; }
        if (!missing) {
          for (const k of Object.keys(r.inputs) as ItemId[]) this.inputs[k] = (this.inputs[k] ?? 0) - (r.inputs[k] ?? 0);
          this.progress = 0.0001; this.state = 'working';
        } else { this.state = 'idle'; this.reason = `Нужно сырьё: ${ITEMS[missing].name}`; kw = this.def.power * ef * 0.12; }
        if (this.state === 'working') kw = this.def.power * ef;
      }
    }
    this.powerKW = kw;
    if (kw > 0) g.economy.power(kw * (dt * TIME_SCALE / 60) * KWH_PRICE);

    // Выдача продукции
    if (!this.def.sorter && this.outTotal > 0) {
      this.outTimer += dt * (g.beltSpeed() / 1.6);
      if (this.outTimer > 0.3) { const i = this.firstOut(); if (i && this.tryOutput(g, i)) { this.outputs[i]! -= 1; this.outTotal--; this.outTimer = 0; } }
    }
    // Производительность (EMA)
    this.rateT += dt;
    if (this.rateT >= 5) { this.rate = damp(this.rate, (this.rateAcc / this.rateT) * 60, 1.2, 1); this.rateT = 0; this.rateAcc = 0; }

    // Визуал
    const sh = this.shown;
    const target = this.state === 'working' ? 1 : 0;
    this.k = damp(this.k, target, 3.5, dt);
    const blink = this.state === 'fault' || this.state === 'overload' ? (Math.sin(this.t * 8) > 0 ? 1 : 0.15) : 1;
    const col = STATE_COLORS[sh];
    this.model.lamp.color.setHex(col); this.model.lamp.emissive.setHex(col); this.model.lamp.emissiveIntensity = (sh === 'off' ? 0.25 : 1.6) * blink;
    const scr = this.state === 'fault' ? 0xff5a5a : this.state === 'off' ? 0x4a525a : 0x6cc9e8;
    this.model.screen.color.setHex(scr); this.model.screen.emissive.setHex(scr);
    if (!this.far) {
      const ev = this.model.anim(dt, this.t, this.k, this.state);
      if (ev) {
        const d = Math.hypot(g.player.pos.x - this.centerX, g.player.pos.z - this.centerZ); const vol = clamp(1 - d / 32, 0, 1);
        if (vol > 0.03) { if (ev === 'thump') g.audio.thump(vol); else if (ev === 'clank') g.audio.clank(vol); else if (ev === 'servo') g.audio.servo(vol); }
      }
    }
  }
  setLOD(far: boolean) { this.far = far; this.detail.visible = !far; this.proxy.visible = far; }

  upgrade(k: UpgradeKind, g: Game): string | null {
    if (this.lv[k] >= MAX_UPGRADE) return 'Максимальный уровень';
    if (!g.economy.spend(this.upgradeCost(k), 'machines', `Улучшение: ${UPGRADE_NAMES[k]}`, g.time)) return 'Недостаточно средств';
    this.lv[k]++; g.stats.upgrades++; return null;
  }
  serialize() {
    return {
      x: this.cx, z: this.cz, r: this.rot, recipe: this.recipeIdx, enabled: this.enabled, inputs: this.inputs, outputs: this.outputs, lv: this.lv,
      overclock: this.overclock, wear: this.wear, fault: this.fault, operatorId: this.operatorId, filter: this.filter, progress: this.progress, total: this.totalProduced,
    };
  }
}
