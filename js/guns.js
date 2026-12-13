// Wapens: statistieken en procedureel gemodelleerde 3D-wapens (afgeronde vormen, metaal/kunststof/hout met reflecties).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const D = Math.PI / 180;
// dmg = schade per kogel; rate = seconden tussen schoten; rec = [omhoog, opzij] in graden; spread = [heup, richten] in graden
export const WEAPONS = {
  m4: { name: 'M4', cls: 'Aanvalsgeweer', dmg: 27, rate: 0.075, auto: true, mag: 30, reload: 2.0, reloadEmpty: 2.45, range: [38, 70], minDmg: 21, head: 1.45,
    rec: [0.85, 0.32], recBias: 0.12, spread: [2.4, 0.12], adsTime: 0.21, move: 0.95, kick: 0.045, snd: { body: 1900, boom: 120, len: 0.09, mech: 1 }, shell: true },
  ak: { name: 'AK', cls: 'Aanvalsgeweer', dmg: 33, rate: 0.1, auto: true, mag: 30, reload: 2.3, reloadEmpty: 2.75, range: [42, 75], minDmg: 25, head: 1.45,
    rec: [1.3, 0.55], recBias: -0.2, spread: [2.8, 0.18], adsTime: 0.24, move: 0.93, kick: 0.06, snd: { body: 1300, boom: 95, len: 0.12, mech: 1 }, shell: true },
  mp5: { name: 'MP5', cls: 'Machinepistool', dmg: 23, rate: 0.068, auto: true, mag: 30, reload: 1.85, reloadEmpty: 2.2, range: [16, 30], minDmg: 15, head: 1.4,
    rec: [0.55, 0.3], recBias: 0.05, spread: [1.9, 0.2], adsTime: 0.16, move: 1.04, kick: 0.035, snd: { body: 2400, boom: 140, len: 0.07, mech: 1 }, shell: true },
  pistol: { name: 'Pistool', cls: 'Pistool', dmg: 30, rate: 0.11, auto: false, mag: 15, reload: 1.45, reloadEmpty: 1.7, range: [18, 35], minDmg: 20, head: 1.5,
    rec: [1.4, 0.3], recBias: 0, spread: [1.6, 0.25], adsTime: 0.13, move: 1.08, kick: 0.05, snd: { body: 2600, boom: 160, len: 0.07 }, shell: true, pistol: true },
};
// niet-selecteerbare 'wapens' voor de killfeed en schade
WEAPONS.drone = { name: 'Gevechtsdrone', dmg: 15, rate: 0.12, auto: true, mag: 999, reload: 1, reloadEmpty: 1, range: [25, 60], minDmg: 9, head: 1.2, rec: [0, 0], recBias: 0, spread: [2, 2], adsTime: 0.2, move: 1, kick: 0, snd: { body: 3200, boom: 200, len: 0.05 } };
export const PRIMARIES = ['m4', 'ak', 'mp5'];
export const SECONDARIES = ['pistol'];
export function damageAt(w, dist) {
  const W = WEAPONS[w]; if (dist <= W.range[0]) return W.dmg; if (dist >= W.range[1]) return W.minDmg;
  return W.dmg + (W.minDmg - W.dmg) * (dist - W.range[0]) / (W.range[1] - W.range[0]);
}

// ---------------- materialen ----------------
const MAT = {};
function mats() {
  if (MAT.poly) return MAT;
  const s = o => new THREE.MeshStandardMaterial(o);
  MAT.poly = s({ color: '#1c1d20', roughness: 0.62, metalness: 0.15 });
  MAT.metal = s({ color: '#2c2f33', roughness: 0.38, metalness: 0.85 });
  MAT.steel = s({ color: '#5a5e63', roughness: 0.3, metalness: 0.95 });
  MAT.wood = s({ color: '#7b3b1a', roughness: 0.48, metalness: 0.05 });
  MAT.bake = s({ color: '#5a2a14', roughness: 0.4, metalness: 0.1 });
  MAT.brass = s({ color: '#c9973e', roughness: 0.3, metalness: 1 });
  MAT.glow = s({ color: '#1a3a1a', emissive: '#7dff6a', emissiveIntensity: 1.5 });
  return MAT;
}
const gcache = new Map();
function rb(w, h, d, r) { const k = [w, h, d, r].join(); if (!gcache.has(k)) gcache.set(k, new RoundedBoxGeometry(w, h, d, 2, r ?? Math.min(w, h, d) * 0.22)); return gcache.get(k); }
function cyl(r1, r2, l, s = 14) { const k = 'c' + [r1, r2, l, s].join(); if (!gcache.has(k)) gcache.set(k, new THREE.CylinderGeometry(r1, r2, l, s)); return gcache.get(k); }

