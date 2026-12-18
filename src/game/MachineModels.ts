// Процедурные модели станков, логистики и работников (Soft Clay Low-poly).
import * as THREE from 'three';
import type { MachineType, MState, WorkerRole } from './data';
import { MACHINES, ROLES } from './data';
import { box, cyl, sph, tor, M, metal, glow, glass, PAL, rboxGeo, itemMat } from './ModelKit';

export const STATE_COLORS: Record<MState, number> = {
  off: 0x8a949e, idle: 0xffd25e, working: 0x6fe0a0, producing: 0x6cd5ff, overload: 0xff9a4d, fault: 0xff5a5a,
};

export interface MModel {
  group: THREE.Group;
  anim: (dt: number, t: number, k: number, state: MState) => string | null;
  lamp: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
}

function base(w: number, d: number) {
  const g = new THREE.Group();
  g.add(box(w - 0.08, 0.22, d - 0.08, M(PAL.dark, 0.75), 0, 0.11, 0, 0.08));
  const lamp = glow(0x8a949e, 0.8);
  const screen = glow(0x6cc9e8, 0.7);
  const px = w / 2 - 0.45; const pz = d / 2 - 0.12;
  g.add(box(0.5, 1.0, 0.3, M(PAL.light, 0.5), px, 0.72, pz, 0.06));
  const sc = box(0.4, 0.26, 0.04, screen, px, 1.1, pz + 0.16, 0.01); sc.rotation.x = -0.3; g.add(sc);
  const bg = cyl(0.05, 0.05, 0.04, glow(0x6fe0a0, 0.7), px - 0.12, 0.85, pz + 0.16); bg.rotation.x = Math.PI / 2; g.add(bg);
  const br = cyl(0.05, 0.05, 0.04, glow(0xff6b6b, 0.7), px + 0.12, 0.85, pz + 0.16); br.rotation.x = Math.PI / 2; g.add(br);
  g.add(cyl(0.03, 0.03, 1.5, metal(PAL.grey), px, 1.95, pz - 0.05, 8));
  g.add(sph(0.16, lamp, px, 2.75, pz - 0.05, 14));
  return { g, lamp, screen };
}

