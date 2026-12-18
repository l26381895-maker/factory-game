// Player + Input + Camera: управление от первого лица, коллизии, покачивание камеры.
import * as THREE from 'three';
import type { World } from './World';
import { clamp, damp } from './utils';

export class Input {
  keys = new Set<string>();
  mdx = 0; mdy = 0;
  private handlers: { down: (c: string, e: KeyboardEvent) => void; mouse: (b: number) => void; wheel: (d: number) => void } = { down: () => {}, mouse: () => {}, wheel: () => {} };
  mouseDown = new Set<number>();
  locked = false;

  attach(el: HTMLElement, h: Partial<Input['handlers']>) {
    Object.assign(this.handlers, h);
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.handlers.down(e.code, e);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown.clear(); });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || (this.dragLook && this.mouseDown.size > 0)) { this.mdx += e.movementX; this.mdy += e.movementY; }
    });
    el.addEventListener('mousedown', (e) => { this.mouseDown.add(e.button); this.handlers.mouse(e.button); });
    window.addEventListener('mouseup', (e) => this.mouseDown.delete(e.button));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { this.handlers.wheel(Math.sign(e.deltaY)); }, { passive: true });
  }
  dragLook = false;
  down(c: string) { return this.keys.has(c); }
  consume() { const r = [this.mdx, this.mdy]; this.mdx = 0; this.mdy = 0; return r; }
}

const R = 0.34, STEP = 0.55, HEAD = 1.75;
export const EYE = 1.68;

export class Player {
  pos = new THREE.Vector3(-24, 0, 6);
  vel = new THREE.Vector3();
  yaw = -Math.PI / 2; pitch = 0; tYaw = -Math.PI / 2; tPitch = 0;
  onGround = true; sprint = false; speed = 0; bobPhase = 0; strafe = 0;
  walked = 0; lookedDelta = 0;
  onStep: (run: boolean) => void = () => {};
  private lastHalf = 0;

  forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }

  private blocked(world: World, x: number, z: number, feet: number) {
    for (const c of world.colliders) {
      if (c.top > feet + STEP && c.bottom < feet + HEAD && x > c.minX - R && x < c.maxX + R && z > c.minZ - R && z < c.maxZ + R) return true;
    }
    return false;
  }
  /** Вытолкнуть игрока, если он оказался внутри объекта (например, после постройки) */
  private unstick(world: World) {
    for (const c of world.colliders) {
      if (c.top > this.pos.y + STEP && c.bottom < this.pos.y + HEAD && this.pos.x > c.minX - R + 0.05 && this.pos.x < c.maxX + R - 0.05 && this.pos.z > c.minZ - R + 0.05 && this.pos.z < c.maxZ + R - 0.05) {
        const l = this.pos.x - (c.minX - R), r = c.maxX + R - this.pos.x, t = this.pos.z - (c.minZ - R), b = c.maxZ + R - this.pos.z;
        const m = Math.min(l, r, t, b);
        if (m === l) this.pos.x = c.minX - R - 0.02; else if (m === r) this.pos.x = c.maxX + R + 0.02; else if (m === t) this.pos.z = c.minZ - R - 0.02; else this.pos.z = c.maxZ + R + 0.02;
      }
    }
  }

  update(dt: number, input: Input, world: World, enabled: boolean, sens: number, look = true) {
    const [mx, my] = input.consume();
    if (enabled && look) {
      let dx = mx, dy = my;
      const k = 1.9 * dt; // клавиши-стрелки как запасное управление взглядом
      if (input.down('ArrowLeft')) dx -= k * 500; if (input.down('ArrowRight')) dx += k * 500;
      if (input.down('ArrowUp')) dy -= k * 400; if (input.down('ArrowDown')) dy += k * 400;
      this.tYaw -= dx * 0.0022 * sens; this.tPitch = clamp(this.tPitch - dy * 0.0022 * sens, -1.45, 1.45);
      this.lookedDelta += Math.abs(dx) + Math.abs(dy);
    }
    this.yaw = damp(this.yaw, this.tYaw, 32, dt); this.pitch = damp(this.pitch, this.tPitch, 32, dt);

    let wx = 0, wz = 0;
    if (enabled) {
      if (input.down('KeyW')) wz -= 1; if (input.down('KeyS')) wz += 1; if (input.down('KeyA')) wx -= 1; if (input.down('KeyD')) wx += 1;
    }
    const len = Math.hypot(wx, wz); if (len > 0) { wx /= len; wz /= len; }
    this.sprint = enabled && (input.down('ShiftLeft') || input.down('ShiftRight')) && wz < 0.5 && len > 0;
    const sp = this.sprint ? 7.4 : 4.2;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const tx = (wx * cy + wz * sy) * sp, tz = (-wx * sy + wz * cy) * sp;
    const acc = this.onGround ? 14 : 3;
    this.vel.x = damp(this.vel.x, tx, acc, dt); this.vel.z = damp(this.vel.z, tz, acc, dt);
    this.strafe = damp(this.strafe, wx, 8, dt);

    // Горизонтальное движение с раздельными осями (скольжение вдоль стен)
    const steps = Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.2) || 1;
    for (let i = 0; i < steps; i++) {
      const nx = this.pos.x + (this.vel.x * dt) / steps;
      if (!this.blocked(world, nx, this.pos.z, this.pos.y)) this.pos.x = nx; else this.vel.x = 0;
      const nz = this.pos.z + (this.vel.z * dt) / steps;
      if (!this.blocked(world, this.pos.x, nz, this.pos.y)) this.pos.z = nz; else this.vel.z = 0;
    }
    this.unstick(world);

    // Вертикаль
    if (enabled && input.down('Space') && this.onGround) { this.vel.y = 5.3; this.onGround = false; }
    const ground = world.groundAt(this.pos.x, this.pos.z, this.pos.y, STEP);
    if (this.vel.y > 0 || this.pos.y > ground + 0.001) {
      if (this.onGround && this.vel.y <= 0 && this.pos.y - ground < 0.4) { this.pos.y = ground; this.vel.y = 0; }
      else {
        this.vel.y -= 15 * dt; this.pos.y += this.vel.y * dt; this.onGround = false;
        if (this.pos.y <= ground && this.vel.y <= 0) { this.pos.y = ground; this.vel.y = 0; this.onGround = true; this.onStep(true); }
      }
    } else { this.pos.y = ground; this.vel.y = 0; this.onGround = true; }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && this.speed > 0.6) {
      this.bobPhase += dt * this.speed * (this.sprint ? 1.55 : 1.8);
      this.walked += this.speed * dt;
      const half = Math.floor(this.bobPhase / Math.PI);
      if (half !== this.lastHalf) { this.lastHalf = half; this.onStep(this.sprint); }
    }
  }
}

export class CameraRig {
  camera = new THREE.PerspectiveCamera(72, 1, 0.1, 400);
  private y = 1.7; private fov = 72; private roll = 0;
  constructor() { this.camera.rotation.order = 'YXZ'; }
  follow(p: Player, dt: number, baseFov: number, bob: number) {
    const eye = p.pos.y + EYE;
    this.y = damp(this.y, eye, 18, dt);
    if (Math.abs(this.y - eye) > 1.2) this.y = eye;
    const sr = clamp(p.speed / 7, 0, 1) * (p.onGround ? 1 : 0);
    const amp = 0.045 * sr * bob;
    const bobY = Math.sin(p.bobPhase * 2) * amp, bobX = Math.cos(p.bobPhase) * amp * 0.8;
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    this.camera.position.set(p.pos.x + cy * bobX, this.y + bobY, p.pos.z - sy * bobX);
    this.roll = damp(this.roll, -p.strafe * 0.018 + Math.cos(p.bobPhase) * 0.004 * sr * bob, 10, dt);
    this.camera.rotation.set(p.pitch, p.yaw, this.roll);
    this.fov = damp(this.fov, baseFov + (p.sprint ? 7 : 0), 6, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
  orbit(t: number, aspect: number) {
    const r = 21, a = t * 0.07;
    this.camera.position.set(Math.cos(a) * r - 3, 6.5 + Math.sin(t * 0.13) * 1.2, Math.sin(a) * 12);
    this.camera.lookAt(Math.cos(a + 0.9) * 8 + 2, 1.6, Math.sin(a + 0.9) * 5);
    this.camera.fov = 62; this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
  }
}
