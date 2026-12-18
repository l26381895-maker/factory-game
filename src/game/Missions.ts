// Missions: обучение, цели, достижения, заказы клиентов и контракты.
import type { Game } from './Game';
import { ITEMS, ACHIEVEMENTS, type ItemId } from './data';
import { clamp, pick, rnd } from './utils';

export interface MissionDef { id: string; title: string; hint: string; reward: number; progress: (g: Game) => number }

export const MISSIONS: MissionDef[] = [
  { id: 'm_look', title: 'Осмотрите завод', hint: 'Двигайтесь (WASD) и осматривайтесь мышью. Shift — бег, Space — прыжок.', reward: 100, progress: (g) => Math.min(1, g.player.lookedDelta / 1500) * 0.5 + Math.min(1, g.player.walked / 8) * 0.5 },
  { id: 'm_near', title: 'Подойдите к станку', hint: 'Токарный станок стоит в Цехе А. Подойдите ближе, чем на 4 метра.', reward: 100, progress: (g) => (g.nearestMachineDist() < 4.2 ? 1 : 0) },
  { id: 'm_start', title: 'Включите производство', hint: 'Наведитесь на станок и нажмите E.', reward: 150, progress: (g) => Math.min(1, g.stats.started) },
  { id: 'm_load', title: 'Загрузите сырьё', hint: 'Нажмите F у станка → «Загрузить со склада». Либо возьмите ящик у дока (E).', reward: 150, progress: (g) => Math.min(1, g.stats.loaded / 3) },
  { id: 'm_prod', title: 'Получите первую продукцию', hint: 'Дождитесь результата. Заберите её на склад через F → «Забрать продукцию».', reward: 200, progress: (g) => Math.min(1, g.stats.totalProduced) },
  { id: 'm_sell', title: 'Продайте товар', hint: 'Tab → «Склад» → кнопка «Продать». Или построите выгрузочную станцию.', reward: 250, progress: (g) => Math.min(1, g.stats.soldCount) },
  { id: 'm_buy', title: 'Купите второй станок', hint: 'Нажмите B, колесом мыши выберите станок, ЛКМ — поставить. R — повернуть.', reward: 300, progress: (g) => Math.min(1, g.factory.machines().length / 2) },
  { id: 'm_belt', title: 'Соедините станки конвейером', hint: 'Постройте загрузочную станцию → конвейеры → станок → конвейеры → выгрузочную станцию. Доставьте 5 предметов.', reward: 500, progress: (g) => Math.min(1, g.stats.beltDelivered / 5) },
  { id: 'm_profit', title: 'Получите первую прибыль', hint: 'Продайте продукции на $600.', reward: 600, progress: (g) => Math.min(1, g.stats.soldValue / 600) },
  { id: 'm_hire', title: 'Наймите работника', hint: 'Tab → «Работники». Грузчик сам подвозит сырьё.', reward: 400, progress: (g) => Math.min(1, g.stats.hired) },
  { id: 'm_res', title: 'Изучите технологию', hint: 'Tab → «Исследования».', reward: 500, progress: (g) => Math.min(1, g.stats.researched) },
  { id: 'm_order', title: 'Выполните заказ клиента', hint: 'Tab → «Заказы» → доставьте товар со склада.', reward: 800, progress: (g) => Math.min(1, g.stats.ordersDone) },
  { id: 'm_100', title: 'Произведите 100 предметов', hint: 'Расширяйте линии: больше станков — больше продукции.', reward: 1000, progress: (g) => Math.min(1, g.stats.totalProduced / 100) },
  { id: 'm_zone', title: 'Откройте новую зону', hint: 'Подойдите к оранжевому барьеру и нажмите E на киоске расширения.', reward: 1500, progress: (g) => (g.unlockedZones.size > 1 ? 1 : 0) },
  { id: 'm_25k', title: 'Накопите $25 000', hint: 'Автоматизируйте производство и продавайте дорогую продукцию.', reward: 3000, progress: (g) => Math.min(1, g.economy.money / 25000) },
  { id: 'm_dev', title: 'Соберите промышленное устройство', hint: 'Нужны: робот, принтер, пресс, резак. Устройство = мотор + электроника + корпус.', reward: 5000, progress: (g) => Math.min(1, (g.stats.produced.device ?? 0)) },
  { id: 'm_100k', title: 'Стань промышленным магнатом', hint: 'Накопите $100 000.', reward: 15000, progress: (g) => Math.min(1, g.economy.money / 100000) },
];

export class Missions {
  done = new Set<string>();
  achieved = new Set<string>();
  private timer = 0;

