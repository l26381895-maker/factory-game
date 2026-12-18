// BuildSystem: режим строительства — призрак, размещение, удаление, перетаскивание конвейеров.
import * as THREE from 'three';
import type { Game } from './Game';
import { BUILD_ORDER, buildDef, isMachineType, type BuildType } from './data';
import { buildMachineModel, buildLogisticModel } from './MachineModels';
import { DIRX, DIRZ, cellKey, fmtMoney, rotSize } from './utils';
import { Belt } from './ConveyorSystem';
import { Machine } from './Machines';

const okMat = new THREE.MeshBasicMaterial({ color: 0x6fe0a0, transparent: true, opacity: 0.5, depthWrite: false });
const badMat = new THREE.MeshBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.5, depthWrite: false });

export class BuildSystem {
  active = false;
  index = 0;
  rot = 0;
  valid = false; reason = ''; cell: { x: number; z: number } | null = null;
  private ghost: THREE.Group | null = null; private ghostType: BuildType | null = null;
  private ray = new THREE.Ray(); private hit = new THREE.Vector3();
  private lastCell = -1; private dragPrev: Belt | null = null; private cd = 0; private rmbCd = 0;

  constructor(private g: Game) {}
  get type(): BuildType { return BUILD_ORDER[this.index]; }
  isUnlocked(t: BuildType) { const u = buildDef(t).unlock; return !u || this.g.research.has(u); }

  toggle() { this.active = !this.active; this.g.audio.click(); if (!this.active) this.clearGhost(); this.dragPrev = null; this.g.bump(); }
  select(i: number) { this.index = (i + BUILD_ORDER.length) % BUILD_ORDER.length; this.g.audio.hover(); this.g.bump(); }
  cycle(d: number) { this.select(this.index + d); }
  rotate() { this.rot = (this.rot + 1) % 4; this.g.audio.hover(); }

  private clearGhost() { if (this.ghost) { this.g.scene.remove(this.ghost); this.ghost = null; this.ghostType = null; } }
  private makeGhost(t: BuildType) {
    this.clearGhost();
    const grp = new THREE.Group();
    if (isMachineType(t)) grp.add(buildMachineModel(t).group);
    else if (t === 'belt') {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.9), okMat); b.position.y = 0.15; grp.add(b);
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 8), okMat); a.rotation.z = -Math.PI / 2; a.position.y = 0.5; grp.add(a);
    } else grp.add(buildLogisticModel(t).group);
    grp.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = okMat; m.castShadow = false; m.receiveShadow = false; } });
    this.g.scene.add(grp); this.ghost = grp; this.ghostType = t;
  }

  private aim() {
    const cam = this.g.rig.camera; this.ray.origin.copy(cam.position); cam.getWorldDirection(this.ray.direction);
    const d = this.ray.direction; if (d.y > -0.02) return null;
    const tt = -this.ray.origin.y / d.y; if (tt > 18) return null;
    return this.hit.copy(this.ray.origin).addScaledVector(d, tt);
  }

  update(dt: number) {
    const g = this.g; this.cd -= dt; this.rmbCd -= dt;
    if (!this.active || g.mode !== 'playing') { if (this.ghost) this.ghost.visible = false; return; }
    const t = this.type; if (this.ghostType !== t) this.makeGhost(t);
    const def = buildDef(t); const [w, d] = rotSize(def.w, def.d, this.rot);
    const p = this.aim();
    if (!p || !this.ghost) { this.cell = null; if (this.ghost) this.ghost.visible = false; this.valid = false; this.reason = ''; return; }
    const cx = Math.round(p.x - w / 2), cz = Math.round(p.z - d / 2); this.cell = { x: cx, z: cz };
    let reason = g.factory.canPlace(t, cx, cz, this.rot);
    if (!reason && !this.isUnlocked(t)) reason = 'Требуется исследование';
    if (!reason && g.economy.money < def.cost) reason = `Нужно ${fmtMoney(def.cost)}`;
    this.valid = !reason; this.reason = reason ?? '';
    this.ghost.visible = true;
    this.ghost.position.set(cx + w / 2, 0.02, cz + d / 2); this.ghost.rotation.y = -this.rot * Math.PI / 2;
    const mat = this.valid ? okMat : badMat;
    this.ghost.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = mat; });

    // Перетаскивание конвейеров
    if (g.input.mouseDown.has(0) && t === 'belt' && this.cd <= 0) {
      const k = cellKey(cx, cz);
      if (k !== this.lastCell) {
        if (this.lastCell >= 0 && this.dragPrev) {
          const px = this.dragPrev.cx, pz = this.dragPrev.cz;
          const dx = cx - px, dz = cz - pz;
          if (Math.abs(dx) + Math.abs(dz) === 1) {
            const nr = DIRX.findIndex((v, i) => v === dx && DIRZ[i] === dz);
            if (nr >= 0) {
              this.rot = nr;
              if (this.dragPrev.rot !== nr && g.factory.at(this.dragPrev.cells[0]) === this.dragPrev) {
                g.factory.remove(this.dragPrev, false); g.factory.place('belt', px, pz, nr, { free: true });
              }
            }
          }
        }
        this.place(true);
        this.lastCell = k;
      }
    }
    if (g.input.mouseDown.has(2) && this.rmbCd <= 0) { this.remove(); this.rmbCd = 0.12; }
  }
  releaseDrag() { this.lastCell = -1; this.dragPrev = null; }

  place(fromDrag = false) {
    const g = this.g; if (!this.active || !this.cell) return;
    const t = this.type; const def = buildDef(t);
    if (!this.valid) { if (!fromDrag) { g.toast(this.reason || 'Нельзя построить', 'warn'); g.audio.error(); } return; }
    const th = g.factory.place(t, this.cell.x, this.cell.z, this.rot);
    if (th) {
      g.audio.build(); if (isMachineType(t)) { g.stats.machinesBought++; g.toast(`Куплено: ${def.name}`, 'ok'); } if (t === 'belt') { g.stats.beltsBuilt++; this.dragPrev = th as Belt; } else this.dragPrev = null;
      if (!isMachineType(t) && t !== 'belt') g.stats.logisticsBuilt++;
    }
  }

  remove() {
    const g = this.g; const cam = g.rig.camera; const ray = new THREE.Ray(cam.position.clone(), cam.getWorldDirection(new THREE.Vector3()));
    const r = g.factory.raycast(ray, 14); if (!r) return;
    const name = r.thing.title(); const wasM = r.thing instanceof Machine;
    const refund = g.factory.remove(r.thing, true); g.audio.remove();
    if (wasM || refund > 20) g.toast(`Снесено: ${name} (возврат ${fmtMoney(refund)})`, 'info');
  }
}