const smooth = (x: number) => x * x * (3 - 2 * x);
type Pose = [number, number, number, number?, number?, number?];
function instancedParts(geo: THREE.BufferGeometry, mat: THREE.Material, poses: Pose[], castShadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, poses.length);
  const d = new THREE.Object3D();
  poses.forEach(([x, y, z, rx = 0, ry = 0, rz = 0], i) => {
    d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = castShadow; mesh.receiveShadow = true;
  return mesh;
}

export function buildMachineModel(type: MachineType): MModel {
  const def = MACHINES[type];
  const c = def.color;
  const { g, lamp, screen } = base(def.w, def.d);
  const body = M(c, 0.55);
  const dark = M(PAL.dark, 0.5, 0.4);
  const steel = metal(PAL.grey);
  let anim: MModel['anim'] = () => null;

  switch (type) {
    case 'furnace': {
      g.add(cyl(1.2, 1.3, 2.0, body, 0, 1.22, -0.1, 28));
      const ribPoses: Pose[] = [];
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ribPoses.push([Math.sin(a) * 1.18, 1.23, -0.1 + Math.cos(a) * 1.18, 0, a, 0]);
      }
      g.add(instancedParts(rboxGeo(0.16, 1.55, 0.14, 0.055), M(0xf6bd75, 0.58), ribPoses));
      g.add(cyl(1.32, 1.32, 0.14, dark, 0, 0.5, -0.1, 28));
      g.add(cyl(1.28, 1.28, 0.14, dark, 0, 1.75, -0.1, 28));
      g.add(cyl(0.55, 1.2, 0.7, M(0xf7c08a, 0.55), 0, 2.57, -0.1, 28));
      g.add(cyl(0.3, 0.36, 1.7, steel, 0.45, 3.35, -0.35)); g.add(cyl(0.4, 0.3, 0.15, dark, 0.45, 4.25, -0.35));
      g.add(box(1.2, 1.1, 0.2, dark, 0, 1.0, 1.12, 0.06));
      // Layered fire-door: recessed gasket, soft metal surround, glowing
      // ceramic window, inset lip and a restrained pair of service hinges.
      g.add(box(1.12, 1.02, 0.09, M(0x694f47, 0.78, 0.08), 0, 1.0, 1.245, 0.11));
      g.add(box(1.02, 0.92, 0.10, M(0xe8c49a, 0.52, 0.18), 0, 1.0, 1.30, 0.12));
      const doorRim = tor(0.58, 0.075, metal(0xf2c58c, 0.5), 0, 1.0, 1.335, 24); g.add(doorRim);
      const door = glow(0xff8a3d, 0.5); g.add(box(0.76, 0.66, 0.055, door, 0, 1.0, 1.335, 0.1));
      const innerLip = tor(0.37, 0.025, M(0xffbc76, 0.5, 0.05), 0, 1.0, 1.37, 20); g.add(innerLip);
      for (const y of [0.72, 1.28]) {
        g.add(box(0.1, 0.2, 0.035, metal(PAL.grey, 0.48), 0.49, y, 1.30, 0.025));
        g.add(cyl(0.045, 0.045, 0.2, metal(0xd3dce2, 0.44), 0.52, y, 1.33, 10));
      }
      const handleStem = box(0.06, 0.2, 0.055, metal(PAL.grey, 0.46), 0.37, 1.0, 1.40, 0.025);
      const handleGrip = sph(0.055, M(PAL.light, 0.5), 0.37, 0.88, 1.4, 10);
      g.add(handleStem, handleGrip);
      for (const x of [-0.43, 0.43]) for (const y of [0.67, 1.33]) {
        const fastener = cyl(0.025, 0.025, 0.018, metal(PAL.light, 0.44), x, y, 1.36, 8);
        fastener.rotation.x = Math.PI / 2; g.add(fastener);
      }
      g.add(cyl(0.12, 0.12, 1.7, M(PAL.teal, 0.4, 0.3), -1.45, 1.1, -0.2, 12)); const hp = cyl(0.12, 0.12, 0.9, M(PAL.teal, 0.4, 0.3), -1.0, 1.95, -0.2, 12); hp.rotation.z = Math.PI / 2; g.add(hp);
      const smoke: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const sm = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
        const s = sph(0.4, sm, 0.45, 4.5, -0.35, 10); s.castShadow = false; smoke.push(s); g.add(s);
      }
      anim = (_dt, t, k, state) => {
        const hot = state === 'working' || state === 'producing';
        door.emissiveIntensity = hot ? 0.45 + 1.35 * k * (0.9 + 0.1 * Math.sin(t * 5)) : 0.08;
        smoke.forEach((s, i) => {
          const p = (t * 0.22 + i / 4) % 1;
          s.visible = hot;
          s.position.y = 4.4 + p * 2.2; s.position.x = 0.45 + p * 0.32; s.scale.setScalar(0.38 + p * 0.55);
          (s.material as THREE.MeshStandardMaterial).opacity = hot ? (1 - p) * 0.3 * k : 0;
        });
        return null;
      };
      break;
    }
    case 'press': {
      g.add(box(2.0, 0.9, 1.4, M(0x7f93a6, 0.5, 0.3), 0, 0.67, -0.1, 0.06));
      g.add(box(1.2, 0.18, 0.9, M(PAL.yellow, 0.5), 0, 1.2, -0.1, 0.04));
      g.add(box(0.45, 3.3, 0.7, body, -1.15, 1.85, -0.2, 0.06)); g.add(box(0.45, 3.3, 0.7, body, 1.15, 1.85, -0.2, 0.06));
      g.add(box(2.95, 0.6, 1.1, body, 0, 3.35, -0.2, 0.08));
      // Twin guide columns and hydraulic reservoir make the press read as a
      // guided, load-bearing stamping machine rather than a bare gantry.
      for (const x of [-0.88, 0.88]) {
        const guide = cyl(0.075, 0.075, 2.15, metal(0xc3d0d8, 0.42), x, 2.0, 0.35, 12); g.add(guide);
        g.add(tor(0.105, 0.025, M(PAL.dark, 0.5), x, 0.95, 0.35, 12), tor(0.105, 0.025, M(PAL.dark, 0.5), x, 3.04, 0.35, 12));
      }
      g.add(cyl(0.38, 0.38, 0.5, M(PAL.dark, 0.62, 0.2), 0, 3.03, -0.2, 18));
      g.add(cyl(0.18, 0.18, 0.52, metal(PAL.grey), 0, 2.55, -0.2, 16));
      g.add(cyl(0.26, 0.26, 0.7, steel, 0, 2.8, -0.1, 18));
      const ram = new THREE.Group();
      ram.add(box(1.5, 0.5, 1.1, M(PAL.orange, 0.5), 0, 0, 0, 0.07));
      ram.add(cyl(0.12, 0.12, 1.1, metal(PAL.light), 0, 0.75, 0, 12));
      ram.position.set(0, 2.5, -0.1); g.add(ram);
      let ph = 0;
      anim = (dt, _t, k) => {
        const prev = ph % 1; ph += dt * 0.9 * k; const s = ph % 1;
        let f = 0; if (s < 0.4) f = smooth(s / 0.4); else if (s < 0.5) f = 1; else f = 1 - smooth((s - 0.5) / 0.5);
        if (k < 0.02) f = 0;
        ram.position.y = 2.5 - f * 1.15;
        return prev < 0.4 && s >= 0.4 && k > 0.3 ? 'thump' : null;
      };
      break;
    }
    case 'lathe': {
      g.add(box(0.9, 0.95, 0.9, body, -1.0, 0.7, 0, 0.06)); g.add(box(0.9, 0.95, 0.9, body, 1.0, 0.7, 0, 0.06));
      g.add(box(2.9, 0.3, 1.1, M(0x7f93a6, 0.45, 0.3), 0, 1.3, 0, 0.05));
      const bedPoses: Pose[] = [[0.05, 1.5, -0.42], [0.05, 1.5, 0.42]];
      g.add(instancedParts(rboxGeo(2.35, 0.075, 0.09, 0.025), metal(0xc6d1d8, 0.42), bedPoses));
      const bedFasteners: Pose[] = [];
      for (const z of [-0.42, 0.42]) for (const x of [-0.75, -0.25, 0.25, 0.75]) bedFasteners.push([x, 1.55, z]);
      g.add(instancedParts(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 8), metal(0x7c8791, 0.5), bedFasteners, false));
      g.add(box(0.9, 0.9, 0.95, M(PAL.light, 0.5), -1.0, 1.9, 0, 0.07));
      g.add(box(0.5, 0.6, 0.6, M(PAL.light, 0.5), 1.1, 1.75, 0, 0.06));
      const chuck = new THREE.Group(); chuck.position.set(-0.4, 1.9, 0);
      const ch = cyl(0.34, 0.34, 0.22, dark, 0, 0, 0, 20); ch.rotation.z = Math.PI / 2; chuck.add(ch);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; chuck.add(box(0.2, 0.12, 0.12, steel, 0.12, Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.02)); }
      const wp = cyl(0.14, 0.14, 1.3, metal(0xd4dde6, 0.25), 0.65, 0, 0, 12); wp.rotation.z = Math.PI / 2; chuck.add(wp);
      g.add(chuck);
      const carriage = new THREE.Group(); carriage.position.set(0.2, 1.58, 0.1);
      carriage.add(box(0.6, 0.22, 0.8, M(PAL.orange, 0.5), 0, 0, 0, 0.05)); carriage.add(box(0.14, 0.4, 0.14, dark, 0, 0.3, -0.25, 0.02));
      g.add(carriage);
      g.add(box(2.1, 0.8, 0.05, glass(), 0.0, 2.15, 0.55, 0.01));
      anim = (dt, t, k) => { chuck.rotation.x += dt * k * 20; carriage.position.x = 0.15 + Math.sin(t * 0.9) * 0.3 * k; return k > 0.4 && Math.random() < dt * 0.6 ? 'clank' : null; };
      break;
    }
    case 'mill': {
      g.add(box(2.7, 0.95, 1.5, body, -0.1, 0.7, 0.05, 0.06));
      g.add(box(0.9, 3.1, 0.85, M(PAL.light, 0.5), 1.0, 1.75, -0.5, 0.07));
      g.add(box(1.7, 0.75, 0.9, M(PAL.light, 0.5), 0.35, 2.75, -0.45, 0.07));
      const table = new THREE.Group(); table.position.set(-0.1, 1.28, 0.1);
      table.add(box(1.8, 0.2, 0.9, steel, 0, 0, 0, 0.04)); table.add(box(0.7, 0.35, 0.5, metal(0xe0e7ee, 0.3), 0, 0.27, 0, 0.04)); g.add(table);
      const spindle = new THREE.Group(); spindle.position.set(-0.1, 2.0, -0.1);
      spindle.add(cyl(0.12, 0.12, 0.5, dark, 0, 0.35, 0, 12)); spindle.add(cyl(0.2, 0.2, 0.28, metal(PAL.yellow, 0.3), 0, 0, 0, 12));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; spindle.add(box(0.06, 0.2, 0.06, steel, Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0.01)); }
      g.add(spindle);
      const coolantPath = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.25, 2.85, -0.48), new THREE.Vector3(1.48, 2.65, -0.42),
        new THREE.Vector3(1.38, 2.25, -0.28), new THREE.Vector3(0.35, 1.95, -0.08),
      ]);
      const coolant = new THREE.Mesh(new THREE.TubeGeometry(coolantPath, 12, 0.035, 7, false), M(PAL.teal, 0.48, 0.12));
      coolant.castShadow = true; coolant.receiveShadow = true; g.add(coolant);
      g.add(sph(0.07, metal(PAL.grey, 0.5), 0.35, 1.94, -0.08, 10));
      anim = (dt, t, k) => { spindle.rotation.y += dt * k * 25; table.position.x = -0.1 + Math.sin(t * 1.1) * 0.35 * k; return k > 0.4 && Math.random() < dt * 0.4 ? 'clank' : null; };
      break;
    }
    case 'drill': {
      g.add(cyl(0.18, 0.22, 2.8, M(PAL.light, 0.5), 0, 1.6, -0.55, 16));
      g.add(box(0.8, 0.65, 0.9, body, 0, 2.7, -0.2, 0.07));
      const tab = cyl(0.58, 0.58, 0.12, steel, 0, 1.15, -0.1, 24); g.add(tab);
      g.add(tor(0.22, 0.045, metal(PAL.grey, 0.46), 0, 2.45, -0.55, 18));
      g.add(box(0.5, 0.3, 0.4, M(PAL.light, 0.4, 0.3), 0, 1.4, -0.1, 0.04));
      for (const x of [-0.2, 0.2]) g.add(box(0.12, 0.24, 0.16, M(PAL.orange, 0.52), x, 1.57, 0.18, 0.025));
      const bit = new THREE.Group(); bit.position.set(0, 2.1, -0.1);
      bit.add(cyl(0.12, 0.12, 0.3, dark, 0, 0.3, 0, 12)); bit.add(cyl(0.05, 0.015, 0.6, metal(0xe0e7ee, 0.2), 0, -0.1, 0, 8)); g.add(bit);
      anim = (dt, t, k) => { bit.rotation.y += dt * k * 30; bit.position.y = 1.95 - (k > 0.05 ? (0.5 + 0.5 * Math.sin(t * 3)) * 0.5 * k : 0) + 0.2; return null; };
      break;
    }
    case 'robot': {
      g.add(cyl(1.15, 1.3, 0.55, M(PAL.light, 0.5), 0, 0.48, -0.1, 28));
      const robotBearing = tor(0.72, 0.07, metal(0xcbd5da, 0.48), 0, 0.77, -0.1, 24); robotBearing.rotation.x = Math.PI / 2; g.add(robotBearing);
      g.add(box(1.5, 0.9, 1.0, body, -0.5, 0.65, 1.0, 0.06));
      const turn = new THREE.Group(); turn.position.set(0, 0.75, -0.1); g.add(turn);
      turn.add(cyl(0.6, 0.7, 0.35, M(PAL.orange, 0.45), 0, 0.17, 0, 20));
      turn.add(box(0.7, 0.6, 0.7, body, 0, 0.6, 0, 0.1));
      const sh = new THREE.Group(); sh.position.set(0, 0.8, 0); turn.add(sh);
      sh.add(sph(0.3, M(PAL.orange, 0.45), 0, 0, 0, 16));
      sh.add(tor(0.32, 0.035, metal(0xc2ccd2, 0.5), 0, 0, 0, 18));
      const a1 = new THREE.Group(); sh.add(a1);
      a1.add(box(0.36, 1.7, 0.36, body, 0, 0.85, 0, 0.12));
      const el = new THREE.Group(); el.position.set(0, 1.7, 0); a1.add(el);
      el.add(sph(0.26, M(PAL.orange, 0.45), 0, 0, 0, 16));
      el.add(tor(0.28, 0.035, metal(0xb9c4ca, 0.48), 0, 0, 0, 18));
      el.add(box(0.3, 1.4, 0.3, body, 0, 0.7, 0, 0.1));
      const wr = new THREE.Group(); wr.position.set(0, 1.4, 0); el.add(wr);
      wr.add(sph(0.2, dark, 0, 0, 0, 12));
      const f1 = box(0.08, 0.4, 0.14, steel, -0.14, 0.3, 0, 0.02); const f2 = box(0.08, 0.4, 0.14, steel, 0.14, 0.3, 0, 0.02); wr.add(f1, f2);
      const held = box(0.3, 0.26, 0.26, M(PAL.yellow, 0.6), 0, 0.5, 0, 0.04); wr.add(held);
      let ph = 0;
      anim = (dt, _t, k) => {
        const prev = ph % 1; ph += dt * 0.35 * k; const s = ph % 1;
        turn.rotation.y = Math.sin(s * Math.PI * 2) * 1.0 * k;
        a1.rotation.z = -0.5 + Math.sin(s * Math.PI * 2 + 1) * 0.35 * k;
        el.rotation.z = 1.0 + Math.sin(s * Math.PI * 4) * 0.4 * k;
        wr.rotation.z = -0.4 + Math.sin(s * Math.PI * 4 + 0.5) * 0.3 * k;
        const o = 0.14 - 0.05 * (0.5 + 0.5 * Math.sin(s * Math.PI * 4));
        f1.position.x = -o; f2.position.x = o; held.visible = Math.sin(s * Math.PI * 2) > -0.3 && k > 0.1;
        return prev > 0.9 && s < 0.1 ? 'servo' : null;
      };
      break;
    }
    case 'packer': {
      g.add(box(2.8, 1.5, 1.5, body, 0, 1.0, -0.15, 0.1));
      g.add(box(2.9, 0.8, 0.9, dark, 0, 0.9, 0.35, 0.05));
      g.add(box(3.0, 0.14, 0.8, M(0x5f6b77, 0.8), 0, 0.72, 0.35, 0.03));
      const bx = box(0.5, 0.4, 0.45, M(0xd9a066, 0.7), 0, 0.97, 0.35, 0.04); g.add(bx);
      const flapL = box(0.9, 0.06, 0.6, M(PAL.light, 0.5), -0.5, 1.9, -0.15, 0.02); const flapR = box(0.9, 0.06, 0.6, M(PAL.light, 0.5), 0.5, 1.9, -0.15, 0.02);
      g.add(flapL, flapR);
      // Twin soft-feed rollers guide the carton into the sealing jaws.
      const feedRollers: THREE.Group[] = [];
      for (const x of [-0.72, 0.72]) {
        const assembly = new THREE.Group(); assembly.position.set(x, 1.12, 0.39);
        const guide = cyl(0.13, 0.13, 0.48, M(PAL.light, 0.54, 0.15), 0, 0, 0, 16); guide.rotation.x = Math.PI / 2; assembly.add(guide);
        const cap = cyl(0.16, 0.16, 0.045, M(PAL.orange, 0.55), 0, 0, 0.25, 14); cap.rotation.x = Math.PI / 2; assembly.add(cap);
        feedRollers.push(assembly); g.add(assembly);
      }
      g.add(box(0.18, 0.48, 0.18, metal(PAL.grey, 0.55), -1.1, 1.45, 0.22, 0.035), box(0.18, 0.48, 0.18, metal(PAL.grey, 0.55), 1.1, 1.45, 0.22, 0.035));
      const roll = cyl(0.3, 0.3, 0.4, M(PAL.orange, 0.5), -0.95, 2.05, -0.15, 16); roll.rotation.z = Math.PI / 2; roll.rotation.x = 0; g.add(roll);
      g.add(box(1.0, 0.5, 0.05, glass(), 0, 1.25, 0.8, 0.01));
      anim = (dt, t, k) => {
        bx.position.x = ((t * 0.5 * k) % 1) * 2.4 - 1.2; if (k < 0.05) bx.position.x = -1.2;
        flapL.rotation.z = Math.sin(t * 2) * 0.2 * k; flapR.rotation.z = -Math.sin(t * 2) * 0.2 * k;
        roll.rotation.x += dt * k * 4;
        for (const feed of feedRollers) feed.rotation.z += dt * k * 8;
        return null;
      };
      break;
    }
    case 'sorter': {
      g.add(box(0.3, 2.3, 0.35, body, -0.75, 1.35, -0.2, 0.07)); g.add(box(0.3, 2.3, 0.35, body, 0.75, 1.35, -0.2, 0.07));
      g.add(box(1.8, 0.35, 0.5, body, 0, 2.55, -0.2, 0.08));
      g.add(box(1.5, 0.2, 1.1, M(0x5f6b77, 0.8), 0, 0.33, -0.05, 0.04));
      // Short infeed deck with two soft guide rails and three driven rollers;
      // the flared side plates clarify that this frame routes physical stock.
      const feedRollers: THREE.Mesh[] = [];
      for (const z of [0.28, 0.58, 0.88]) {
        const roller = cyl(0.085, 0.085, 0.92, metal(0xb4c0c8, 0.5), 0, 0.48, z, 14);
        roller.rotation.z = Math.PI / 2; feedRollers.push(roller); g.add(roller);
      }
      for (const x of [-0.56, 0.56]) g.add(box(0.1, 0.14, 0.95, M(PAL.light, 0.55), x, 0.56, 0.56, 0.045));
      const sideChutes = [box(0.58, 0.1, 0.38, M(0x8b969d, 0.66, 0.16), -0.94, 0.54, -0.04, 0.035), box(0.58, 0.1, 0.38, M(0x8b969d, 0.66, 0.16), 0.94, 0.54, -0.04, 0.035)];
      sideChutes[0].rotation.y = -0.3; sideChutes[1].rotation.y = 0.3; g.add(...sideChutes);
      const beam = glow(0xff6b6b, 1.2); const bm = box(1.4, 0.05, 0.05, beam, 0, 1.2, -0.2, 0.01); g.add(bm);
      const pad = new THREE.Group(); pad.position.set(0, 0.55, 0.1); pad.add(box(0.9, 0.3, 0.08, M(PAL.yellow, 0.5), 0, 0.15, 0, 0.02)); g.add(pad);
      anim = (dt, t, k, state) => {
        const running = state === 'working' || state === 'producing';
        bm.position.y = running ? 0.7 + (0.5 + 0.5 * Math.sin(t * 5)) * 1.4 * k : 0.7;
        beam.emissiveIntensity = running ? 0.5 + k * 1.2 : 0.08;
        pad.rotation.y = running ? Math.sin(t * 2.5) * 0.6 * k : 0;
        for (const roller of feedRollers) roller.rotation.x += dt * (running ? 8 * k : 0);
        return null;
      };
      break;
    }
    case 'cutter': {
      g.add(box(2.6, 0.95, 1.5, body, 0, 0.7, 0, 0.06));
      g.add(box(2.4, 0.1, 1.3, M(0x5f6b77, 0.6, 0.5), 0, 1.2, 0, 0.02));
      g.add(box(1.3, 0.04, 0.9, metal(0xdbe7ef, 0.25), 0, 1.27, 0, 0.01));
      for (const x of [-0.82, 0.82]) {
        g.add(box(0.14, 0.18, 0.22, M(PAL.orange, 0.55), x, 1.39, 0.18, 0.035));
        g.add(box(0.28, 0.07, 0.22, metal(PAL.grey, 0.48), x, 1.5, 0.18, 0.025));
      }
      g.add(box(0.2, 1.6, 0.2, M(PAL.light, 0.5), -1.3, 1.8, -0.55, 0.05)); g.add(box(0.2, 1.6, 0.2, M(PAL.light, 0.5), 1.3, 1.8, -0.55, 0.05));
      g.add(box(2.8, 0.3, 0.3, M(PAL.light, 0.5), 0, 2.5, -0.55, 0.06));
      const head = new THREE.Group(); head.position.set(0, 2.2, -0.55); g.add(head);
      head.add(box(0.58, 0.42, 0.52, M(PAL.light, 0.5), 0, 0.03, 0, 0.09));
      head.add(box(0.4, 0.35, 0.4, dark, 0, 0, 0.04, 0.06));
      const beam = glow(0xff4d6d, 2); const lb = cyl(0.015, 0.015, 0.9, beam, 0, -0.62, 0.0, 6); head.add(lb);
      const spark = glow(0xffe08a, 3); const sp = sph(0.07, spark, 0, -1.07, 0, 8); head.add(sp);
      anim = (_dt, t, k, state) => {
        const cutting = state === 'working' || state === 'producing';
        head.position.x = cutting ? Math.sin(t * 1.3) * 0.7 * k : 0;
        head.position.z = cutting ? -0.55 + (0.5 + 0.5 * Math.sin(t * 2.7)) * 0.8 * k : -0.55;
        lb.visible = cutting; sp.visible = cutting;
        sp.scale.setScalar(cutting ? 0.8 + 0.16 * Math.sin(t * 16) : 0.8);
        return null;
      };
      break;
    }
    case 'printer': {
      for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.add(box(0.22, 3.0, 0.22, body, x, 1.7, z, 0.06));
      g.add(box(2.65, 0.22, 2.65, body, 0, 3.15, 0, 0.07));
      g.add(box(2.3, 0.35, 2.3, M(PAL.light, 0.5), 0, 0.4, 0, 0.06));
      g.add(box(2.35, 2.6, 0.04, glass(0x9fe8e0, 0.18), 0, 1.8, 1.2, 0.01)); g.add(box(2.35, 2.6, 0.04, glass(0x9fe8e0, 0.18), 0, 1.8, -1.2, 0.01));
      g.add(box(0.04, 2.6, 2.35, glass(0x9fe8e0, 0.18), 1.2, 1.8, 0, 0.01)); g.add(box(0.04, 2.6, 2.35, glass(0x9fe8e0, 0.18), -1.2, 1.8, 0, 0.01));
      const gantry = new THREE.Group(); gantry.position.set(0, 1.5, 0); g.add(gantry);
      gantry.add(box(2.2, 0.1, 0.12, steel, 0, 0, 0, 0.02));
      const hd = new THREE.Group(); gantry.add(hd);
      hd.add(box(0.35, 0.3, 0.35, M(PAL.orange, 0.5), 0, 0, 0, 0.05)); hd.add(cyl(0.01, 0.1, 0.22, glow(0xffb36b, 1.5), 0, -0.25, 0, 8));
      const obj = new THREE.Group();
      obj.add(box(0.78, 1.0, 0.78, M(PAL.teal, 0.5), 0, 0, 0, 0.13));
      obj.add(box(0.8, 0.09, 0.8, M(0x8fe2d7, 0.52), 0, 0.48, 0, 0.045));
      obj.add(box(0.38, 0.24, 0.035, M(0x5aa9a1, 0.58), 0, 0.04, 0.4, 0.025));
      obj.add(box(0.08, 0.08, 0.025, M(PAL.orange, 0.56), 0.19, 0.04, 0.43, 0.02));
      obj.position.set(0, 0.08, 0); obj.visible = false; g.add(obj);
      const spool = cyl(0.4, 0.4, 0.5, M(PAL.orange, 0.5), 0, 3.55, -0.9, 20); spool.rotation.z = Math.PI / 2; g.add(spool);
      let prog = 0;
      anim = (dt, t, k) => {
        prog = (prog + dt * 0.18 * k) % 1;
        const h = 0.05 + prog * 1.0; obj.scale.set(1, h, 1); obj.position.y = 0.58 + h * 0.5; obj.visible = k > 0.05;
        gantry.position.z = Math.sin(t * 2.1) * 0.35 * k; gantry.position.y = 1.5;
        hd.position.x = Math.sin(t * 3.3) * 0.8 * k; hd.position.y = 1.025 * h - 0.52;
        spool.rotation.x += dt * k * 2; return null;
      };
      break;
    }
  }
  // A distinct drive package gives every production station a readable power
  // train: cushioned mount, finned motor shell, guarded end bell and live rotor.
  const drive = new THREE.Group();
  drive.position.set(-def.w * 0.5 - 0.16, 0.78, -def.d * 0.24);
  drive.add(box(0.62, 0.64, 0.72, M(0x57646e, 0.64, 0.22), 0, 0, 0, 0.13));
  drive.add(box(0.66, 0.11, 0.75, M(PAL.dark, 0.78, 0.22), 0, -0.32, 0, 0.045));
  const motorCan = cyl(0.23, 0.23, 0.5, M(c, 0.48, 0.28), 0.02, 0.02, 0, 18); motorCan.rotation.z = Math.PI / 2; drive.add(motorCan);
  for (let fin = 0; fin < 5; fin++) {
    const ring = tor(0.235, 0.018, metal(0xaeb9c0, 0.48), -0.16 + fin * 0.08, 0.02, 0, 16);
    ring.rotation.y = Math.PI / 2; drive.add(ring);
  }
  const guard = tor(0.25, 0.035, metal(0xc0c9cf, 0.5), -0.29, 0.02, 0, 18); guard.rotation.y = Math.PI / 2; drive.add(guard);
  const rotor = new THREE.Group(); rotor.position.x = -0.3;
  const hub = cyl(0.075, 0.075, 0.055, metal(PAL.light, 0.36), 0, 0, 0, 12); hub.rotation.z = Math.PI / 2; rotor.add(hub);
  for (let blade = 0; blade < 3; blade++) {
    const fin = box(0.035, 0.2, 0.065, M(PAL.light, 0.52, 0.18), 0, 0.13, 0, 0.025);
    fin.rotation.x = blade * Math.PI * 2 / 3; rotor.add(fin);
  }
  drive.add(rotor); g.add(drive);

  // Machine-family finishing kit: inset service grille, corner fasteners and
  // vibration-isolated feet create a consistent manufactured silhouette.
  const panelW = Math.min(1.25, def.w * 0.42);
  g.add(box(panelW, 0.52, 0.055, M(0x56636d, 0.72, 0.18), -def.w * 0.22, 0.48, def.d / 2 + 0.025, 0.045));
  for (let i = 0; i < 5; i++) {
    g.add(box(panelW * 0.72, 0.035, 0.025, metal(0xaeb8bf, 0.56), -def.w * 0.22, 0.31 + i * 0.075, def.d / 2 + 0.065, 0.012));
  }
  for (const x of [-def.w * 0.22 - panelW * 0.42, -def.w * 0.22 + panelW * 0.42]) {
    for (const y of [0.3, 0.66]) {
      const screw = cyl(0.025, 0.025, 0.018, metal(0xd4dce1, 0.3), x, y, def.d / 2 + 0.062, 8);
      screw.rotation.x = Math.PI / 2; g.add(screw);
    }
  }
  for (const x of [-def.w * 0.39, def.w * 0.39]) for (const z of [-def.d * 0.38, def.d * 0.38]) {
    g.add(box(0.34, 0.12, 0.34, M(0x343b40, 0.92), x, 0.18, z, 0.06));
    g.add(box(0.22, 0.06, 0.22, metal(0x7d878e, 0.58), x, 0.27, z, 0.04));
  }
  const processAnim = anim;
  let driveSpeed = 0;
  anim = (dt, t, k, state) => {
    const active = state === 'working' || state === 'producing';
    drive.visible = state !== 'off';
    const targetSpeed = active ? 14 + k * 8 : 0;
    driveSpeed += (targetSpeed - driveSpeed) * (1 - Math.exp(-8 * dt));
    rotor.rotation.x += dt * driveSpeed;
    return processAnim(dt, t, k, state);
  };
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.matrixAutoUpdate = true; } });
  return { group: g, anim, lamp, screen };
}