  current(): MissionDef | null { return MISSIONS.find((m) => !this.done.has(m.id)) ?? null; }
  update(g: Game, dt: number) {
    this.timer -= dt; if (this.timer > 0) return; this.timer = 0.4;
    const m = this.current();
    if (m && m.progress(g) >= 1) {
      this.done.add(m.id); g.economy.earn(m.reward, 'rewards', `Цель: ${m.title}`, g.time); g.toast(`Цель выполнена: ${m.title} (+$${m.reward})`, 'ok'); g.audio.chime(); g.bump();
    }
    this.checkAchievements(g);
  }
  private checkAchievements(g: Game) {
    const s = g.stats; const checks: Record<string, boolean> = {
      a_first: s.totalProduced >= 1, a_100: s.totalProduced >= 100, a_500: s.totalProduced >= 500, a_sell: s.soldCount >= 100, a_belts: s.beltsBuilt >= 30,
      a_m5: g.factory.machines().length >= 5, a_hire: g.employees.workers.length >= 3, a_res: g.research.done.size >= 5, a_motor: (s.produced.motor ?? 0) >= 10,
      a_20k: g.economy.money >= 20000, a_100k: g.economy.money >= 100000, a_zone: g.unlockedZones.size > 1, a_orders: s.ordersDone >= 3, a_device: (s.produced.device ?? 0) >= 1,
    };
    for (const a of ACHIEVEMENTS) {
      if (!this.achieved.has(a.id) && checks[a.id]) {
        this.achieved.add(a.id); g.economy.earn(a.reward, 'rewards', `Достижение: ${a.name}`, g.time);
        g.toast(`🏆 Достижение: ${a.name} (+$${a.reward})`, 'ok'); g.audio.chime(); g.bump();
      }
    }
  }
  serialize() { return { done: [...this.done], achieved: [...this.achieved] }; }
  load(d: { done?: string[]; achieved?: string[] } | undefined) { this.done = new Set(d?.done ?? []); this.achieved = new Set(d?.achieved ?? []); }
}

export interface Order { id: number; kind: 'order' | 'contract'; item: ItemId; qty: number; delivered: number; reward: number; deadline: number; client: string }
const CLIENTS = ['ООО «Вектор»', 'АО «ТехноМир»', 'ИП Громов', 'Завод «Прогресс»', 'СтройМаш', 'Домовой', 'Электрон-Опт', 'МеталлТорг'];

export class Orders {
  list: Order[] = [];
  private nextId = 1;
  private timer = 0;

  pool(g: Game): ItemId[] {
    const p: ItemId[] = ['bolt', 'gear', 'plate', 'part', 'tool', 'casing', 'steel'];
    if (g.research.has('r_robotics')) p.push('motor', 'appliance');
    if (g.research.has('r_printing')) p.push('electronics');
    if (g.research.has('r_packing')) p.push('kit');
    if (g.research.has('r_robotics') && g.research.has('r_printing')) p.push('device');
    return p;
  }
  generate(g: Game, kind: 'order' | 'contract') {
    const item = pick(this.pool(g)); const price = ITEMS[item].price;
    const value = kind === 'order' ? rnd(500, 2200) : rnd(4000, 14000);
    const qty = clamp(Math.round(value / price), 2, 90);
    const reward = Math.round(qty * price * (kind === 'order' ? 1.25 : 1.6) * (1 + g.employees.managerBonus()));
    const days = kind === 'order' ? 3 + Math.floor(Math.random() * 3) : 4 + Math.floor(Math.random() * 4);
    this.list.push({ id: this.nextId++, kind, item, qty, delivered: 0, reward, deadline: g.day + days, client: pick(CLIENTS) });
  }
  update(g: Game, dt: number) {
    this.timer -= dt; if (this.timer > 0) return; this.timer = 2;
    for (const o of [...this.list]) {
      if (g.day > o.deadline) {
        this.list = this.list.filter((x) => x !== o);
        if (o.kind === 'contract') { const pen = Math.round(o.reward * 0.15); g.economy.force(pen, 'other', `Штраф: ${o.client}`, g.time); g.toast(`Контракт сорван: штраф ${pen}$`, 'warn'); }
        else g.toast(`Заказ ${o.client} просрочен`, 'warn');
      }
    }
    const orders = this.list.filter((o) => o.kind === 'order').length; const cons = this.list.filter((o) => o.kind === 'contract').length;
    if (orders < 3) this.generate(g, 'order');
    if (g.research.has('r_contracts') && cons < 2) this.generate(g, 'contract');
  }
  deliver(g: Game, id: number): string | null {
    const o = this.list.find((x) => x.id === id); if (!o) return 'Нет заказа';
    const need = o.qty - o.delivered; const t = g.inventory.take(o.item, need);
    if (t <= 0) return 'На складе нет нужного товара';
    o.delivered += t; g.audio.pickup();
    if (o.delivered >= o.qty) {
      g.economy.earn(o.reward, 'orders', `${o.kind === 'order' ? 'Заказ' : 'Контракт'}: ${o.client}`, g.time);
      this.list = this.list.filter((x) => x !== o);
      if (o.kind === 'order') g.stats.ordersDone++; else { g.stats.ordersDone++; g.stats.contractsDone++; }
      g.toast(`Выполнено! +$${o.reward}`, 'ok'); g.audio.coin();
    }
    return null;
  }
  serialize() { return { list: this.list, next: this.nextId }; }
  load(d: { list?: Order[]; next?: number } | undefined) { this.list = d?.list ?? []; this.nextId = d?.next ?? 1; }
}
