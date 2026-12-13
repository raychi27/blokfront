// Wapens: statistieken en procedureel gemodelleerde 3D-wapens (afgeronde vormen, metaal/kunststof/hout met reflecties).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const D = Math.PI / 180;
// dmg = schade per kogel; rate = seconden tussen schoten; rec = [omhoog, opzij] in graden; spread = [heup, richten] in graden
// pat = terugslagpatroon [frequentie, fase, sterkte]: kogels zwaaien voorspelbaar opzij, zodat je het kunt leren beheersen
// hip/adsz = plek van het wapen in beeld; zoom = inzoomen bij richten; grab = waar de linkerhand het magazijn pakt
export const WEAPONS = {
  m4: { name: 'M4', cls: 'Aanvalsgeweer', dmg: 27, rate: 0.075, auto: true, mag: 30, reload: 2.0, reloadEmpty: 2.45, range: [38, 70], minDmg: 21, head: 1.45,
    rec: [0.8, 0.28], recBias: 0.15, pat: [0.55, 0.4, 0.8], spread: [2.4, 0.12], adsTime: 0.22, move: 0.95, kick: 0.045, snd: { body: 1900, boom: 120, len: 0.09, mech: 1 }, shell: true,
    hip: [0.135, -0.168, -0.47], adsz: -0.33, zoom: 1.22, grab: [0, -0.12, 0.02] },
  ak: { name: 'AK', cls: 'Aanvalsgeweer', dmg: 33, rate: 0.1, auto: true, mag: 30, reload: 2.3, reloadEmpty: 2.75, range: [42, 75], minDmg: 25, head: 1.45,
    rec: [1.25, 0.5], recBias: 0.25, pat: [0.42, 1.2, 1], spread: [2.8, 0.18], adsTime: 0.26, move: 0.93, kick: 0.06, snd: { body: 1300, boom: 95, len: 0.12, mech: 1 }, shell: true,
    hip: [0.135, -0.162, -0.47], adsz: -0.33, zoom: 1.22, grab: [0, -0.1, -0.02] },
  mp5: { name: 'MP5', cls: 'Machinepistool', dmg: 23, rate: 0.068, auto: true, mag: 30, reload: 1.85, reloadEmpty: 2.2, range: [16, 30], minDmg: 15, head: 1.4,
    rec: [0.52, 0.3], recBias: -0.1, pat: [0.9, 0, 0.7], spread: [1.9, 0.2], adsTime: 0.17, move: 1.04, kick: 0.035, snd: { body: 2400, boom: 140, len: 0.07, mech: 1 }, shell: true,
    hip: [0.125, -0.155, -0.43], adsz: -0.31, zoom: 1.2, grab: [0, -0.09, 0] },
  vector: { name: 'Vector', cls: 'Machinepistool', dmg: 19, rate: 0.052, auto: true, mag: 25, reload: 1.75, reloadEmpty: 2.1, range: [12, 24], minDmg: 12, head: 1.4,
    rec: [0.38, 0.34], recBias: 0, pat: [1.3, 0.5, 0.9], spread: [1.7, 0.22], adsTime: 0.15, move: 1.06, kick: 0.03, snd: { body: 2700, boom: 150, len: 0.06, mech: 1 }, shell: true,
    hip: [0.125, -0.152, -0.42], adsz: -0.3, zoom: 1.18, grab: [0, -0.09, 0.01] },
  rpk: { name: 'RPK', cls: 'Lichte mitrailleur', dmg: 30, rate: 0.086, auto: true, mag: 75, reload: 4.3, reloadEmpty: 4.8, range: [45, 80], minDmg: 23, head: 1.4,
    rec: [0.95, 0.42], recBias: 0.3, pat: [0.3, 2, 1], spread: [3.4, 0.2], adsTime: 0.4, move: 0.86, kick: 0.055, snd: { body: 1250, boom: 90, len: 0.12, mech: 1 }, shell: true,
    hip: [0.14, -0.165, -0.5], adsz: -0.34, zoom: 1.25, grab: [0, -0.06, 0.02] },
  sks: { name: 'SKS', cls: 'Precisiegeweer', dmg: 58, rate: 0.17, auto: false, mag: 15, reload: 2.4, reloadEmpty: 2.8, range: [55, 95], minDmg: 48, head: 1.6,
    rec: [2.1, 0.4], recBias: 0.1, pat: [0.8, 0, 0.5], spread: [3.6, 0.05], adsTime: 0.3, move: 0.92, kick: 0.08, snd: { body: 1100, boom: 85, len: 0.15, mech: 1 }, shell: true,
    hip: [0.135, -0.165, -0.5], adsz: -0.34, zoom: 1.45, grab: [0, -0.09, 0] },
  l96: { name: 'L96', cls: 'Sluipschuttersgeweer', dmg: 155, rate: 1.15, auto: false, mag: 5, reload: 3.2, reloadEmpty: 3.6, range: [80, 160], minDmg: 120, head: 1.6, legMult: 0.65,
    rec: [4.5, 0.6], recBias: 0, pat: [0, 0, 0], spread: [9, 0], adsTime: 0.5, move: 0.87, kick: 0.12, snd: { body: 900, boom: 70, len: 0.2, mech: 1 }, shell: true, bolt: true, scope: 4,
    hip: [0.14, -0.17, -0.5], adsz: -0.3, zoom: 4, grab: [0, -0.08, 0], noOptic: true },
  m870: { name: 'M870', cls: 'Shotgun', dmg: 22, pellets: 8, rate: 0.85, auto: false, mag: 6, reload: 3.0, reloadEmpty: 3.4, range: [6, 15], minDmg: 6, head: 1.2,
    rec: [3.4, 0.6], recBias: 0, pat: [0, 0, 0], spread: [5.5, 3.6], adsTime: 0.23, move: 0.98, kick: 0.11, snd: { body: 800, boom: 70, len: 0.16, mech: 0 }, shell: true, pump: true,
    hip: [0.135, -0.165, -0.47], adsz: -0.34, zoom: 1.12, grab: [0, -0.04, 0.02] },
  pistol: { name: 'Pistool', cls: 'Pistool', dmg: 30, rate: 0.11, auto: false, mag: 15, reload: 1.45, reloadEmpty: 1.7, range: [18, 35], minDmg: 20, head: 1.5,
    rec: [1.4, 0.3], recBias: 0, pat: [0.7, 0, 0.6], spread: [1.6, 0.25], adsTime: 0.13, move: 1.08, kick: 0.05, snd: { body: 2600, boom: 160, len: 0.07 }, shell: true, pistol: true,
    hip: [0.11, -0.13, -0.42], adsz: -0.4, zoom: 1.12, grab: [0, -0.07, 0.015] },
  revolver: { name: '.357', cls: 'Revolver', dmg: 62, rate: 0.32, auto: false, mag: 6, reload: 2.5, reloadEmpty: 2.5, range: [20, 40], minDmg: 42, head: 1.5,
    rec: [3.2, 0.5], recBias: 0, pat: [0, 0, 0], spread: [2.2, 0.3], adsTime: 0.17, move: 1.05, kick: 0.09, snd: { body: 1000, boom: 90, len: 0.13 }, pistol: true,
    hip: [0.11, -0.13, -0.42], adsz: -0.4, zoom: 1.15, grab: [0, -0.03, 0.02] },
  rpg: { name: 'RPG', cls: 'Raketwerper', dmg: 0, rate: 1, auto: false, mag: 1, reserve: 2, reload: 3.2, reloadEmpty: 3.2, range: [0, 1], minDmg: 0, head: 1,
    rec: [3, 0.5], recBias: 0, pat: [0, 0, 0], spread: [4, 0.4], adsTime: 0.38, move: 0.9, kick: 0.14, snd: { body: 500, boom: 60, len: 0.3 }, rocket: true, noAtt: true,
    hip: [0.16, -0.14, -0.45], adsz: -0.36, zoom: 1.3, grab: [0, 0.02, 0.06] },
};
// niet-selecteerbare 'wapens' voor de killfeed en schade
WEAPONS.drone = { name: 'Gevechtsdrone', dmg: 15, rate: 0.12, auto: true, mag: 999, reload: 1, reloadEmpty: 1, range: [25, 60], minDmg: 9, head: 1.2, rec: [0, 0], recBias: 0, spread: [2, 2], adsTime: 0.2, move: 1, kick: 0, snd: { body: 3200, boom: 200, len: 0.05 } };
WEAPONS.turret = Object.assign({}, WEAPONS.drone, { name: 'Wachtgeschut', dmg: 17, rate: 0.11, range: [30, 60] });
WEAPONS.heli = Object.assign({}, WEAPONS.drone, { name: 'Helikopter', dmg: 26, rate: 0.09, range: [60, 120], minDmg: 20 });
WEAPONS.gunship = Object.assign({}, WEAPONS.drone, { name: 'Hemelkanon', dmg: 0 });
// doorschietkracht door hout/gips (1 = normaal)
for (const [k, v] of Object.entries({ l96: 1.35, rpk: 1.25, sks: 1.2, ak: 1.1, revolver: 1.1, mp5: 0.85, vector: 0.8, pistol: 0.8, m870: 0.6 })) if (WEAPONS[k]) WEAPONS[k].pen = v;
export const PRIMARIES = ['m4', 'ak', 'mp5', 'vector', 'rpk', 'sks', 'l96', 'm870'];
export const SECONDARIES = ['pistol', 'revolver', 'rpg'];

