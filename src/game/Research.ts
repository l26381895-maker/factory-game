import { RESEARCH, type ResearchDef } from './data';

export interface Effects { speed: number; energy: number; belt: number; quality: number; maint: number; workers: number }

/** Дерево исследований */
export class Research {
  done = new Set<string>();
  current: { id: string; progress: number } | null = null;
  fx: Effects = { speed: 0, energy: 0, belt: 0, quality: 0, maint: 0, workers: 0 };

  def(id: string) { return RESEARCH.find((r) => r.id === id)!; }
  has(id?: string) { return !id || this.done.has(id); }
  available(r: ResearchDef) { return !this.done.has(r.id) && r.deps.every((d) => this.done.has(d)); }
  recalc() {
    const fx: Effects = { speed: 0, energy: 0, belt: 0, quality: 0, maint: 0, workers: 0 };
    for (const id of this.done) { const f = this.def(id)?.fx; if (f) for (const k of Object.keys(f) as (keyof Effects)[]) fx[k] += f[k] ?? 0; }
    this.fx = fx;
  }
  start(id: string) { if (!this.current) this.current = { id, progress: 0 }; }
  /** Возвращает id завершённой технологии */
  update(dt: number, speedBonus: number): string | null {
    if (!this.current) return null;
    const r = this.def(this.current.id);
    this.current.progress += dt * (1 + speedBonus);
    if (this.current.progress >= r.time) {
      this.done.add(r.id); this.current = null; this.recalc();
      return r.id;
    }
    return null;
  }
  serialize() { return { done: [...this.done], current: this.current }; }
  load(d: { done?: string[]; current?: { id: string; progress: number } | null } | undefined) {
    this.done = new Set(d?.done ?? []); this.current = d?.current ?? null; this.recalc();
  }
}
