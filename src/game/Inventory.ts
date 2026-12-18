import { BASE_WAREHOUSE_CAP, ITEM_IDS, type ItemId } from './data';

/** Склад завода */
export class Inventory {
  stock = Object.fromEntries(ITEM_IDS.map((i) => [i, 0])) as Record<ItemId, number>;
  capLevel = 0;

  capacity() { return Math.round(BASE_WAREHOUSE_CAP * (1 + this.capLevel * 0.8)); }
  get(i: ItemId) { return this.stock[i] ?? 0; }
  add(i: ItemId, n: number) {
    const room = Math.max(0, this.capacity() - this.stock[i]);
    const a = Math.min(room, n);
    this.stock[i] += a;
    return a;
  }
  take(i: ItemId, n: number) {
    const t = Math.min(this.stock[i], n);
    this.stock[i] -= t;
    return t;
  }
  total() { return ITEM_IDS.reduce((s, i) => s + this.stock[i], 0); }
  serialize() { return { stock: this.stock, capLevel: this.capLevel }; }
  load(d: { stock?: Partial<Record<ItemId, number>>; capLevel?: number } | undefined) {
    if (!d) return;
    for (const i of ITEM_IDS) this.stock[i] = d.stock?.[i] ?? 0;
    this.capLevel = d.capLevel ?? 0;
  }
}
