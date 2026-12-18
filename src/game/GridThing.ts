import * as THREE from 'three';
import { DIRX, DIRZ, cellKey, keyX, keyZ, rotSize } from './utils';
import type { BuildType, ItemId } from './data';
import type { Game } from './Game';

export type Side = 'front' | 'back' | 'left' | 'right';
export interface Perim { cell: number; own: number; side: Side }

/** Базовый объект на сетке завода: станок, конвейер, станция и т.д. */
export abstract class GridThing {
  id = 0;
  abstract readonly type: BuildType;
  readonly w: number; readonly d: number;
  cells: number[] = [];
  perimeter: Perim[] = [];
  box = new THREE.Box3();
  group: THREE.Group | null = null;
  producerTarget = false; // может принимать предметы от станков/станций
  protected rr = 0;
  height = 1;

  constructor(public cx: number, public cz: number, public rot: number, w0: number, d0: number) {
    [this.w, this.d] = rotSize(w0, d0, rot);
    const own = new Set<number>();
    for (let x = 0; x < this.w; x++) for (let z = 0; z < this.d; z++) { const k = cellKey(cx + x, cz + z); this.cells.push(k); own.add(k); }
    const fx = DIRX[rot], fz = DIRZ[rot];
    for (const c of this.cells) {
      const x = keyX(c), z = keyZ(c);
      for (let r = 0; r < 4; r++) {
        const nx = x + DIRX[r], nz = z + DIRZ[r]; const nk = cellKey(nx, nz);
        if (own.has(nk)) continue;
        const side: Side = DIRX[r] === fx && DIRZ[r] === fz ? 'front' : DIRX[r] === -fx && DIRZ[r] === -fz ? 'back' : r === (rot + 1) % 4 ? 'left' : 'right';
        this.perimeter.push({ cell: nk, own: c, side });
      }
    }
  }
  get centerX() { return this.cx + this.w / 2; }
  get centerZ() { return this.cz + this.d / 2; }
  updateBox() { this.box.set(new THREE.Vector3(this.cx, 0, this.cz), new THREE.Vector3(this.cx + this.w, this.height, this.cz + this.d)); }

  abstract accept(item: ItemId, at: number, from: number): boolean;
  peek(_at: number): ItemId | null { return null; }
  take(_at: number): ItemId | null { return null; }
  abstract update(dt: number, g: Game): void;
  abstract serialize(): Record<string, unknown>;
  onRemoved(_g: Game) { /* */ }
  /** Имя для подсказок */
  abstract title(): string;

  /** Попытаться вытолкнуть предмет на соседний конвейер/разветвитель/станцию */
  tryOutput(g: Game, item: ItemId, sides?: Side[]): boolean {
    const n = this.perimeter.length;
    for (let i = 0; i < n; i++) {
      const idx = (this.rr + i) % n; const p = this.perimeter[idx];
      if (sides && !sides.includes(p.side)) continue;
      const t = g.at(p.cell);
      if (!t || t === this || !t.producerTarget) continue;
      if (t.accept(item, p.cell, p.own)) { this.rr = idx + 1; return true; }
    }
    return false;
  }
  /** Есть ли соседи, принимающие предметы / питающие нас */
  hasOutLink(g: Game) {
    return this.perimeter.some((p) => { const t = g.at(p.cell); return !!t && t !== this && t.producerTarget && (t.type !== 'belt' || t.frontCell() !== p.own); });
  }
  onAdded(_g: Game) { /* */ }
  hasInLink(g: Game) {
    return this.perimeter.some((p) => { const t = g.at(p.cell); return t && (t.type === 'belt' || t.type === 'manipulator') && t.frontCell() === p.own; });
  }
  frontCell(): number { return -1; }
}