// ---------------- attachments ----------------
// Elk onderdeel verandert de statistieken. Je speelt ze per wapen vrij door met dat wapen te spelen (wapen-XP).
export const ATT = {
  optic: { name: 'Vizier', list: {
    red: { name: 'Red dot', desc: 'Strak rood puntje, nauwelijks zoom', fx: { adsTime: 1.04 } },
    holo: { name: 'Holografisch', desc: 'Ring met punt, ruim zicht', fx: { adsTime: 1.06 } },
    acog: { name: '3x vizier', desc: 'Zoomt 2,4x in, trager richten', fx: { adsTime: 1.22, zoom: 2.4 } },
  } },
  muzzle: { name: 'Loop', list: {
    supp: { name: 'Geluiddemper', desc: 'Niet op de minimap als je schiet, bots horen je minder ver', fx: { quiet: 1, range: 1.08, adsTime: 1.04 } },
    comp: { name: 'Compensator', desc: '20% minder terugslag omhoog', fx: { recUp: 0.8, adsTime: 1.04 } },
    brake: { name: 'Mondingsrem', desc: '30% minder terugslag opzij', fx: { recSide: 0.7, adsTime: 1.03 } },
  } },
  grip: { name: 'Greep', list: {
    vert: { name: 'Verticale greep', desc: '15% minder terugslag', fx: { recUp: 0.88, recSide: 0.85, adsTime: 1.05 } },
    angled: { name: 'Schuine greep', desc: '15% sneller richten', fx: { adsTime: 0.85 } },
  } },
  mag: { name: 'Magazijn', list: {
    ext: { name: 'Groot magazijn', desc: '+50% kogels, trager herladen en richten', fx: { mag: 1.5, reload: 1.15, adsTime: 1.1, move: 0.97 } },
    fast: { name: 'Snel magazijn', desc: '25% sneller herladen', fx: { reload: 0.75 } },
    small: { name: 'Klein magazijn', desc: '-30% kogels, sneller richten en lopen', fx: { mag: 0.7, adsTime: 0.86, move: 1.03 } },
  } },
  stock: { name: 'Kolf', list: {
    light: { name: 'Lichte kolf', desc: 'Sneller lopen en richten, iets meer terugslag', fx: { move: 1.05, adsTime: 0.9, recUp: 1.1 } },
    heavy: { name: 'Zware kolf', desc: '12% minder terugslag, iets trager', fx: { recUp: 0.88, recSide: 0.88, move: 0.96 } },
  } },
};
export const SLOTS = Object.keys(ATT);
// volgorde waarin onderdelen vrijkomen (wapenlevel 2, 3, 4, ...)
const UNLOCK = ['red', 'supp', 'vert', 'ext', 'holo', 'comp', 'fast', 'angled', 'light', 'acog', 'brake', 'heavy', 'small'];
export function slotsFor(key) {
  const W = WEAPONS[key]; if (!W || W.noAtt) return [];
  const sl = W.pistol ? ['optic', 'muzzle', 'mag'] : W.pump ? ['optic', 'muzzle', 'grip', 'stock'] : ['optic', 'muzzle', 'grip', 'mag', 'stock'];
  return W.noOptic ? sl.filter(s => s !== 'optic') : sl;
}
export function attUnlockLevel(id) { return UNLOCK.indexOf(id) + 2; }
// wapen-XP: level n vraagt 200(n-1) + 50(n-1)^2 XP
export const WMAX = 15;
export const wxpFor = n => 200 * (n - 1) + 50 * (n - 1) * (n - 1);
export function wlevel(xp) { let n = 1; while (n < WMAX && xp >= wxpFor(n + 1)) n++; return n; }
// effectieve statistieken met attachments (gecachet)
const statCache = new Map();
export function wstats(key, att) {
  const ck = key + '|' + (att ? SLOTS.map(s => att[s] || '').join(',') : ''); if (statCache.has(ck)) return statCache.get(ck);
  const B = WEAPONS[key], W = Object.assign({}, B, { rec: B.rec.slice(), range: B.range.slice(), key, att: Object.assign({}, att || {}) });
  for (const s of slotsFor(key)) {
    const id = att && att[s]; const a = id && ATT[s].list[id]; if (!a) { delete W.att[s]; continue; }
    const f = a.fx;
    if (f.adsTime) W.adsTime *= f.adsTime; if (f.move) W.move *= f.move; if (f.reload) { W.reload *= f.reload; W.reloadEmpty *= f.reload; }
    if (f.mag) W.mag = Math.max(1, Math.round(B.mag * f.mag)); if (f.recUp) W.rec[0] *= f.recUp; if (f.recSide) W.rec[1] *= f.recSide;
    if (f.range) { W.range[0] *= f.range; W.range[1] *= f.range; } if (f.quiet) W.quiet = true; if (f.zoom) W.zoom = f.zoom;
  }
  statCache.set(ck, W); return W;
}
export function damageAt(w, dist) {
  const W = typeof w === 'string' ? WEAPONS[w] : w; if (dist <= W.range[0]) return W.dmg; if (dist >= W.range[1]) return W.minDmg;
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
export function buildGun(key, lowDetail = false, att = null) {
  const M = mats(), B = new Builder(), g = B.g, u = g.userData; u.key = key; u.railY = null; const irons = !(att && att.optic);
  const mag = new THREE.Group(); g.add(mag); u.mag = mag;
  if (key === 'm4') {
    B.box(0.05, 0.062, 0.27, M.metal, 0, 0.045, -0.03);                 // bovenste behuizing
    B.box(0.046, 0.055, 0.19, M.metal, 0, -0.005, -0.01);              // onderste behuizing
    B.box(0.054, 0.058, 0.31, M.poly, 0, 0.046, -0.32, 0, 0, 0, null, 0.012); // handbescherming
    for (let i = 0; i < 6; i++) B.box(0.056, 0.012, 0.03, M.metal, 0, 0.046 + (i % 2 ? 0.012 : -0.012), -0.2 - i * 0.045, 0, 0, 0, null, 0.002);
    rail(B, M, -0.47, 0.1, 0.081);
    B.tube(0.0085, 0.14, M.metal, 0, 0.046, -0.54); B.tube(0.013, 0.055, M.metal, 0, 0.046, -0.62); // loop + vlamdemper
    B.box(0.02, 0.03, 0.022, M.metal, 0, 0.065, -0.48); if (irons) B.box(0.006, 0.032, 0.006, M.metal, 0, 0.1, -0.48); // vizierkorrel
    if (irons) B.box(0.024, 0.014, 0.03, M.metal, 0, 0.092, 0.07); if (irons) { B.add(new THREE.TorusGeometry(0.0085, 0.0028, 6, 16), M.metal, 0, 0.1155, 0.078); B.box(0.004, 0.01, 0.006, M.metal, 0, 0.1035, 0.078); }
    B.box(0.03, 0.11, 0.045, M.poly, 0, -0.07, 0.09, -0.32);           // pistoolgreep
    B.box(0.012, 0.006, 0.07, M.metal, 0, -0.04, 0.035);              // beugel
    B.tube(0.017, 0.2, M.metal, 0, 0.03, 0.2); B.box(0.042, 0.085, 0.17, M.poly, 0, 0.012, 0.3, 0, 0, 0, null, 0.012); B.box(0.044, 0.09, 0.02, M.poly, 0, 0.008, 0.39); // kolf
    B.box(0.03, 0.01, 0.03, M.metal, 0, 0.08, 0.1); B.box(0.05, 0.008, 0.012, M.metal, 0, 0.08, 0.115); // spanhendel
    B.box(0.004, 0.018, 0.05, M.poly, 0.026, 0.045, -0.02);            // uitwerpopening
    B.box(0.03, 0.04, 0.09, M.metal, 0, -0.03, -0.07);                 // magazijnschacht
    B.box(0.026, 0.09, 0.062, M.metal, 0, -0.045, 0, 0.12, 0, 0, mag); B.box(0.026, 0.07, 0.06, M.metal, 0, -0.12, 0.012, 0.28, 0, 0, mag); B.box(0.03, 0.012, 0.066, M.poly, 0, -0.158, 0.024, 0.28, 0, 0, mag);
    mag.position.set(0, -0.03, -0.07);
    if (irons) B.box(0.004, 0.004, 0.004, M.glow, 0, 0.1155, -0.481, 0, 0, 0, null, 0.001);
    u.railY = 0.087; u.railZ = -0.02; u.gripZ = -0.3; u.gripY = 0.012;
    u.sightY = 0.1155; u.support = [0, -0.008, -0.2]; u.muzzle = [0, 0.046, -0.66]; u.charge = [-0.032, 0.035, -0.03]; u.eject = [0.03, 0.05, -0.02];
  } else if (key === 'ak') {
    B.box(0.048, 0.07, 0.3, M.metal, 0, 0.022, -0.04);
    B.box(0.046, 0.025, 0.26, M.metal, 0, 0.065, -0.03, 0, 0, 0, null, 0.012);
    B.box(0.054, 0.05, 0.19, M.wood, 0, 0.018, -0.3, 0, 0, 0, null, 0.014); B.tube(0.017, 0.18, M.wood, 0, 0.062, -0.29);
    B.tube(0.009, 0.25, M.metal, 0, 0.03, -0.5); B.tube(0.006, 0.2, M.metal, 0, 0.062, -0.46);
    B.box(0.02, 0.05, 0.03, M.metal, 0, 0.05, -0.56); B.box(0.006, 0.035, 0.006, M.metal, 0, 0.088, -0.56);
    B.box(0.018, 0.02, 0.05, M.metal, 0, 0.03, -0.645, 0.3);
    if (irons) { B.box(0.026, 0.02, 0.06, M.metal, 0, 0.083, -0.17); B.box(0.006, 0.01, 0.006, M.metal, 0, 0.096, -0.15); }
    B.box(0.03, 0.1, 0.045, M.bake, 0, -0.06, 0.08, -0.38);
    B.box(0.012, 0.006, 0.06, M.metal, 0, -0.025, 0.03);
    B.box(0.04, 0.085, 0.27, M.wood, 0, -0.008, 0.25, 0.12, 0, 0, null, 0.014); B.box(0.042, 0.1, 0.02, M.metal, 0, -0.025, 0.385, 0.12);
    B.box(0.012, 0.012, 0.035, M.metal, 0.03, 0.04, 0.02); B.box(0.004, 0.02, 0.07, M.poly, 0.025, 0.035, -0.05);
    const mc = M.bake;
    B.box(0.026, 0.06, 0.065, mc, 0, -0.03, 0, 0.12, 0, 0, mag); B.box(0.026, 0.06, 0.065, mc, 0, -0.085, -0.015, 0.35, 0, 0, mag); B.box(0.026, 0.06, 0.065, mc, 0, -0.135, -0.04, 0.58, 0, 0, mag); B.box(0.03, 0.01, 0.07, M.metal, 0, -0.165, -0.06, 0.58, 0, 0, mag);
    mag.position.set(0, -0.012, -0.1);
    B.box(0.004, 0.004, 0.004, M.glow, 0, 0.097, -0.561, 0, 0, 0, null, 0.001);
    B.box(0.03, 0.012, 0.09, M.metal, 0, 0.084, -0.02); u.railY = 0.09; u.railZ = -0.02; u.gripZ = -0.32; u.gripY = -0.01;
    u.sightY = 0.097; u.support = [0, -0.0, -0.21]; u.muzzle = [0, 0.03, -0.66]; u.charge = [0.04, 0.04, 0.02]; u.eject = [0.03, 0.04, -0.06];
  } else if (key === 'mp5') {
    B.box(0.046, 0.058, 0.3, M.metal, 0, 0.03, -0.05, 0, 0, 0, null, 0.018);
    B.tube(0.015, 0.2, M.metal, 0, 0.068, -0.26);
    B.box(0.05, 0.052, 0.15, M.poly, 0, 0.012, -0.27, 0, 0, 0, null, 0.02);
    B.tube(0.008, 0.08, M.metal, 0, 0.03, -0.38); for (let i = 0; i < 3; i++) B.box(0.008, 0.008, 0.02, M.metal, Math.cos(i * 2.1) * 0.012, 0.03 + Math.sin(i * 2.1) * 0.012, -0.41);
    if (irons) { const ring = new THREE.TorusGeometry(0.014, 0.003, 6, 14); B.add(ring, M.metal, 0, 0.098, -0.33); B.box(0.006, 0.02, 0.006, M.metal, 0, 0.09, -0.33); B.box(0.012, 0.025, 0.012, M.metal, 0, 0.078, -0.33);
    B.add(new THREE.TorusGeometry(0.0085, 0.003, 6, 16), M.metal, 0, 0.1, 0.07); B.box(0.006, 0.012, 0.008, M.metal, 0, 0.087, 0.07); B.box(0.022, 0.012, 0.022, M.metal, 0, 0.078, 0.07); } // achterkorrel als ring
    B.box(0.03, 0.1, 0.045, M.poly, 0, -0.06, 0.07, -0.3); B.box(0.04, 0.045, 0.12, M.poly, 0, -0.012, 0.04);
    B.tube(0.005, 0.2, M.metal, 0.018, 0.022, 0.2); B.tube(0.005, 0.2, M.metal, -0.018, 0.022, 0.2); B.box(0.05, 0.085, 0.018, M.poly, 0, -0.005, 0.3, 0, 0, 0, null, 0.006);
    B.box(0.008, 0.008, 0.05, M.metal, -0.028, 0.068, -0.22);
    B.box(0.022, 0.07, 0.05, M.metal, 0, -0.035, 0, 0.2, 0, 0, mag); B.box(0.022, 0.07, 0.05, M.metal, 0, -0.1, -0.02, 0.38, 0, 0, mag);
    mag.position.set(0, -0.0, -0.12);
    if (irons) B.box(0.004, 0.004, 0.004, M.glow, 0, 0.1, -0.331, 0, 0, 0, null, 0.001);
    rail(B, M, -0.16, 0.02, 0.062); u.railY = 0.068; u.railZ = -0.07; u.gripZ = -0.26; u.gripY = -0.015;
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
    u.railY = 0.079; u.railZ = -0.04;
    u.sightY = 0.0795; u.support = [-0.012, -0.03, 0.01]; u.muzzle = [0, 0.06, -0.17]; u.charge = [0, 0.06, -0.02]; u.eject = [0.02, 0.07, -0.06];
  } else if (key === 'vector') {
    B.box(0.05, 0.07, 0.24, M.poly, 0, 0.04, -0.04, 0, 0, 0, null, 0.012);
    B.box(0.048, 0.06, 0.14, M.poly, 0, -0.012, -0.12, 0.18, 0, 0, null, 0.014);       // schuine onderkant
    B.box(0.052, 0.05, 0.12, M.metal, 0, 0.045, -0.2, 0, 0, 0, null, 0.01);
    B.tube(0.009, 0.08, M.metal, 0, 0.05, -0.29); B.tube(0.012, 0.04, M.metal, 0, 0.05, -0.33);
    rail(B, M, -0.25, 0.06, 0.078);
    if (irons) { B.add(new THREE.TorusGeometry(0.0085, 0.0028, 6, 16), M.metal, 0, 0.105, 0.05); B.box(0.006, 0.018, 0.008, M.metal, 0, 0.09, 0.05);
    B.box(0.006, 0.028, 0.006, M.metal, 0, 0.094, -0.24); B.box(0.004, 0.004, 0.004, M.glow, 0, 0.105, -0.241, 0, 0, 0, null, 0.001); }
    B.box(0.03, 0.1, 0.045, M.poly, 0, -0.06, 0.07, -0.2);
    B.box(0.012, 0.006, 0.06, M.poly, 0, -0.03, 0.02);
    B.box(0.012, 0.06, 0.012, M.metal, 0.02, 0.03, 0.16); B.box(0.012, 0.06, 0.012, M.metal, -0.02, 0.03, 0.16); B.box(0.045, 0.08, 0.02, M.poly, 0, 0.02, 0.25, 0, 0, 0, null, 0.006); B.box(0.045, 0.02, 0.17, M.poly, 0, 0.055, 0.17);
    B.box(0.026, 0.11, 0.045, M.poly, 0, -0.07, 0, 0.05, 0, 0, mag); B.box(0.03, 0.012, 0.05, M.metal, 0, -0.13, 0.002, 0.05, 0, 0, mag);
    mag.position.set(0, -0.02, -0.09);
    u.railY = 0.084; u.railZ = -0.08; u.gripZ = -0.2; u.gripY = -0.03;
    u.sightY = 0.105; u.support = [0, -0.02, -0.16]; u.muzzle = [0, 0.05, -0.35]; u.charge = [-0.03, 0.06, -0.12]; u.eject = [0.03, 0.05, -0.04];
  } else if (key === 'rpk') {
    B.box(0.05, 0.072, 0.32, M.metal, 0, 0.022, -0.04);
    B.box(0.047, 0.026, 0.28, M.metal, 0, 0.066, -0.03, 0, 0, 0, null, 0.012);
    B.box(0.056, 0.055, 0.2, M.wood, 0, 0.018, -0.31, 0, 0, 0, null, 0.014); B.tube(0.017, 0.18, M.wood, 0, 0.062, -0.3);
    B.tube(0.011, 0.42, M.metal, 0, 0.03, -0.62); B.tube(0.006, 0.2, M.metal, 0, 0.062, -0.47);
    B.box(0.02, 0.05, 0.03, M.metal, 0, 0.05, -0.76); B.box(0.006, 0.035, 0.006, M.metal, 0, 0.088, -0.76); B.box(0.004, 0.004, 0.004, M.glow, 0, 0.097, -0.761, 0, 0, 0, null, 0.001);
    B.box(0.012, 0.012, 0.22, M.metal, 0.012, 0.0, -0.62, 0.05); B.box(0.012, 0.012, 0.22, M.metal, -0.012, 0.0, -0.62, 0.05); // ingeklapte bipod
    if (irons) { B.box(0.026, 0.02, 0.06, M.metal, 0, 0.083, -0.17); B.box(0.006, 0.01, 0.006, M.metal, 0, 0.096, -0.15); }
    B.box(0.03, 0.012, 0.09, M.metal, 0, 0.084, -0.02);
    B.box(0.03, 0.1, 0.045, M.bake, 0, -0.06, 0.08, -0.38); B.box(0.012, 0.006, 0.06, M.metal, 0, -0.025, 0.03);
    B.box(0.042, 0.09, 0.3, M.wood, 0, -0.01, 0.27, 0.14, 0, 0, null, 0.014); B.box(0.044, 0.105, 0.02, M.metal, 0, -0.03, 0.42, 0.14);
    const dr = new THREE.CylinderGeometry(0.075, 0.075, 0.05, 20); B.add(dr, M.metal, 0, -0.1, 0, 0, 0, Math.PI / 2, mag); B.box(0.03, 0.05, 0.05, M.metal, 0, -0.02, 0, 0, 0, 0, mag);
    mag.position.set(0, -0.01, -0.1);
    u.railY = 0.09; u.railZ = -0.02; u.gripZ = -0.34; u.gripY = -0.01;
    u.sightY = 0.097; u.support = [0, 0.0, -0.22]; u.muzzle = [0, 0.03, -0.84]; u.charge = [0.04, 0.04, 0.02]; u.eject = [0.03, 0.04, -0.06];
  } else if (key === 'sks') {
    B.box(0.042, 0.06, 0.26, M.metal, 0, 0.03, -0.02);
    B.box(0.05, 0.06, 0.44, M.wood, 0, -0.0, -0.2, 0, 0, 0, null, 0.014); B.tube(0.015, 0.22, M.wood, 0, 0.055, -0.36);
    B.tube(0.009, 0.3, M.metal, 0, 0.04, -0.56); B.box(0.008, 0.008, 0.16, M.metal, 0, 0.012, -0.55);
    B.box(0.018, 0.04, 0.026, M.metal, 0, 0.055, -0.68); B.box(0.006, 0.03, 0.006, M.metal, 0, 0.082, -0.68); B.box(0.004, 0.004, 0.004, M.glow, 0, 0.094, -0.681, 0, 0, 0, null, 0.001);
    B.box(0.026, 0.02, 0.06, M.metal, 0, 0.068, -0.12); if (irons) { B.add(new THREE.TorusGeometry(0.008, 0.0026, 6, 16), M.metal, 0, 0.094, -0.1); B.box(0.006, 0.014, 0.006, M.metal, 0, 0.082, -0.1); }
    B.box(0.03, 0.012, 0.09, M.metal, 0, 0.068, 0.04);
    B.box(0.04, 0.075, 0.3, M.wood, 0, -0.03, 0.24, 0.16, 0, 0, null, 0.016); B.box(0.034, 0.08, 0.04, M.wood, 0, -0.06, 0.08, -0.6, 0, 0, null, 0.012);
    B.box(0.012, 0.006, 0.05, M.metal, 0, -0.04, 0.03);
    B.box(0.028, 0.06, 0.07, M.metal, 0, -0.03, 0, 0.05, 0, 0, mag); mag.position.set(0, -0.02, -0.05);
    u.railY = 0.074; u.railZ = 0.04; u.gripZ = -0.32; u.gripY = -0.03;
    u.sightY = 0.094; u.support = [0, -0.02, -0.24]; u.muzzle = [0, 0.04, -0.72]; u.charge = [0.03, 0.04, -0.02]; u.eject = [0.03, 0.05, -0.02];
  } else if (key === 'l96') {
    if (!M.olive) M.olive = new THREE.MeshStandardMaterial({ color: '#3b4a32', roughness: 0.7, metalness: 0.1 });
    B.box(0.046, 0.06, 0.26, M.metal, 0, 0.03, -0.02);
    B.box(0.06, 0.06, 0.4, M.olive, 0, -0.005, -0.25, 0, 0, 0, null, 0.016);
    B.tube(0.011, 0.5, M.metal, 0, 0.04, -0.62); B.tube(0.016, 0.07, M.metal, 0, 0.04, -0.89);
    B.tube(0.022, 0.3, M.metal, 0, 0.11, -0.05); B.tube(0.03, 0.07, M.metal, 0, 0.11, -0.23, Math.PI / 2, null, 0.022); B.tube(0.026, 0.05, M.metal, 0, 0.11, 0.12, Math.PI / 2, null, 0.022);
    B.box(0.02, 0.04, 0.02, M.metal, 0, 0.075, -0.12); B.box(0.02, 0.04, 0.02, M.metal, 0, 0.075, 0.03);
    B.add(cyl(0.006, 0.006, 0.05), M.metal, 0.04, 0.045, 0.06, 0, 0, Math.PI / 2); B.add(new THREE.SphereGeometry(0.012, 10, 8), M.metal, 0.065, 0.045, 0.06);   // grendel
    B.box(0.06, 0.11, 0.34, M.olive, 0, -0.02, 0.27, 0.05, 0, 0, null, 0.02); B.box(0.035, 0.1, 0.04, M.olive, 0, -0.07, 0.09, -0.3, 0, 0, null, 0.012);
    B.box(0.012, 0.006, 0.06, M.metal, 0, -0.04, 0.03);
    B.box(0.03, 0.05, 0.07, M.metal, 0, -0.03, 0, 0, 0, 0, mag); mag.position.set(0, -0.02, -0.06);
    u.sightY = 0.11; u.support = [0, -0.03, -0.28]; u.muzzle = [0, 0.04, -0.93]; u.charge = [0.06, 0.045, 0.06]; u.eject = [0.03, 0.05, 0.0];
  } else if (key === 'm870') {
    const pump = new THREE.Group(); g.add(pump); u.pumpG = pump;
    B.box(0.05, 0.07, 0.24, M.metal, 0, 0.03, -0.03, 0, 0, 0, null, 0.012);
    B.tube(0.012, 0.55, M.metal, 0, 0.055, -0.42); B.tube(0.011, 0.42, M.metal, 0, 0.022, -0.37);
    B.box(0.055, 0.05, 0.16, M.poly, 0, 0.026, 0, 0, 0, 0, pump, 0.016); for (let i = 0; i < 5; i++) B.box(0.057, 0.006, 0.006, M.poly, 0, 0.004, -0.06 + i * 0.03, 0, 0, 0, pump, 0.001);
    pump.position.set(0, 0, -0.32);
    B.box(0.01, 0.01, 0.01, M.glow, 0, 0.075, -0.68, 0, 0, 0, null, 0.003);
    B.box(0.03, 0.01, 0.07, M.metal, 0, 0.068, 0.02); B.box(0.004, 0.006, 0.01, M.glow, -0.006, 0.075, 0.04, 0, 0, 0, null, 0.001); B.box(0.004, 0.006, 0.01, M.glow, 0.006, 0.075, 0.04, 0, 0, 0, null, 0.001);
    B.box(0.03, 0.1, 0.045, M.poly, 0, -0.06, 0.09, -0.32); B.box(0.012, 0.006, 0.06, M.metal, 0, -0.025, 0.04);
    B.box(0.044, 0.09, 0.28, M.poly, 0, 0.0, 0.29, 0.1, 0, 0, null, 0.016);
    B.tube(0.011, 0.05, M.brass, 0, -0.01, 0, Math.PI / 2, mag); B.tube(0.0115, 0.03, new THREE.MeshStandardMaterial({ color: '#a11', roughness: 0.6 }), 0, -0.01, -0.04, Math.PI / 2, mag);
    mag.position.set(0, -0.0, -0.04);
    u.railY = 0.067; u.railZ = 0.0; u.gripZ = -0.32; u.gripY = -0.01;
    u.sightY = 0.077; u.support = [0, -0.01, -0.32]; u.muzzle = [0, 0.055, -0.7]; u.charge = [0, 0.0, -0.3]; u.eject = [0.03, 0.05, -0.04];
  } else if (key === 'revolver') {
    B.box(0.03, 0.05, 0.08, M.steel, 0, 0.04, -0.02, 0, 0, 0, null, 0.008);
    B.tube(0.008, 0.15, M.steel, 0, 0.055, -0.13); B.box(0.012, 0.012, 0.15, M.steel, 0, 0.068, -0.13);
    B.box(0.005, 0.012, 0.01, M.glow, 0, 0.078, -0.2, 0, 0, 0, null, 0.001);
    B.box(0.012, 0.006, 0.015, M.steel, -0.008, 0.076, 0.02); B.box(0.012, 0.006, 0.015, M.steel, 0.008, 0.076, 0.02);
    B.box(0.03, 0.095, 0.045, M.wood, 0, -0.025, 0.035, -0.32, 0, 0, null, 0.012); B.box(0.012, 0.025, 0.012, M.steel, 0, 0.065, 0.035, -0.6);
    const cy = new THREE.CylinderGeometry(0.024, 0.024, 0.05, 12); B.add(cy, M.steel, 0, 0, 0, Math.PI / 2, 0, 0, mag); mag.position.set(0, 0.04, -0.03);
    u.railY = null; u.sightY = 0.0785; u.support = [-0.012, -0.02, 0.03]; u.muzzle = [0, 0.055, -0.21]; u.charge = [0, 0.07, 0.03]; u.eject = [0.02, 0.05, -0.03];
  } else if (key === 'rpg') {
    if (!M.tube) M.tube = new THREE.MeshStandardMaterial({ color: '#4a4f3a', roughness: 0.65, metalness: 0.3 });
    B.tube(0.036, 0.9, M.tube, 0, 0.06, -0.12); B.tube(0.05, 0.14, M.tube, 0, 0.06, 0.38, Math.PI / 2, null, 0.036);
    B.box(0.03, 0.1, 0.045, M.poly, 0, -0.04, 0.09, -0.2); B.box(0.03, 0.09, 0.04, M.poly, 0, -0.035, -0.18, -0.1);
    B.box(0.05, 0.03, 0.18, M.wood, 0, 0.02, -0.12, 0, 0, 0, null, 0.01);
    B.box(0.008, 0.05, 0.008, M.metal, 0, 0.115, -0.4); B.box(0.006, 0.006, 0.006, M.glow, 0, 0.14, -0.401, 0, 0, 0, null, 0.001);
    B.add(new THREE.TorusGeometry(0.012, 0.003, 6, 16), M.metal, 0, 0.14, 0.05); B.box(0.008, 0.04, 0.008, M.metal, 0, 0.11, 0.05);
    const war = new THREE.MeshStandardMaterial({ color: '#5a6248', roughness: 0.5, metalness: 0.4 });
    B.add(new THREE.ConeGeometry(0.05, 0.16, 12), war, 0, 0, -0.08, -Math.PI / 2, 0, 0, mag); B.tube(0.05, 0.06, war, 0, 0, 0.02, Math.PI / 2, mag); B.tube(0.02, 0.06, war, 0, 0, 0.07, Math.PI / 2, mag);
    mag.position.set(0, 0.06, -0.62);
    u.sightY = 0.14; u.support = [0, -0.02, -0.18]; u.muzzle = [0, 0.06, -0.6]; u.charge = [0, 0.06, -0.3]; u.eject = [0.03, 0.05, 0.3];
  }
  attachMeshes(B, M, g, u, key, att, mag);
  B.build();
  u.magRest = mag.position.clone(); u.magRot = mag.rotation.clone();
  anchor(g, 'muzzleO', ...u.muzzle);
  g.traverse(o => { if (o.isMesh) { o.castShadow = !lowDetail; o.receiveShadow = false; } });
  return g;
}

// attachments op het model zetten; past ook de richtlijn (sightY), de loopmond en de linkerhand aan
function attachMeshes(B, M, g, u, key, att, mag) {
  if (!att) return;
  if (!M.lens) { M.lens = new THREE.MeshStandardMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false });
    M.red = new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }); M.redDim = new THREE.MeshBasicMaterial({ color: '#ff5050', toneMapped: false, transparent: true, opacity: 0.85 }); }
  const torus = (r, t) => new THREE.TorusGeometry(r, t, 6, 24);
  const disc = r => new THREE.CircleGeometry(r, 24);
  if (att.optic && u.railY !== null && u.railY !== undefined) {
    const y0 = u.railY, z0 = u.railZ;
    if (att.optic === 'red') {
      const yc = y0 + 0.034; B.box(0.026, 0.012, 0.05, M.metal, 0, y0 + 0.004, z0, 0, 0, 0, null, 0.003);
      B.add(torus(0.018, 0.0035), M.metal, 0, yc, z0 - 0.015); B.box(0.006, 0.024, 0.012, M.metal, 0.018, y0 + 0.018, z0 - 0.015); B.box(0.006, 0.024, 0.012, M.metal, -0.018, y0 + 0.018, z0 - 0.015);
      B.add(disc(0.016), M.lens, 0, yc, z0 - 0.015); B.add(new THREE.CircleGeometry(0.0016, 12), M.red, 0, yc, z0 - 0.0145);
      u.sightY = yc;
    } else if (att.optic === 'holo') {
      const yc = y0 + 0.032; B.box(0.04, 0.016, 0.07, M.metal, 0, y0 + 0.006, z0, 0, 0, 0, null, 0.004);
      B.box(0.048, 0.005, 0.01, M.metal, 0, yc + 0.019, z0 - 0.028); B.box(0.005, 0.038, 0.01, M.metal, 0.022, yc, z0 - 0.028); B.box(0.005, 0.038, 0.01, M.metal, -0.022, yc, z0 - 0.028);
      B.box(0.044, 0.026, 0.03, M.metal, 0, y0 + 0.016, z0 + 0.025, 0, 0, 0, null, 0.004);
      B.add(new THREE.PlaneGeometry(0.04, 0.032), M.lens, 0, yc, z0 - 0.028);
      B.add(new THREE.RingGeometry(0.0062, 0.0074, 24), M.redDim, 0, yc, z0 - 0.0275); B.add(new THREE.CircleGeometry(0.0012, 10), M.red, 0, yc, z0 - 0.0275);
      u.sightY = yc;
    } else if (att.optic === 'acog') {
      const yc = y0 + 0.033; B.box(0.026, 0.014, 0.06, M.metal, 0, y0 + 0.005, z0, 0, 0, 0, null, 0.003);
      B.add(torus(0.021, 0.0045), M.metal, 0, yc, z0 - 0.06); B.add(torus(0.017, 0.0045), M.metal, 0, yc, z0 + 0.045);
      for (const [x, y] of [[0.021, 0], [-0.021, 0], [0, -0.019]]) B.box(0.005, 0.005, 0.1, M.metal, x, yc + y, z0 - 0.008, 0, 0, 0, null, 0.001);
      B.box(0.03, 0.006, 0.1, M.metal, 0, yc + 0.022, z0 - 0.008, 0, 0, 0, null, 0.002);
      B.add(disc(0.019), M.lens, 0, yc, z0 - 0.058);
      B.add(new THREE.PlaneGeometry(0.0016, 0.006), M.red, 0, yc - 0.0035, z0 - 0.057); B.add(new THREE.PlaneGeometry(0.0034, 0.0016), M.red, 0, yc + 0.0002, z0 - 0.057);
      B.add(new THREE.PlaneGeometry(0.0007, 0.012), M.poly, 0, yc - 0.012, z0 - 0.057);
      u.sightY = yc;
    }
  }
  if (att.muzzle) {
    const [mx, my, mz] = u.muzzle, small = !!WEAPONS[key].pistol;
    if (att.muzzle === 'supp') { const L = small ? 0.12 : 0.17, r = small ? 0.013 : 0.018; B.tube(r, L, M.poly, mx, my, mz - L / 2 + 0.01); u.muzzle = [mx, my, mz - L + 0.01]; }
    else if (att.muzzle === 'comp') { B.box(0.03, 0.028, 0.055, M.metal, mx, my, mz - 0.02, 0, 0, 0, null, 0.006); for (let i = 0; i < 3; i++) B.box(0.032, 0.004, 0.006, M.poly, mx, my + 0.012, mz - 0.005 - i * 0.015, 0, 0, 0, null, 0.001); u.muzzle = [mx, my, mz - 0.05]; }
    else if (att.muzzle === 'brake') { B.tube(0.015, 0.06, M.metal, mx, my, mz - 0.02); B.box(0.044, 0.006, 0.012, M.metal, mx, my, mz - 0.02, 0, 0, 0, null, 0.001); B.box(0.044, 0.006, 0.012, M.metal, mx, my, mz - 0.035, 0, 0, 0, null, 0.001); u.muzzle = [mx, my, mz - 0.055]; }
  }
  if (att.grip && u.gripZ !== undefined) {
    const gy = u.gripY - 0.03;
    if (att.grip === 'vert') { B.box(0.024, 0.085, 0.03, M.poly, 0, gy - 0.04, u.gripZ, 0.08, 0, 0, null, 0.01); u.support = [0, gy - 0.05, u.gripZ + 0.005]; u.vgrip = true; }
    else { B.box(0.024, 0.03, 0.075, M.poly, 0, gy - 0.008, u.gripZ + 0.01, -0.45, 0, 0, null, 0.01); u.support = [0, gy - 0.02, u.gripZ + 0.03]; }
  }
  if (att.mag === 'ext') mag.scale.set(1, 1.38, 1.08); else if (att.mag === 'small') mag.scale.set(1, 0.78, 1);
  if (att.stock === 'heavy') B.box(0.05, 0.03, 0.04, M.poly, 0, -0.025, 0.36, 0, 0, 0, null, 0.008);
}

// losse huls (voor uitgeworpen patronen)
export function shellMesh() { const M = mats(); return new THREE.Mesh(cyl(0.0045, 0.0045, 0.022, 6), M.brass); }
export function magMesh(key) { const g = buildGun(key, true); const m = g.userData.mag; g.remove(m); return m; }
