// Interaction: наведение на объекты, подсказки, действия по E / F, ящики.
import * as THREE from 'three';
import type { Game } from './Game';
import type { GridThing } from './GridThing';
import { Machine, STATE_NAMES } from './Machines';
import { Loader, Unloader, Container, Junction, Belt, Manipulator } from './ConveyorSystem';
import { ITEMS, ITEM_IDS, type ItemId } from './data';
import type { Crate, Interactable } from './World';
import { fmtMoney } from './utils';

export interface Target {
  kind: 'thing' | 'static' | 'crate'; name: string; prompt: string; prompt2?: string; info?: string; dist: number; box: THREE.Box3;
  thing?: GridThing; inter?: Interactable; crate?: Crate;
}

export class Interaction {
  target: Target | null = null;
  held: Crate | null = null;
  private ray = new THREE.Ray();
  private hit = new THREE.Vector3();
  private sel = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(0xffd25e));

  constructor(private g: Game) { g.scene.add(this.sel); this.sel.visible = false; (this.sel.material as THREE.LineBasicMaterial).depthTest = false; this.sel.renderOrder = 999; }

  update(dt: number) {
    const g = this.g; const cam = g.rig.camera;
    this.ray.origin.copy(cam.position); cam.getWorldDirection(this.ray.direction);
    // удерживаемый ящик
    if (this.held) {
      const f = this.ray.direction; const m = this.held.mesh;
      m.position.set(cam.position.x + f.x * 1.15, cam.position.y - 0.45 + f.y * 0.5, cam.position.z + f.z * 1.15);
      m.rotation.y = g.player.yaw; this.g.world.updateCrateBox(this.held);
    }
    let best: Target | null = null; const maxD = g.build.active ? 0 : 4.6;
    if (maxD > 0 && g.mode === 'playing') {
      for (const it of g.world.interactables) {
        if (this.ray.intersectBox(it.box, this.hit)) {
          const d = this.hit.distanceTo(this.ray.origin);
          if (d < maxD && (!best || d < best.dist)) best = { kind: 'static', name: it.name(), prompt: it.prompt(), prompt2: it.prompt2?.(), dist: d, box: it.box, inter: it };
        }
      }
      if (!this.held) for (const c of g.world.crates) {
        if (c.held) continue;
        if (this.ray.intersectBox(c.box, this.hit)) {
          const d = this.hit.distanceTo(this.ray.origin);
          if (d < maxD && (!best || d < best.dist)) best = { kind: 'crate', name: `Ящик: ${ITEMS[c.item].name} ×${c.qty}`, prompt: 'Нажмите E, чтобы взять ящик', dist: d, box: c.box, crate: c };
        }
      }
      const r = g.factory.raycast(this.ray, maxD);
      if (r && (!best || r.dist < best.dist)) best = this.describe(r.thing, r.dist);
    }
    if (this.held && !best) best = { kind: 'static', name: `Ящик: ${ITEMS[this.held.item].name} ×${this.held.qty}`, prompt: 'Нажмите E, чтобы поставить ящик', dist: 0, box: new THREE.Box3() };
    else if (this.held && best && best.kind !== 'thing' && best.inter?.id !== 'warehouse') best = { kind: 'static', name: `Ящик: ${ITEMS[this.held.item].name} ×${this.held.qty}`, prompt: 'Нажмите E, чтобы поставить ящик', dist: 0, box: new THREE.Box3() };
    this.target = best;
    if (best && best.dist > 0) { this.sel.box.copy(best.box).expandByScalar(0.06); this.sel.visible = true; } else this.sel.visible = false;
    void dt;
  }

  private describe(t: GridThing, dist: number): Target {
    const g = this.g; const base = { kind: 'thing' as const, dist, box: t.box, thing: t, name: t.title() };
    if (this.held) {
      return { ...base, prompt: t instanceof Machine ? 'Нажмите E, чтобы загрузить ящик в станок' : t instanceof Container ? 'Нажмите E, чтобы положить ящик в контейнер' : t instanceof Unloader ? 'Нажмите E, чтобы выгрузить ящик' : 'Нажмите E, чтобы поставить ящик' };
    }
    if (t instanceof Machine) {
      const p = t.fault ? `Нажмите E, чтобы отремонтировать (${fmtMoney(t.repairCost())})` : t.enabled ? 'Нажмите E, чтобы остановить станок' : 'Нажмите E, чтобы запустить станок';
      return { ...base, prompt: p, prompt2: 'F — панель управления', info: `${STATE_NAMES[t.shown]} · ${t.reason}` };
    }
    if (t instanceof Loader) return { ...base, prompt: `Нажмите E, чтобы сменить сырьё (${ITEMS[t.item].name})`, prompt2: 'F — настройки', info: t.status === 'empty' ? 'Нет сырья на складе' : 'Подаёт сырьё на конвейер' };
    if (t instanceof Unloader) return { ...base, prompt: `Нажмите E: режим — ${t.mode === 'sell' ? 'ПРОДАЖА' : 'НА СКЛАД'} (переключить)`, prompt2: 'F — настройки', info: `Принято: ${t.received} · Выручка ${fmtMoney(t.earned)}` };
    if (t instanceof Container) return { ...base, prompt: 'Нажмите E, чтобы забрать всё на склад', prompt2: 'F — содержимое', info: `Заполнено ${t.total}/${t.cap}` };
    if (t instanceof Junction) return { ...base, prompt: t.type === 'sortbelt' ? `Нажмите E, чтобы сменить фильтр (${t.filter ? ITEMS[t.filter].name : 'все'})` : 'Режим-постройка: ПКМ — удалить', info: 'Логистический узел' };
    if (t instanceof Belt) return { ...base, prompt: 'B — режим строительства', info: `Предметов на ленте: ${t.items.length}` };
    if (t instanceof Manipulator) return { ...base, prompt: 'B — режим строительства', info: t.held ? `Держит: ${ITEMS[t.held].name}` : 'Ожидает предмет' };
    void g;
    return { ...base, prompt: '' };
  }

  /** Клавиша E */
  use() {
    const g = this.g; const t = this.target;
    if (this.held) {
      const h = this.held;
      if (t?.inter?.id === 'warehouse') { const a = g.inventory.add(h.item, h.qty); g.toast(`На склад: ${ITEMS[h.item].name} ×${a}`, 'ok'); g.audio.pickup(); g.world.removeCrate(h); this.held = null; return; }
      if (t?.thing) {
        const m = t.thing; let moved = 0;
        if (m instanceof Machine) { const r = m.recipe; if (r && r.inputs[h.item]) { const room = m.needCap(h.item) - (m.inputs[h.item] ?? 0); moved = Math.max(0, Math.min(room, h.qty)); m.inputs[h.item] = (m.inputs[h.item] ?? 0) + moved; g.stats.loaded += moved; } else { g.toast('Станку не нужен этот материал', 'warn'); g.audio.error(); return; } }
        else if (m instanceof Container) { moved = Math.min(m.cap - m.total, h.qty); for (let i = 0; i < moved; i++) m.accept(h.item); }
        else if (m instanceof Unloader) { for (let i = 0; i < h.qty; i++) if (m.accept(h.item, m.cells[0], m.cells[0])) moved++; }
        if (moved > 0) { h.qty -= moved; g.audio.pickup(); g.toast(`Загружено: ${ITEMS[h.item].name} ×${moved}`, 'ok'); if (h.qty <= 0) { g.world.removeCrate(h); this.held = null; } return; }
        if (m instanceof Machine || m instanceof Container || m instanceof Unloader) { g.toast('Нет места', 'warn'); return; }
      }
      this.drop(); return;
    }
    if (!t) return;
    if (t.crate) { this.held = t.crate; t.crate.held = true; g.audio.pickup(); g.stats.cratesMoved++; return; }
    if (t.inter) { t.inter.use(g); return; }
    const th = t.thing; if (!th) return;
    if (th instanceof Machine) {
      if (th.fault) {
        if (g.economy.spend(th.repairCost(), 'maintenance', `Ремонт: ${th.def.name}`, g.time)) { th.repair(); g.audio.repair(); g.toast('Станок отремонтирован', 'ok'); } else { g.toast('Недостаточно средств для ремонта', 'warn'); g.audio.error(); }
        return;
      }
      if (!th.enabled && !th.def.sorter && !th.hasInLink(g)) { const n = th.loadFromStock(g); if (n > 0) g.toast(`Загружено со склада: ${n} ед.`, 'info'); }
      th.setPower(!th.enabled, g);
      g.toast(`${th.def.name}: ${th.enabled ? 'запущен' : 'остановлен'}`, th.enabled ? 'ok' : 'info');
      return;
    }
    if (th instanceof Loader) { th.cycle(); g.audio.click(); return; }
    if (th instanceof Unloader) { th.toggle(); g.audio.click(); return; }
    if (th instanceof Container) {
      let n = 0; for (const id of ITEM_IDS) { const c = th.items[id] ?? 0; if (c > 0) { const a = g.inventory.add(id, c); th.items[id] = c - a; th.total -= a; n += a; } }
      th.model.setFill?.(th.total / th.cap); g.toast(n ? `На склад перенесено: ${n}` : 'Контейнер пуст', n ? 'ok' : 'info'); g.audio.pickup(); return;
    }
    if (th instanceof Junction && th.type === 'sortbelt') { th.filter = this.nextFilter(th.filter); th.applyFilter(); g.audio.click(); g.toast(`Фильтр: ${th.filter ? ITEMS[th.filter].name : 'все'}`, 'info'); }
  }
  nextFilter(cur: ItemId | null): ItemId | null { const i = cur ? ITEM_IDS.indexOf(cur) : -1; return i + 1 >= ITEM_IDS.length ? null : ITEM_IDS[i + 1]; }

  /** Клавиша F */
  use2() {
    const t = this.target; if (!t?.thing) return;
    if (t.thing instanceof Belt || t.thing instanceof Manipulator) return;
    this.g.openPanel(t.thing);
  }

  drop() {
    const h = this.held; if (!h) return; const g = this.g;
    const f = this.ray.direction; let x = g.player.pos.x + -Math.sin(g.player.yaw) * 1.4, z = g.player.pos.z + -Math.cos(g.player.yaw) * 1.4;
    if (Math.abs(f.y) > 2) { x = 0; z = 0; }
    h.mesh.position.set(x, g.world.groundAt(x, z, g.player.pos.y, 0.6), z); h.held = false; g.world.updateCrateBox(h); this.held = null; g.audio.clank(0.5);
  }
  clearHeld() { if (this.held) { this.g.world.removeCrate(this.held); this.held = null; } }
}