// Een bouwer verzamelt onderdelen per materiaal en voegt ze samen (weinig draw calls).
class Builder {
  constructor() { this.parts = new Map(); this.g = new THREE.Group(); }
  add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, target) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m); const key = target || this.g; let a = this.parts.get(key); if (!a) this.parts.set(key, a = new Map()); let l = a.get(mat); if (!l) a.set(mat, l = []); l.push(g); return this;
  }
  box(w, h, d, mat, x, y, z, rx, ry, rz, t, r) { return this.add(rb(w, h, d, r), mat, x, y, z, rx, ry, rz, t); }
  tube(r, l, mat, x, y, z, rx = Math.PI / 2, t, r2) { return this.add(cyl(r, r2 ?? r, l), mat, x, y, z, rx, 0, 0, t); }
  build() {
    for (const [grp, mm] of this.parts) for (const [mat, list] of mm) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = true; grp.add(mesh); list.forEach(g => g.dispose()); }
    return this.g;
  }
}
function rail(B, M, z0, z1, y) { B.box(0.022, 0.008, z1 - z0, M.metal, 0, y, (z0 + z1) / 2, 0, 0, 0, null, 0.002); for (let z = z0 + 0.006; z < z1; z += 0.01) B.box(0.024, 0.006, 0.005, M.metal, 0, y + 0.006, z, 0, 0, 0, null, 0.001); }
function anchor(g, name, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.name = name; g.add(o); g.userData[name] = o; return o; }

