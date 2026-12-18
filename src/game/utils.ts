export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const DIRX = [1, 0, -1, 0];
export const DIRZ = [0, 1, 0, -1];
export const cellKey = (x: number, z: number) => (x + 512) * 1024 + (z + 512);
export const keyX = (k: number) => Math.floor(k / 1024) - 512;
export const keyZ = (k: number) => (k % 1024) - 512;
export const fmtMoney = (n: number) => (n < 0 ? '−$' : '$') + Math.round(Math.abs(n)).toLocaleString('ru-RU');
export const fmtNum = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const rotSize = (w: number, d: number, rot: number): [number, number] => (rot % 2 === 0 ? [w, d] : [d, w]);
export function fmtClock(minutes: number) {
  const m = Math.floor(minutes) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
}
