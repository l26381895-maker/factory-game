// Game: главный класс — рендер, цикл, состояния, связывание всех систем.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AudioSystem } from './Audio';
import { Economy } from './Economy';
import { Inventory } from './Inventory';
import { Research } from './Research';
import { World } from './World';
import { Factory } from './Factory';
import { Employees } from './Employees';
import { Input, Player, CameraRig } from './Player';
import { Interaction } from './Interaction';
import { BuildSystem } from './Build';
import { Missions, Orders } from './Missions';
import { SaveSystem, DEFAULT_SETTINGS, type Settings } from './SaveSystem';
import { Belt, Junction, Manipulator, Loader, Unloader, Container } from './ConveyorSystem';
import { Machine } from './Machines';
import type { GridThing } from './GridThing';
import {
  ITEMS, ITEM_IDS, ZONES, MACHINES, TIME_SCALE, BELT_UPGRADES, WAREHOUSE_UPGRADES, type ItemId, type ZoneId, type BuildType,
} from './data';
import { cellKey, clamp, fmtClock, fmtMoney } from './utils';

export type Mode = 'menu' | 'playing' | 'paused' | 'tablet' | 'panel';
export interface Toast { id: number; text: string; kind: 'ok' | 'info' | 'warn'; t: number }
export interface Stats {
  produced: Partial<Record<ItemId, number>>; totalProduced: number; soldCount: number; soldValue: number; beltDelivered: number; started: number; loaded: number;
  machinesBought: number; upgrades: number; ordersDone: number; contractsDone: number; hired: number; researched: number; doors: number; cratesMoved: number; beltsBuilt: number; logisticsBuilt: number;
}
const newStats = (): Stats => ({ produced: {}, totalProduced: 0, soldCount: 0, soldValue: 0, beltDelivered: 0, started: 0, loaded: 0, machinesBought: 0, upgrades: 0, ordersDone: 0, contractsDone: 0, hired: 0, researched: 0, doors: 0, cratesMoved: 0, beltsBuilt: 0, logisticsBuilt: 0 });

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly input = new Input();
  readonly player = new Player();
  readonly audio = new AudioSystem();
  world: World; factory: Factory; employees: Employees; interaction: Interaction; build: BuildSystem;
  economy = new Economy(); inventory = new Inventory(); research = new Research(); missions = new Missions(); orders = new Orders();
  stats: Stats = newStats();
  settings: Settings = SaveSystem.loadSettings();
  mode: Mode = 'menu';
  tabletTab = 'overview';
  panelTarget: GridThing | null = null;
  intro = false;
  unlockedZones = new Set<ZoneId>(['A']);
  blockVersion = 0;
  time = 480; // игровые минуты
  toasts: Toast[] = [];
  version = 0;
  powerKW = 0; beltLevel = 0; noLock = false; demo = true;
  recent: { t: number; item: ItemId; n: number }[] = [];
  private listeners = new Set<() => void>();
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null; private ao: GTAOPass | null = null;
  private lastT = performance.now(); private elapsed = 0; private uiTimer = 0; private autoTimer = 0; private boardTimer = 0; private audTimer = 0; private lodDist = 45;
  private lastHour = 8; private lastDay = 1; private lastLockChange = 0; private toastId = 1; private lastCoin = 0; saveFlash = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.78;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog(0xe4edf2, 80, 260);
    this.rig.camera.far = 520;
    this.world = new World(this, this.scene, this.renderer);
    this.factory = new Factory(this);
    this.scene.add(this.factory.group);
    this.employees = new Employees(this);
    this.scene.add(this.employees.group);
    this.interaction = new Interaction(this);
    this.build = new BuildSystem(this);
    this.audio.setVolumes({ master: this.settings.master, sfx: this.settings.sfx, ambient: this.settings.ambient, music: this.settings.music });
    this.player.onStep = (run) => this.audio.step(run);
    this.applyQuality();
    this.world.refreshGrid(this.unlockedZones);
    this.attachInput();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('pointerlockchange', () => this.onLockChange());
    document.addEventListener('pointerlockerror', () => { this.noLock = true; this.input.dragLook = true; });
    this.initDemo();
    this.resize();
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    loop();
  }

  // ---------- Подписки UI ----------
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  bump() { this.version++; this.listeners.forEach((l) => l()); }
  get day() { return Math.floor(this.time / 1440) + 1; }
  get clockStr() { return fmtClock(this.time); }
  at(cell: number) { return this.factory.at(cell); }
  beltSpeed() { return 1.6 * (1 + this.research.fx.belt + 0.25 * this.beltLevel); }
  toast(text: string, kind: Toast['kind'] = 'info') {
    this.toasts.push({ id: this.toastId++, text, kind, t: performance.now() }); if (this.toasts.length > 6) this.toasts.shift(); this.bump();
  }
  isBlockedCell(cx: number, cz: number) {
    if (this.world.isStaticBlocked(cx, cz)) return true;
    const z = this.world.zoneAt(cx, cz); if (z && !this.unlockedZones.has(z)) return true;
    const t = this.factory.at(cellKey(cx, cz));
    return !!t && !(t instanceof Belt || t instanceof Junction || t instanceof Manipulator);
  }
  nearestMachineDist() {
    let d = 1e9; for (const m of this.factory.machines()) d = Math.min(d, Math.hypot(m.centerX - this.player.pos.x, m.centerZ - this.player.pos.z) - Math.max(m.w, m.d) / 2);
    return d;
  }

  // ---------- Настройки / качество ----------
  setSettings(p: Partial<Settings>) {
    this.settings = { ...this.settings, ...p }; SaveSystem.saveSettings(this.settings);
    this.audio.setVolumes({ master: this.settings.master, sfx: this.settings.sfx, ambient: this.settings.ambient, music: this.settings.music });
    if (p.quality !== undefined || p.shadows !== undefined || p.resolution !== undefined || p.drawDistance !== undefined) this.applyQuality();
    this.bump();
  }
  resetSettings() { this.setSettings({ ...DEFAULT_SETTINGS }); }
  private applyQuality() {
    const s = this.settings; const q = s.quality;
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : 1.5);
    this.renderer.setPixelRatio(dpr * s.resolution);
    const shadowSize = q === 'low' ? 1024 : q === 'medium' ? 2048 : 4096;
    this.world.setShadows(s.shadows, shadowSize);
    this.lodDist = q === 'low' ? 30 : q === 'medium' ? 48 : 80;
    const fog = this.scene.fog as THREE.Fog; fog.near = s.drawDistance * 0.7; fog.far = s.drawDistance * 2.2;
    this.buildComposer();
    this.resize();
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
  }
  private buildComposer() {
    this.composer?.dispose(); this.composer = null; this.bloom = null; this.ao = null;
    if (this.settings.quality === 'low') return;
    const size = this.renderer.getSize(new THREE.Vector2()); const pr = this.renderer.getPixelRatio();
    const c = new EffectComposer(this.renderer); c.setPixelRatio(pr); c.setSize(size.x, size.y);
    c.addPass(new RenderPass(this.scene, this.rig.camera));
    if (this.settings.quality === 'high') {
      try {
        const ao = new GTAOPass(this.scene, this.rig.camera, size.x * pr, size.y * pr);
        ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 12 }); ao.blendIntensity = 0.85;
        c.addPass(ao); this.ao = ao;
      } catch { /* AO недоступен */ }
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.22, 0.5, 0.97); c.addPass(this.bloom);
    c.addPass(new OutputPass());
    this.composer = c;
  }
  private resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false); this.rig.camera.aspect = w / h; this.rig.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h); this.ao?.setSize(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
  }

  // ---------- Ввод ----------
  private attachInput() {
    this.input.attach(this.canvas, {
      down: (c) => this.onKey(c),
      mouse: (b) => this.onMouse(b),
      wheel: (d) => { if (this.mode === 'playing' && this.build.active) this.build.cycle(d); },
    });
  }
  private lock() {
    if (this.noLock) return;
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => { this.noLock = true; this.input.dragLook = true; }); } catch { this.noLock = true; this.input.dragLook = true; }
  }
  private onLockChange() {
    this.input.locked = document.pointerLockElement === this.canvas; this.lastLockChange = performance.now();
    if (!this.input.locked && this.mode === 'playing' && !this.noLock) { this.mode = 'paused'; this.bump(); }
  }
  private onMouse(b: number) {
    this.audio.init();
    if (this.mode !== 'playing') return;
    if (!this.input.locked && !this.noLock) { this.lock(); return; }
    if (this.build.active && b === 0 && this.build.type !== 'belt') this.build.place();
  }
  private onKey(c: string) {
    this.audio.init();
    if (this.mode === 'menu') return;
    if (c === 'Escape') {
      if (performance.now() - this.lastLockChange < 200) return;
      if (this.mode === 'playing') this.pause(); else if (this.mode === 'paused') { if (!this.intro) this.resume(); } else if (this.mode === 'tablet') this.closeTablet(); else if (this.mode === 'panel') this.closePanel();
      return;
    }
    if (c === 'Tab') { if (this.mode === 'playing') this.openTablet(); else if (this.mode === 'tablet') this.closeTablet(); return; }
    if (c === 'F5') { this.saveGame(true); return; }
    if (this.mode === 'panel' && (c === 'KeyF' || c === 'KeyE')) { this.closePanel(); return; }
    if (this.mode !== 'playing') return;
    switch (c) {
      case 'KeyE': this.interaction.use(); break;
      case 'KeyF': this.interaction.use2(); break;
      case 'KeyB': this.build.toggle(); break;
      case 'KeyR': if (this.build.active) this.build.rotate(); break;
      case 'KeyZ': if (this.build.active) this.build.cycle(-1); break;
      case 'KeyX': if (this.build.active) this.build.cycle(1); break;
      case 'KeyG': this.interaction.drop(); break;
      default:
        if (this.build.active && /^Digit[0-9]$/.test(c)) { const n = parseInt(c.slice(5), 10); this.build.select(n === 0 ? 9 : n - 1); }
    }
  }

  // ---------- Режимы ----------
  startPlaying() { this.audio.init(); this.audio.startMusic(); this.mode = 'playing'; this.lock(); this.bump(); }
  pause() { if (this.mode !== 'playing') return; this.mode = 'paused'; if (document.pointerLockElement) document.exitPointerLock(); this.bump(); }
  resume() { this.intro = false; this.mode = 'playing'; this.lock(); this.bump(); }
  openTablet(tab?: string) {
    if (this.mode !== 'playing' && this.mode !== 'panel') return;
    if (tab) this.tabletTab = tab;
    this.mode = 'tablet'; if (document.pointerLockElement) document.exitPointerLock(); this.audio.click(); this.bump();
  }
  closeTablet() { this.mode = 'playing'; this.lock(); this.audio.click(); this.bump(); }
  openPanel(t: GridThing) { if (this.mode !== 'playing') return; this.panelTarget = t; this.mode = 'panel'; if (document.pointerLockElement) document.exitPointerLock(); this.audio.click(); this.bump(); }
  closePanel() { this.mode = 'playing'; this.panelTarget = null; this.lock(); this.audio.click(); this.bump(); }
  toMenu() {
    if (!this.demo) this.saveGame(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.build.active = false; this.mode = 'menu'; this.panelTarget = null; this.interaction.clearHeld(); this.initDemo(); this.bump();
  }

  // ---------- Новая игра / сохранение ----------
  private resetState() {
    this.factory.clear(); this.economy = new Economy(); this.inventory = new Inventory(); this.research = new Research(); this.missions = new Missions(); this.orders = new Orders();
    this.stats = newStats(); this.unlockedZones = new Set<ZoneId>(['A']); this.world.lockAll(); this.world.refreshGrid(this.unlockedZones);
    this.employees.load(undefined); this.employees.genCandidates(); this.beltLevel = 0; this.time = 480; this.lastHour = 8; this.lastDay = 1; this.recent = [];
    this.interaction.clearHeld(); this.toasts = []; this.blockVersion++;
    this.player.pos.set(-24, 0, 6); this.player.vel.set(0, 0, 0); this.player.tYaw = this.player.yaw = -Math.PI / 2; this.player.tPitch = this.player.pitch = 0; this.player.walked = 0; this.player.lookedDelta = 0;
  }
  newGame() {
    this.resetState(); this.demo = false;
    const inv = this.inventory; inv.add('iron', 40); inv.add('copper', 12); inv.add('plastic', 12); inv.add('aluminum', 6); inv.add('chips', 6);
    this.factory.place('lathe', -16, 2, 0, { free: true });
    this.orders.update(this, 99);
    this.intro = true; this.startPlaying(); this.mode = 'paused'; if (document.pointerLockElement) document.exitPointerLock(); this.bump();
  }
  serialize() {
    return {
      v: 1, time: this.time, economy: this.economy.serialize(), inventory: this.inventory.serialize(), research: this.research.serialize(), missions: this.missions.serialize(),
      orders: this.orders.serialize(), employees: this.employees.serialize(), factory: this.factory.serialize(), zones: [...this.unlockedZones], stats: this.stats, beltLevel: this.beltLevel,
      player: { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw },
    };
  }
  saveGame(manual: boolean) {
    if (this.demo) return false;
    const ok = SaveSystem.save(this.serialize());
    this.saveFlash = performance.now();
    if (manual) { this.toast(ok ? 'Игра сохранена' : 'Не удалось сохранить', ok ? 'ok' : 'warn'); this.audio.click(); }
    this.bump(); return ok;
  }
  hasSave() { return SaveSystem.has(); }
  loadGame(): boolean {
    const d = SaveSystem.load<ReturnType<Game['serialize']>>(); if (!d) return false;
    this.resetState(); this.demo = false;
    this.time = d.time ?? 480; this.lastHour = Math.floor(this.time / 60) % 24; this.lastDay = this.day;
    this.economy.load(d.economy); this.inventory.load(d.inventory); this.research.load(d.research); this.missions.load(d.missions); this.orders.load(d.orders);
    this.unlockedZones = new Set<ZoneId>(['A', ...((d.zones ?? []) as ZoneId[])]);
    for (const z of this.unlockedZones) if (z !== 'A') this.world.unlockZone(z);
    this.world.refreshGrid(this.unlockedZones);
    this.stats = { ...newStats(), ...d.stats }; this.beltLevel = d.beltLevel ?? 0;
    this.factory.load(d.factory as Array<Record<string, unknown>>);
    this.employees.load(d.employees); this.employees.relink();
    if (d.player) { this.player.pos.set(d.player.x, 0, d.player.z); this.player.tYaw = this.player.yaw = d.player.yaw; }
    this.orders.update(this, 99);
    this.startPlaying(); this.toast('Сохранение загружено', 'ok');
    return true;
  }
  deleteSave() { SaveSystem.clear(); this.bump(); }

  // ---------- Демо-завод для главного меню ----------
  private initDemo() {
    this.resetState(); this.demo = true; this.economy.money = 1e7;
    const f = this.factory;
    const belts = (x0: number, x1: number, z: number, r = 0) => { for (let x = x0; x <= x1; x++) f.place('belt', x, z, r, { free: true }); };
    const L1 = f.place('loader', -27, -7, 0, { free: true }) as Loader; L1.setItem('iron');
    belts(-25, -20, -6);
    const fur = f.place('furnace', -19, -7, 0, { free: true }) as Machine; fur.enabled = true;
    belts(-16, -12, -6);
    const pr = f.place('press', -11, -7, 0, { free: true }) as Machine; pr.enabled = true;
    belts(-8, -6, -6);
    f.place('unloader', -5, -7, 0, { free: true });
    const L2 = f.place('loader', -27, 5, 0, { free: true }) as Loader; L2.setItem('iron');
    belts(-25, -21, 6);
    const lt = f.place('lathe', -20, 5, 0, { free: true }) as Machine; lt.enabled = true;
    belts(-17, -14, 6);
    f.place('splitter', -13, 6, 0, { free: true });
    belts(-12, -9, 6);
    f.place('unloader', -8, 5, 0, { free: true });
    f.place('belt', -13, 7, 1, { free: true }); f.place('belt', -13, 8, 1, { free: true }); f.place('container', -14, 9, 0, { free: true });
    f.place('belt', -13, 5, 3, { free: true }); f.place('belt', -13, 4, 3, { free: true }); f.place('belt', -13, 3, 3, { free: true }); f.place('unloader', -14, 1, 0, { free: true });
    const dr = f.place('drill', -3, 5, 0, { free: true }) as Machine; dr.enabled = true;
    const op = this.employees.addWorker('operator', 'Алексей', 1.1, 95, undefined, -18, 8); this.employees.assign(op.id, lt.id);
    this.employees.addWorker('loader', 'Мария', 1, 80, undefined, -22, 0); this.employees.addWorker('mechanic', 'Игорь', 1, 110, undefined, -10, 2);
    this.employees.addWorker('engineer', 'Ольга', 1, 160, undefined, -6, -3);
    this.world.crates.forEach((c) => { c.held = false; });
  }

  // ---------- Экономика / действия ----------
  onProduced(item: ItemId, n: number, _m: Machine) {
    this.stats.produced[item] = (this.stats.produced[item] ?? 0) + n; this.stats.totalProduced += n;
    this.recent.push({ t: this.elapsed, item, n });
  }
  onFault(m: Machine) {
    this.audio.warn(); this.toast(`⚠ Авария: ${m.def.name}`, 'warn');
  }
  ratePerMin(item?: ItemId) {
    const now = this.elapsed; let s = 0;
    for (const r of this.recent) if (now - r.t <= 60 && (!item || r.item === item)) s += r.n;
    return s * (60 / Math.min(60, Math.max(10, now)));
  }
  sellValue(item: ItemId) {
    return this.economy.sellPrice(item) * (1 + this.research.fx.quality + this.factory.qualityBonus(item) + this.employees.managerBonus());
  }
  sellItem(item: ItemId): number {
    const v = this.sellValue(item); this.economy.earn(v, 'sales', ITEMS[item].name, this.time);
    this.stats.soldCount++; this.stats.soldValue += v;
    const now = performance.now(); if (now - this.lastCoin > 180) { this.lastCoin = now; if (!this.demo) this.audio.coin(); }
    return v;
  }
  sellStock(item: ItemId, n: number) {
    const t = this.inventory.take(item, n); let sum = 0;
    for (let i = 0; i < t; i++) { const v = this.sellValue(item); sum += v; this.economy.earn(v, 'sales', ITEMS[item].name, this.time); }
    this.stats.soldCount += t; this.stats.soldValue += sum;
    if (t > 0) { this.audio.coin(); this.bump(); }
    return sum;
  }
  buyRaw(item: ItemId, n: number): string | null {
    const room = this.inventory.capacity() - this.inventory.get(item); const k = Math.min(n, room);
    if (k <= 0) return 'Склад переполнен';
    const cost = this.economy.buyPrice(item) * k;
    if (!this.economy.spend(cost, 'purchases', `${ITEMS[item].name} ×${k}`, this.time)) { this.audio.error(); return 'Недостаточно средств'; }
    this.inventory.add(item, k); this.audio.coin(); this.bump(); return null;
  }
  buyZone(id: ZoneId) {
    const z = ZONES.find((q) => q.id === id)!;
    if (this.unlockedZones.has(id)) { this.toast('Зона уже открыта', 'info'); return; }
    if (!this.economy.spend(z.cost, 'machines', `Расширение: ${z.name}`, this.time)) { this.toast(`Нужно ${fmtMoney(z.cost)}`, 'warn'); this.audio.error(); return; }
    this.unlockedZones.add(id); this.world.unlockZone(id); this.blockVersion++; this.audio.chime(); this.toast(`Открыта зона: ${z.name}`, 'ok'); this.bump();
  }
  startResearch(id: string): string | null {
    const r = this.research.def(id);
    if (this.research.current) return 'Уже идёт исследование';
    if (!this.research.available(r)) return 'Недоступно';
    if (!this.economy.spend(r.cost, 'research', r.name, this.time)) return 'Недостаточно средств';
    this.research.start(id); this.audio.click(); this.bump(); return null;
  }
  upgradeBelt(): string | null {
    if (this.beltLevel >= 3) return 'Максимум';
    if (!this.economy.spend(BELT_UPGRADES[this.beltLevel + 1], 'machines', 'Улучшение конвейеров', this.time)) return 'Недостаточно средств';
    this.beltLevel++; this.stats.upgrades++; this.audio.build(); this.bump(); return null;
  }
  upgradeWarehouse(): string | null {
    if (this.inventory.capLevel >= 3) return 'Максимум';
    if (!this.economy.spend(WAREHOUSE_UPGRADES[this.inventory.capLevel + 1], 'machines', 'Расширение склада', this.time)) return 'Недостаточно средств';
    this.inventory.capLevel++; this.stats.upgrades++; this.audio.build(); this.bump(); return null;
  }
  teleportTo(m: Machine) {
    const v = m.stationPos(new THREE.Vector3()); this.player.pos.set(v.x, 0, v.z);
    const dx = m.centerX - v.x, dz = m.centerZ - v.z; this.player.tYaw = this.player.yaw = Math.atan2(-dx, -dz); this.player.tPitch = this.player.pitch = -0.2;
    if (this.mode === 'tablet') this.closeTablet();
  }
  /** Установка зарплаты/обслуживания в конце дня */
  private endOfDay() {
    const sal = this.employees.dailySalaries();
    let maint = 0; for (const m of this.factory.machines()) maint += MACHINES[m.type].cost * 0.008;
    maint *= 1 - this.research.fx.maint;
    if (!this.demo) {
      if (sal > 0) this.economy.force(sal, 'salaries', 'Зарплаты за день', this.time);
      if (maint > 0) this.economy.force(maint, 'maintenance', 'Обслуживание станков', this.time);
      const net = this.economy.todayIncome - this.economy.todayExpense;
      this.economy.endDay(this.lastDay);
      this.toast(`День ${this.lastDay} завершён · чистая прибыль ${fmtMoney(net)}`, net >= 0 ? 'ok' : 'warn');
      this.employees.genCandidates();
      this.saveGame(false);
    }
  }

  // ---------- Основной цикл ----------
  private frame() {
    const nowT = performance.now(); const dt = Math.min(0.05, (nowT - this.lastT) / 1000); this.lastT = nowT; this.elapsed += dt;
    const mode = this.mode; const cam = this.rig.camera;
    if (mode === 'menu') this.rig.orbit(this.elapsed, window.innerWidth / window.innerHeight);
    else {
      this.player.update(mode === 'paused' ? 0 : dt, this.input, this.world, mode === 'playing', this.settings.sensitivity, mode === 'playing');
      this.rig.follow(this.player, dt, this.settings.fov, this.settings.bob);
    }
    if (mode !== 'paused') this.step(dt, mode);
    // сброс перетаскивания
    if (!this.input.mouseDown.has(0)) this.build.releaseDrag();
    this.uiTimer -= dt; if (this.uiTimer <= 0) { this.uiTimer = mode === 'menu' ? 1 : 0.25; this.bump(); }
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, cam);
  }

  private step(dt: number, mode: Mode) {
    const cam = this.rig.camera;
    // время
    this.time += dt * TIME_SCALE;
    const hour = Math.floor(this.time / 60) % 24;
    if (hour !== this.lastHour) { this.lastHour = hour; this.economy.tickMarket(); }
    if (this.day !== this.lastDay) { this.endOfDay(); this.lastDay = this.day; }

    this.factory.update(dt, cam.position, this.lodDist);
    this.employees.update(dt);
    this.world.update(dt, this.player.pos, this.build.active && mode === 'playing');
    // питание
    let kw = 0; for (const m of this.factory.machines()) kw += m.powerKW; this.powerKW = kw;
    if (mode !== 'menu') {
      const done = this.research.update(dt, this.employees.researchBonus());
      if (done) { this.stats.researched++; this.toast(`Исследование завершено: ${this.research.def(done).name}`, 'ok'); this.audio.chime(); this.bump(); }
      this.orders.update(this, dt); this.missions.update(this, dt);
      this.interaction.update(dt); this.build.update(dt);
      this.autoTimer += dt;
      if (this.autoTimer > 60) { this.autoTimer = 0; if (this.settings.autosave && !this.demo) { this.saveGame(false); } }
    }
    // табло
    this.boardTimer -= dt;
    if (this.boardTimer <= 0) {
      this.boardTimer = 1;
      const ms = this.factory.machines(); const run = ms.filter((m) => m.state === 'working').length;
      this.world.updateBoard([
        { title: 'Баланс', value: this.demo ? '$ ———' : fmtMoney(this.economy.money), color: '#8fd9a8' },
        { title: 'Чистая прибыль за день', value: this.demo ? '—' : fmtMoney(this.economy.todayIncome - this.economy.todayExpense), color: '#ffd25e' },
        { title: 'Станков работает', value: `${run} / ${ms.length}`, color: '#6cc9e8' },
        { title: 'Выпуск в минуту', value: `${this.ratePerMin().toFixed(0)} шт.`, color: '#ff9a4d' },
        { title: 'Нагрузка сети', value: `${this.powerKW.toFixed(0)} кВт`, color: '#ff8a8a' },
      ], `День ${this.day} · ${this.clockStr}`);
    }
    // звук
    this.audTimer -= dt;
    if (this.audTimer <= 0) { this.audTimer = 0.2; this.updateAudio(); }
    this.audio.updateMusic(dt);
    void clamp;
  }

  private updateAudio() {
    let motor = 0, furnace = 0, robot = 0, belt = 0; const p = this.player.pos;
    for (const m of this.factory.machines()) {
      const w = m.state === 'working' ? 1 : m.state === 'idle' ? 0.12 : 0; if (w === 0) continue;
      const d = Math.hypot(p.x - m.centerX, p.z - m.centerZ); const a = Math.max(0, 1 - d / 28) * w;
      if (m.type === 'furnace') furnace += a; else if (m.type === 'robot' || m.type === 'printer' || m.type === 'cutter' || m.type === 'packer') { robot += a; motor += a * 0.4; } else motor += a * 0.6;
    }
    let cnt = 0; for (const t of this.factory.things) { if (t instanceof Belt && t.items.length) { const d = Math.hypot(p.x - t.cx, p.z - t.cz); if (d < 18) cnt += 1 - d / 18; } }
    belt = cnt / 14;
    this.audio.setActivity({ motor, furnace, belt, press: 0, robot });
  }

  // ---------- Помощники для UI ----------
  buildTypes(): BuildType[] { return []; }
  get machinesWorking() { return this.factory.machines().filter((m) => m.state === 'working').length; }
  allItems() { return ITEM_IDS; }
  isLogistic(t: GridThing) { return t instanceof Loader || t instanceof Unloader || t instanceof Container || t instanceof Junction; }
}