// ---------- Логистика ----------
export interface LogiModel { group: THREE.Group; setColor?: (c: number) => void; setSwing?: (s: number) => void; setFill?: (f: number) => void; setLamp?: (c: number) => void }

export function buildLogisticModel(type: string): LogiModel {
  const g = new THREE.Group();
  switch (type) {
    case 'loader': {
      g.add(box(1.85, 0.3, 1.85, M(PAL.dark, 0.7), 0, 0.15, 0, 0.08));
      for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) g.add(box(0.14, 0.9, 0.14, metal(PAL.grey), x, 0.7, z, 0.03));
      g.add(cyl(0.88, 0.42, 0.95, M(PAL.orange, 0.5), 0, 1.3, 0, 24));
      g.add(tor(0.88, 0.07, M(PAL.light, 0.5), 0, 1.78, 0, 24).rotateX(Math.PI / 2));
      const top = glow(0x9fb0c3, 0.5); const disc = cyl(0.72, 0.72, 0.05, top, 0, 1.72, 0, 20); g.add(disc);
      g.add(box(0.9, 0.35, 0.6, M(PAL.light, 0.5), 0, 0.65, 0.0, 0.05));
      g.add(box(0.55, 0.3, 0.25, M(PAL.teal, 0.5), 0.0, 1.0, 0.95, 0.04));
      return { group: g, setColor: (c) => { top.color.setHex(c); top.emissive.setHex(c); } };
    }
    case 'unloader': {
      g.add(box(1.85, 0.3, 1.85, M(PAL.dark, 0.7), 0, 0.15, 0, 0.08));
      g.add(box(1.6, 0.8, 1.6, M(PAL.teal, 0.5), 0, 0.7, 0, 0.12));
      g.add(cyl(0.85, 0.35, 0.7, M(PAL.light, 0.5), 0, 1.45, 0, 24));
      g.add(cyl(0.6, 0.6, 0.05, M(PAL.dark, 0.8), 0, 1.75, 0, 20));
      const lamp = glow(0x6fe0a0, 1.2); g.add(box(0.8, 0.45, 0.06, lamp, 0, 0.8, 0.83, 0.02));
      g.add(box(0.12, 1.3, 0.12, metal(PAL.grey), 0.75, 1.0, 0.75, 0.03));
      return { group: g, setLamp: (c) => { lamp.color.setHex(c); lamp.emissive.setHex(c); } };
    }
    case 'container': {
      g.add(box(1.85, 0.2, 1.85, M(PAL.dark, 0.7), 0, 0.1, 0, 0.06));
      g.add(box(1.8, 1.3, 1.8, M(0x5aa9e6, 0.55), 0, 0.85, 0, 0.1));
      for (let i = -3; i <= 3; i++) { g.add(box(0.07, 1.22, 1.86, M(0x4a8fc7, 0.55), i * 0.24, 0.85, 0, 0.02)); }
      g.add(box(1.86, 0.08, 1.86, M(PAL.light, 0.5), 0, 1.55, 0, 0.03));
      const fill = glow(0x6fe0a0, 1.0); const fb = box(0.12, 1.0, 0.06, fill, 0.8, 0.85, 0.93, 0.02); g.add(fb);
      return { group: g, setFill: (f) => { fb.scale.y = Math.max(0.03, f); fb.position.y = 0.35 + 0.5 * Math.max(0.03, f); } };
    }
    case 'manipulator': {
      g.add(cyl(0.34, 0.4, 0.22, M(PAL.dark, 0.6), 0, 0.11, 0, 16));
      g.add(cyl(0.13, 0.16, 0.5, M(PAL.orange, 0.5), 0, 0.45, 0, 12));
      g.add(sph(0.14, M(PAL.yellow, 0.5), 0, 0.72, 0, 12));
      const arm = new THREE.Group(); arm.position.set(0, 0.72, 0); g.add(arm);
      arm.add(box(0.75, 0.11, 0.13, M(PAL.light, 0.5), 0.36, 0, 0, 0.03));
      arm.add(box(0.1, 0.22, 0.04, metal(PAL.grey), 0.76, 0, 0.07, 0.01)); arm.add(box(0.1, 0.22, 0.04, metal(PAL.grey), 0.76, 0, -0.07, 0.01));
      return { group: g, setSwing: (s) => { arm.rotation.z = Math.PI * (1 - s); } };
    }
    default: {
      // junction pads: splitter | merger | sortbelt
      const col = type === 'splitter' ? PAL.teal : type === 'merger' ? PAL.yellow : PAL.orange;
      g.add(box(0.96, 0.3, 0.96, M(PAL.dark, 0.7), 0, 0.15, 0, 0.06));
      const top = glow(col, 0.35); g.add(box(0.8, 0.06, 0.8, top, 0, 0.32, 0, 0.02));
      const arrow = (x: number, z: number, ry: number, c: number) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 8), M(c, 0.5)); m.position.set(x, 0.5, z); m.rotation.z = -Math.PI / 2; m.rotation.y = ry; m.castShadow = true; g.add(m);
        const rr = new THREE.Group(); rr.position.set(x, 0.5, z); rr.add(m); m.position.set(0, 0, 0); rr.rotation.y = ry; g.add(rr);
      };
      const out = type === 'merger' ? [[0.3, 0, 0]] : [[0.3, 0, 0], [0, 0.3, Math.PI / 2], [0, -0.3, -Math.PI / 2]];
      if (type === 'merger') { arrow(0.3, 0, 0, PAL.white); arrow(-0.3, 0.0, Math.PI, PAL.grey); arrow(0, 0.3, -Math.PI / 2, PAL.grey); arrow(0, -0.3, Math.PI / 2, PAL.grey); }
      else for (const [x, z, r] of out) arrow(x, z, -r, PAL.white);
      return { group: g, setColor: (c) => { top.color.setHex(c); top.emissive.setHex(c); } };
    }
  }
}

