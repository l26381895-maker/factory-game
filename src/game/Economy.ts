import { ITEMS, ITEM_IDS, START_MONEY, type ItemId } from './data';
import { clamp } from './utils';

export interface DayRec { day: number; income: number; expense: number }
export interface Tx { t: number; amount: number; cat: string; note: string }

export const CAT_NAMES: Record<string, string> = {
  sales: 'Продажи', orders: 'Заказы и контракты', rewards: 'Награды', purchases: 'Закупка сырья', machines: 'Станки и постройки',
  power: 'Электричество', maintenance: 'Обслуживание', salaries: 'Зарплаты', research: 'Исследования', other: 'Прочее',
};

/** Экономика: деньги, доходы/расходы, рынок */
export class Economy {
  money = START_MONEY;
  totalIncome = 0; totalExpense = 0;
  income: Record<string, number> = {}; expense: Record<string, number> = {};
  todayIncome = 0; todayExpense = 0;
  history: DayRec[] = [];
  log: Tx[] = [];
  mult = Object.fromEntries(ITEM_IDS.map((i) => [i, 1])) as Record<ItemId, number>;
  trend = Object.fromEntries(ITEM_IDS.map((i) => [i, 0])) as Record<ItemId, number>;
  powerAcc = 0;
  /** сумма расходов на электричество за день (для UI) */
  powerToday = 0;

  earn(amount: number, cat: string, note = '', t = 0) {
    this.money += amount; this.totalIncome += amount; this.todayIncome += amount;
    this.income[cat] = (this.income[cat] ?? 0) + amount;
    if (cat !== 'sales' || amount > 150) this.push(t, amount, cat, note);
  }
  canAfford(a: number) { return this.money >= a; }
  /** Трата с проверкой средств */
  spend(amount: number, cat: string, note = '', t = 0): boolean {
    if (this.money < amount) return false;
    this.force(amount, cat, note, t);
    return true;
  }
  /** Обязательный расход (может уйти в минус) */
  force(amount: number, cat: string, note = '', t = 0) {
    this.money -= amount; this.totalExpense += amount; this.todayExpense += amount;
    this.expense[cat] = (this.expense[cat] ?? 0) + amount;
    if (cat !== 'power') this.push(t, -amount, cat, note);
  }
  power(amount: number) { this.money -= amount; this.totalExpense += amount; this.todayExpense += amount; this.expense.power = (this.expense.power ?? 0) + amount; this.powerToday += amount; }
  private push(t: number, amount: number, cat: string, note: string) {
    this.log.unshift({ t, amount, cat, note });
    if (this.log.length > 40) this.log.pop();
  }
  endDay(day: number) {
    this.history.push({ day, income: this.todayIncome, expense: this.todayExpense });
    if (this.history.length > 14) this.history.shift();
    this.todayIncome = 0; this.todayExpense = 0; this.powerToday = 0;
  }
  /** Колебания рынка (раз в игровой час) */
  tickMarket() {
    for (const i of ITEM_IDS) {
      const old = this.mult[i];
      const drift = (Math.random() - 0.5) * 0.08 + (1 - old) * 0.06;
      this.mult[i] = clamp(old + drift, 0.75, 1.35);
      this.trend[i] = this.mult[i] - old;
    }
  }
  sellPrice(i: ItemId) { return ITEMS[i].price * this.mult[i]; }
  buyPrice(i: ItemId) { return (ITEMS[i].buy ?? ITEMS[i].price * 2) * (0.5 + this.mult[i] * 0.5); }
  serialize() {
    return { money: this.money, totalIncome: this.totalIncome, totalExpense: this.totalExpense, income: this.income, expense: this.expense, todayIncome: this.todayIncome, todayExpense: this.todayExpense, history: this.history, mult: this.mult };
  }
  load(d: Partial<ReturnType<Economy['serialize']>> | undefined) {
    if (!d) return;
    this.money = d.money ?? START_MONEY; this.totalIncome = d.totalIncome ?? 0; this.totalExpense = d.totalExpense ?? 0;
    this.income = d.income ?? {}; this.expense = d.expense ?? {}; this.todayIncome = d.todayIncome ?? 0; this.todayExpense = d.todayExpense ?? 0;
    this.history = d.history ?? []; if (d.mult) for (const i of ITEM_IDS) this.mult[i] = d.mult[i] ?? 1;
  }
}