// Bouwt een wapenmodel. Het wapen wijst naar -Z; oorsprong ligt bij de handgreep.
export function buildGun(key, lowDetail = false) {
  const M = mats(), B = new Builder(), g = B.g, u = g.userData; u.key = key;
  const mag = new THREE.Group(); g.add(mag); u.mag = mag;
  if (key === 'm4') {
    B.box(0.05, 0.062, 0.27, M.metal, 0, 0.045, -0.03);                 // bovenste behuizing
    B.box(0.046, 0.055, 0.19, M.metal, 0, -0.005, -0.01);              // onderste behuizing
    B.box(0.054, 0.058, 0.31, M.poly, 0, 0.046, -0.32, 0, 0, 0, null, 0.012); // handbescherming
    for (let i = 0; i < 6; i++) B.box(0.056, 0.012, 0.03, M.metal, 0, 0.046 + (i % 2 ? 0.012 : -0.012), -0.2 - i * 0.045, 0, 0, 0, null, 0.002);
    rail(B, M, -0.47, 0.1, 0.081);
    B.tube(0.0085, 0.14, M.metal, 0, 0.046, -0.54); B.tube(0.013, 0.055, M.metal, 0, 0.046, -0.62); // loop + vlamdemper
    B.box(0.02, 0.03, 0.022, M.metal, 0, 0.065, -0.48); B.box(0.006, 0.032, 0.006, M.metal, 0, 0.1, -0.48); // vizierkorrel
    B.box(0.024, 0.014, 0.03, M.metal, 0, 0.092, 0.07); B.add(new THREE.TorusGeometry(0.0085, 0.0028, 6, 16), M.metal, 0, 0.1155, 0.078); B.box(0.004, 0.01, 0.006, M.metal, 0, 0.1035, 0.078);
    B.box(0.03, 0.11, 0.045, M.poly, 0, -0.07, 0.09, -0.32);           // pistoolgreep
    B.box(0.012, 0.006, 0.07, M.metal, 0, -0.04, 0.035);              // beugel
    B.tube(0.017, 0.2, M.metal, 0, 0.03, 0.2); B.box(0.042, 0.085, 0.17, M.poly, 0, 0.012, 0.3, 0, 0, 0, null, 0.012); B.box(0.044, 0.09, 0.02, M.poly, 0, 0.008, 0.39); // kolf
    B.box(0.03, 0.01, 0.03, M.metal, 0, 0.08, 0.1); B.box(0.05, 0.008, 0.012, M.metal, 0, 0.08, 0.115); // spanhendel
    B.box(0.004, 0.018, 0.05, M.poly, 0.026, 0.045, -0.02);            // uitwerpopening
    B.box(0.03, 0.04, 0.09, M.metal, 0, -0.03, -0.07);                 // magazijnschacht
    B.box(0.026, 0.09, 0.062, M.metal, 0, -0.045, 0, 0.12, 0, 0, mag); B.box(0.026, 0.07, 0.06, M.metal, 0, -0.12, 0.012, 0.28, 0, 0, mag); B.box(0.03, 0.012, 0.066, M.poly, 0, -0.158, 0.024, 0.28, 0, 0, mag);
    mag.position.set(0, -0.03, -0.07);
    u.sightY = 0.1155; u.support = [0, -0.008, -0.2]; u.muzzle = [0, 0.046, -0.66]; u.charge = [-0.032, 0.035, -0.03]; u.eject = [0.03, 0.05, -0.02];
  } else if (key === 'ak') {
    B.box(0.048, 0.07, 0.3, M.metal, 0, 0.022, -0.04);
    B.box(0.046, 0.025, 0.26, M.metal, 0, 0.065, -0.03, 0, 0, 0, null, 0.012);
    B.box(0.054, 0.05, 0.19, M.wood, 0, 0.018, -0.3, 0, 0, 0, null, 0.014); B.tube(0.017, 0.18, M.wood, 0, 0.062, -0.29);
    B.tube(0.009, 0.25, M.metal, 0, 0.03, -0.5); B.tube(0.006, 0.2, M.metal, 0, 0.062, -0.46);
    B.box(0.02, 0.05, 0.03, M.metal, 0, 0.05, -0.56); B.box(0.006, 0.035, 0.006, M.metal, 0, 0.088, -0.56);
    B.box(0.018, 0.02, 0.05, M.metal, 0, 0.03, -0.645, 0.3);
    B.box(0.026, 0.02, 0.06, M.metal, 0, 0.083, -0.17); B.box(0.006, 0.01, 0.006, M.metal, 0, 0.096, -0.15);
    B.box(0.03, 0.1, 0.045, M.bake, 0, -0.06, 0.08, -0.38);
    B.box(0.012, 0.006, 0.06, M.metal, 0, -0.025, 0.03);
    B.box(0.04, 0.085, 0.27, M.wood, 0, -0.008, 0.25, 0.12, 0, 0, null, 0.014); B.box(0.042, 0.1, 0.02, M.metal, 0, -0.025, 0.385, 0.12);
    B.box(0.012, 0.012, 0.035, M.metal, 0.03, 0.04, 0.02); B.box(0.004, 0.02, 0.07, M.poly, 0.025, 0.035, -0.05);
    const mc = M.bake;
    B.box(0.026, 0.06, 0.065, mc, 0, -0.03, 0, 0.12, 0, 0, mag); B.box(0.026, 0.06, 0.065, mc, 0, -0.085, -0.015, 0.35, 0, 0, mag); B.box(0.026, 0.06, 0.065, mc, 0, -0.135, -0.04, 0.58, 0, 0, mag); B.box(0.03, 0.01, 0.07, M.metal, 0, -0.165, -0.06, 0.58, 0, 0, mag);
    mag.position.set(0, -0.012, -0.1);
    u.sightY = 0.097; u.support = [0, -0.0, -0.21]; u.muzzle = [0, 0.03, -0.66]; u.charge = [0.04, 0.04, 0.02]; u.eject = [0.03, 0.04, -0.06];
  } else if (key === 'mp5') {
    B.box(0.046, 0.058, 0.3, M.metal, 0, 0.03, -0.05, 0, 0, 0, null, 0.018);
    B.tube(0.015, 0.2, M.metal, 0, 0.068, -0.26);
    B.box(0.05, 0.052, 0.15, M.poly, 0, 0.012, -0.27, 0, 0, 0, null, 0.02);
    B.tube(0.008, 0.08, M.metal, 0, 0.03, -0.38); for (let i = 0; i < 3; i++) B.box(0.008, 0.008, 0.02, M.metal, Math.cos(i * 2.1) * 0.012, 0.03 + Math.sin(i * 2.1) * 0.012, -0.41);
    const ring = new THREE.TorusGeometry(0.014, 0.003, 6, 14); B.add(ring, M.metal, 0, 0.098, -0.33); B.box(0.006, 0.02, 0.006, M.metal, 0, 0.09, -0.33); B.box(0.012, 0.025, 0.012, M.metal, 0, 0.078, -0.33);
    B.add(new THREE.TorusGeometry(0.0085, 0.003, 6, 16), M.metal, 0, 0.1, 0.07); B.box(0.006, 0.012, 0.008, M.metal, 0, 0.087, 0.07); B.box(0.022, 0.012, 0.022, M.metal, 0, 0.078, 0.07); // achterkorrel als ring
    B.box(0.03, 0.1, 0.045, M.poly, 0, -0.06, 0.07, -0.3); B.box(0.04, 0.045, 0.12, M.poly, 0, -0.012, 0.04);
    B.tube(0.005, 0.2, M.metal, 0.018, 0.022, 0.2); B.tube(0.005, 0.2, M.metal, -0.018, 0.022, 0.2); B.box(0.05, 0.085, 0.018, M.poly, 0, -0.005, 0.3, 0, 0, 0, null, 0.006);
    B.box(0.008, 0.008, 0.05, M.metal, -0.028, 0.068, -0.22);
    B.box(0.022, 0.07, 0.05, M.metal, 0, -0.035, 0, 0.2, 0, 0, mag); B.box(0.022, 0.07, 0.05, M.metal, 0, -0.1, -0.02, 0.38, 0, 0, mag);
    mag.position.set(0, -0.0, -0.12);
    u.sightY = 0.1; u.support = [0, -0.01, -0.21]; u.muzzle = [0, 0.03, -0.43]; u.charge = [-0.03, 0.068, -0.22]; u.eject = [0.03, 0.045, -0.06];
  } else if (key === 'pistol') {
    const slide = new THREE.Group(); g.add(slide); u.slide = slide;
    B.box(0.028, 0.032, 0.19, M.metal, 0, 0.0, 0, 0, 0, 0, slide, 0.006);
    for (let i = 0; i < 5; i++) B.box(0.029, 0.024, 0.003, M.poly, 0, 0, 0.065 + i * 0.006, 0, 0, 0, slide, 0.001);
    B.box(0.005, 0.006, 0.005, M.glow, 0, 0.019, -0.088, 0, 0, 0, slide, 0.001); B.box(0.005, 0.006, 0.005, M.glow, -0.007, 0.019, 0.085, 0, 0, 0, slide, 0.001); B.box(0.005, 0.006, 0.005, M.glow, 0.007, 0.019, 0.085, 0, 0, 0, slide, 0.001);
    slide.position.set(0, 0.06, -0.06);
    B.tube(0.006, 0.02, M.metal, 0, 0.06, -0.158);
    B.box(0.026, 0.022, 0.16, M.poly, 0, 0.034, -0.065); B.box(0.028, 0.1, 0.048, M.poly, 0, -0.012, 0.0, -0.22, 0, 0, null, 0.01);
    B.box(0.01, 0.006, 0.05, M.poly, 0, 0.012, -0.04); B.box(0.006, 0.016, 0.006, M.metal, 0, 0.02, -0.035);
    B.box(0.024, 0.09, 0.04, M.metal, 0, -0.03, 0, -0.22, 0, 0, mag); B.box(0.03, 0.012, 0.046, M.poly, 0, -0.078, 0.012, -0.22, 0, 0, mag);
    mag.position.set(0, -0.005, 0.0);
    u.sightY = 0.0795; u.support = [-0.012, -0.03, 0.01]; u.muzzle = [0, 0.06, -0.17]; u.charge = [0, 0.06, -0.02]; u.eject = [0.02, 0.07, -0.06];
  }
  B.build();
  u.magRest = mag.position.clone(); u.magRot = mag.rotation.clone();
  anchor(g, 'muzzleO', ...u.muzzle);
  g.traverse(o => { if (o.isMesh) { o.castShadow = !lowDetail; o.receiveShadow = false; } });
  return g;
}

// losse huls (voor uitgeworpen patronen)
export function shellMesh() { const M = mats(); return new THREE.Mesh(cyl(0.0045, 0.0045, 0.022, 6), M.brass); }
export function magMesh(key) { const g = buildGun(key, true); const m = g.userData.mag; g.remove(m); return m; }