// ---------- Работники ----------
export interface WorkerModel { group: THREE.Group; update: (dt: number, walking: boolean, working: boolean, carrying: boolean) => void }
export function buildWorkerModel(role: WorkerRole): WorkerModel {
  const g = new THREE.Group();
  const rc = ROLES[role].color;
  const cloth = M(0x5d6b7a, 0.7); const vest = M(rc, 0.6); const skin = M(0xf2c9a0, 0.7);
  const legL = new THREE.Group(); legL.position.set(-0.11, 0.8, 0); const legR = new THREE.Group(); legR.position.set(0.11, 0.8, 0);
  for (const l of [legL, legR]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.55, 4, 8), cloth); m.position.y = -0.34; m.castShadow = true; l.add(m); l.add(box(0.15, 0.1, 0.24, M(PAL.black, 0.8), 0, -0.76, 0.04, 0.03)); g.add(l); }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), vest); torso.position.y = 1.15; torso.castShadow = true; g.add(torso);
  const stripe = tor(0.205, 0.025, glow(0xffffff, 0.35), 0, 1.12, 0, 16); stripe.rotation.x = Math.PI / 2; g.add(stripe);
  const head = sph(0.17, skin, 0, 1.68, 0, 14); g.add(head);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(rc === 0xffd25e ? 0xffd25e : 0xf4f6f8, 0.5)); hat.position.set(0, 1.71, 0); hat.castShadow = true; g.add(hat);
  g.add(cyl(0.2, 0.2, 0.025, M(rc, 0.5), 0, 1.72, 0.02, 14));
  const armL = new THREE.Group(); armL.position.set(-0.27, 1.38, 0); const armR = new THREE.Group(); armR.position.set(0.27, 1.38, 0);
  for (const a of [armL, armR]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.42, 4, 8), vest); m.position.y = -0.27; m.castShadow = true; a.add(m); a.add(sph(0.065, skin, 0, -0.56, 0, 8)); g.add(a); }
  const crate = box(0.38, 0.28, 0.3, M(0xd9a066, 0.7), 0, 1.15, 0.38, 0.04); crate.visible = false; g.add(crate);
  let ph = Math.random() * 6;
  return {
    group: g,
    update(dt, walking, working, carrying) {
      crate.visible = carrying;
      if (walking) {
        ph += dt * 7;
        const s = Math.sin(ph);
        legL.rotation.x = s * 0.7; legR.rotation.x = -s * 0.7;
        armL.rotation.x = carrying ? -1.2 : -s * 0.6; armR.rotation.x = carrying ? -1.2 : s * 0.6;
        g.children[0].position.y = 0.8; torso.position.y = 1.15 + Math.abs(Math.sin(ph * 1)) * 0.02;
      } else {
        legL.rotation.x *= 0.85; legR.rotation.x *= 0.85;
        if (working) { ph += dt * 6; armL.rotation.x = -0.9 + Math.sin(ph) * 0.35; armR.rotation.x = -0.9 + Math.sin(ph + 1.5) * 0.35; }
        else { armL.rotation.x *= 0.9; armR.rotation.x *= 0.9; }
      }
    },
  };
}

export { itemMat };
