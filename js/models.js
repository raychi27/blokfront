// Personages: geanimeerde mannequin (CC0, Quaternius Universal Animation Library) aangekleed als soldaat,
// plus de armen in beeld (first person) die met inverse kinematica het wapen vasthouden.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildGun } from './guns.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TEAMS = [
  { name: 'Vanguard', short: 'BLAUW', torso: '#34465a', sleeve: '#3d5268', pants: '#29323d', accent: '#3fd6ff', css: '#4fc8ff' },
  { name: 'Ravens', short: 'ROOD', torso: '#4d3b31', sleeve: '#5a4538', pants: '#352b26', accent: '#ff6a2a', css: '#ff6a3d' },
];
// ieder-voor-zich: elke speler een eigen team; iedereen behalve jij ziet eruit als vijand
for (let i = 2; i < 16; i++) TEAMS[i] = TEAMS[1];
const LOWER = new Set(['root', 'pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'ball_leaf_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r', 'ball_leaf_r']);
let SRC = null; export const CLIPS = {};

export async function loadCharacters(url, onProgress) {
  // Zelf inlezen i.p.v. via de data-URI in het bestand: dat werkt niet in elke browser (o.a. Safari op iPad).
  const text = await getText(url, onProgress);
  const json = JSON.parse(text);
  const uri = json.buffers[0].uri; delete json.buffers[0].uri;
  const b64 = uri.slice(uri.indexOf(',') + 1), bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const gltf = await new GLTFLoader().parseAsync(makeGlb(json, bytes), '');
  SRC = gltf.scene;
  for (const c of gltf.animations) {
    CLIPS[c.name] = c;
    const lo = c.clone(), up = c.clone();
    lo.tracks = c.tracks.filter(t => LOWER.has(t.name.split('.')[0])); up.tracks = c.tracks.filter(t => !LOWER.has(t.name.split('.')[0]));
    lo.name = c.name + '_lo'; up.name = c.name + '_up'; CLIPS[lo.name] = lo; CLIPS[up.name] = up;
  }
}

// tekstbestand ophalen met voortgang (XMLHttpRequest werkt overal, ook in oudere Safari)
function getText(url, onProgress) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'text';
    x.onprogress = e => { if (onProgress && e.lengthComputable && e.total) onProgress(e.loaded / e.total); };
    x.onload = () => (x.status === 200 || x.status === 0) && x.responseText ? res(x.responseText) : rej(new Error('Kan ' + url + ' niet laden (status ' + x.status + ')'));
    x.onerror = () => rej(new Error('Netwerkfout bij laden van ' + url));
    x.send();
  });
}
// glTF-JSON + binaire buffer samenvoegen tot een GLB in het geheugen
function makeGlb(json, bin) {
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jl = (enc.length + 3) & ~3, bl = (bin.length + 3) & ~3, total = 12 + 8 + jl + 8 + bl;
  const buf = new ArrayBuffer(total), dv = new DataView(buf), u8 = new Uint8Array(buf);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); u8.fill(0x20, 20, 20 + jl); u8.set(enc, 20);
  const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004E4942, true); u8.set(bin, o + 8);
  return buf;
}

// kleur per lichaamsdeel op basis van het bot met het meeste gewicht
function regionOf(name) {
  if (/^(Head|neck)/.test(name)) return 'head';
  if (/(hand|index|middle|pinky|ring|thumb)/.test(name)) return 'glove';
  if (/(upperarm|lowerarm)/.test(name)) return 'sleeve';
  if (/(foot|ball)/.test(name)) return 'boot';
  if (/(thigh|calf|pelvis)/.test(name)) return 'pants';
  return 'torso';
}
const geoCache = new Map();
function teamGeometry(mesh, team, fp, char) {
  const key = mesh.name + team + (fp ? 'fp' : '') + (char === 'lynx' ? 'lx' : ''); if (geoCache.has(key)) return geoCache.get(key);
  const g = mesh.geometry.clone(), J = g.attributes.skinIndex, Wt = g.attributes.skinWeight, bones = mesh.skeleton.bones, T = TEAMS[team];
  const pal = { head: '#1d2024', glove: '#16171a', sleeve: T.sleeve, boot: '#24211e', pants: T.pants, torso: T.torso };
  const joint = /Joints/.test(mesh.material.name);
  const cols = new Float32Array(J.count * 4), c = new THREE.Color();
  for (let i = 0; i < J.count; i++) {
    let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = Wt.getComponent(i, k); if (w > bw) { bw = w; bi = J.getComponent(i, k); } }
    const reg = regionOf(bones[bi].name);
    c.set(pal[reg]); if (joint) c.multiplyScalar(0.55); if (char === 'lynx' && reg !== 'head') c.multiplyScalar(0.68);
    let a = 1; if (fp) a = (reg === 'glove' || reg === 'sleeve') ? 1 : 0;
    cols[i * 4] = c.r; cols[i * 4 + 1] = c.g; cols[i * 4 + 2] = c.b; cols[i * 4 + 3] = a;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4)); geoCache.set(key, g); return g;
}
const gearMats = {};
function gm(team) {
  if (gearMats[team]) return gearMats[team]; const T = TEAMS[team], s = o => new THREE.MeshStandardMaterial(o);
  return gearMats[team] = { helm: s({ color: T.torso, roughness: 0.55, metalness: 0.2 }), dark: s({ color: '#1e2126', roughness: 0.6, metalness: 0.3 }),
    vest: s({ color: team ? '#3b322b' : '#2c3a48', roughness: 0.8 }), visor: s({ color: '#081014', emissive: T.accent, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.5 }),
    pouch: s({ color: team ? '#4a3d33' : '#384a5b', roughness: 0.85 }) };
}
const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);

// materialen die niet van het team afhangen
const XM = {}; const xm = (k, o) => XM[k] || (XM[k] = new THREE.MeshStandardMaterial(o));
const charMat = c => xm('c_' + c, { color: CHAR_COL[c] || '#fff', emissive: CHAR_COL[c] || '#fff', emissiveIntensity: 0.35, roughness: 0.5 });
export const CHAR_COL = { flits: '#7dffb0', ram: '#ffb347', havik: '#ff6b6b', atlas: '#7fc8ff', lynx: '#c79bff', beton: '#e0cf9c' };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const qAlong = (a, b) => new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
// uiterlijk per personage: hoofddeksel, vest, platen en details
function dressSoldier(char, M, bones, head, chest, sp2, wp, add) {
  const metal = xm('metal', { color: '#59616a', roughness: 0.45, metalness: 0.65 }), olive = xm('olive', { color: '#4a5634', roughness: 0.95 }), cloth = xm('cloth', { color: '#24272d', roughness: 0.95 }), cm = charMat(char);
  const H = (x, y, z) => head.clone().add(V(x, y, z)), C = (x, y, z) => chest.clone().add(V(x, y, z));
  const helmet = (r = 0.135, mat = M.helm) => { add(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat, H(0, 0.07, -0.005), bones.Head); add(new THREE.TorusGeometry(r - 0.001, 0.012, 6, 20), M.dark, H(0, 0.055, -0.005), bones.Head, [Math.PI / 2, 0, 0]); };
  const vest = (w = 0.36, h = 0.36, d = 0.27, pouches = 3) => { add(rbox(w, h, d, 0.05), M.vest, C(0, -0.06, 0.01), bones.spine_03); for (let i = 0; i < pouches; i++) add(rbox(0.085, 0.1, 0.06, 0.015), M.pouch, C((i - (pouches - 1) / 2) * 0.1, -0.15, d / 2 + 0.015), bones.spine_03); };
  const knees = (mat = M.dark) => { for (const s of ['l', 'r']) { const k = wp(bones['calf_' + s]); add(rbox(0.1, 0.1, 0.07, 0.02), mat, k.clone().add(V(0, 0.02, 0.06)), bones['calf_' + s]); } };
  const armband = () => { const a = wp(bones.upperarm_l), b = wp(bones.lowerarm_l), m = a.clone().lerp(b, 0.5); add(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 12), cm, m, bones.upperarm_l, qAlong(a, b)); };
  const forearms = (geo, mat, t = 0.55) => { for (const s of ['l', 'r']) { const a = wp(bones['lowerarm_' + s]), b = wp(bones['hand_' + s]), m = a.clone().lerp(b, t); add(geo, mat, m, bones['lowerarm_' + s], qAlong(a, b)); } };
  const shoulders = (w, h, d, mat) => { for (const s of ['l', 'r']) { const u = wp(bones['upperarm_' + s]); add(rbox(w, h, d, 0.03), mat, u.clone().add(V(0, 0.06, 0)), bones['upperarm_' + s]); } };
  // riem
  add(rbox(0.38, 0.1, 0.26, 0.03), M.dark, sp2.clone().add(V(0, -0.02, 0)), bones.spine_01);
  if (char === 'flits') { // pet met klep, sportbril, lichte borstuitrusting, sjaal
    add(new THREE.SphereGeometry(0.13, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), M.vest, H(0, 0.06, -0.005), bones.Head);
    add(rbox(0.18, 0.018, 0.14, 0.006), M.dark, H(0, 0.075, 0.15), bones.Head, [-0.15, 0, 0]);
    add(rbox(0.2, 0.05, 0.045, 0.02), M.visor, H(0, 0.1, 0.108), bones.Head, [-0.35, 0, 0]); add(new THREE.TorusGeometry(0.132, 0.009, 5, 20), cm, H(0, 0.095, -0.005), bones.Head, [Math.PI / 2 - 0.3, 0, 0]);
    add(rbox(0.32, 0.22, 0.24, 0.04), M.vest, C(0, -0.02, 0.02), bones.spine_03); for (const x of [-0.06, 0.06]) add(rbox(0.08, 0.1, 0.05, 0.015), M.pouch, C(x, -0.06, 0.15), bones.spine_03);
    add(new THREE.TorusGeometry(0.075, 0.032, 8, 16), xm('scarf_' + char, { color: '#d7dde3', roughness: 0.9 }), wp(bones.neck_01).add(V(0, 0.01, 0.01)), bones.neck_01, [Math.PI / 2 - 0.2, 0, 0]);
    add(rbox(0.16, 0.2, 0.08, 0.03), M.pouch, C(0, -0.05, -0.16), bones.spine_03); knees();
  } else if (char === 'ram') { // helm met kaakbescherming, zwaar vest met borstplaat, grote schouderstukken
    helmet(); add(rbox(0.19, 0.05, 0.06, 0.02), M.visor, H(0, 0.05, 0.1), bones.Head); add(rbox(0.17, 0.07, 0.07, 0.025), M.dark, H(0, -0.045, 0.1), bones.Head);
    vest(0.4, 0.4, 0.3); add(rbox(0.3, 0.22, 0.04, 0.02), M.helm, C(0, -0.01, 0.17), bones.spine_03); add(rbox(0.26, 0.3, 0.12, 0.04), M.pouch, C(0, -0.04, -0.19), bones.spine_03);
    shoulders(0.15, 0.09, 0.17, M.helm); knees(M.helm); add(rbox(0.2, 0.02, 0.01, 0.005), cm, C(0, 0.07, 0.19), bones.spine_03);
  } else if (char === 'havik') { // jagershoed, verrekijker voor het oog, camouflagecape
    add(new THREE.SphereGeometry(0.132, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), olive, H(0, 0.065, 0), bones.Head);
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.014, 20), olive, H(0, 0.085, 0), bones.Head);
    add(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 10), M.dark, H(0.05, 0.03, 0.135), bones.Head, [Math.PI / 2, 0, 0]); add(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10), M.visor, H(0.05, 0.03, 0.18), bones.Head, [Math.PI / 2, 0, 0]);
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), M.dark, H(-0.09, 0.25, -0.05), bones.Head); add(rbox(0.03, 0.03, 0.03, 0.01), cm, H(-0.09, 0.4, -0.05), bones.Head);
    vest(); for (let i = 0; i < 6; i++) { const x = -0.17 + i * 0.068; add(rbox(0.06, 0.34, 0.02, 0.008), i % 2 ? olive : cloth, C(x, -0.1, -0.17 - (i % 2) * 0.012), bones.spine_03, [0.12, 0, (i - 2.5) * 0.05]); }
    add(rbox(0.12, 0.08, 0.06, 0.02), M.dark, C(0.1, -0.2, 0.17), bones.spine_03); knees();
  } else if (char === 'atlas') { // helm met koptelefoon en microfoon, grote rugzak met antenne
    helmet(); add(rbox(0.19, 0.05, 0.06, 0.02), M.visor, H(0, 0.05, 0.1), bones.Head);
    for (const x of [-1, 1]) { add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), M.dark, H(x * 0.15, 0.03, 0), bones.Head, [0, 0, Math.PI / 2]); add(new THREE.TorusGeometry(0.05, 0.008, 5, 16), cm, H(x * 0.178, 0.03, 0), bones.Head, [0, Math.PI / 2, 0]); }
    add(new THREE.TorusGeometry(0.15, 0.01, 5, 20, Math.PI), M.dark, H(0, 0.03, 0), bones.Head, [0, 0, 0]);
    add(rbox(0.012, 0.012, 0.13, 0.004), M.dark, H(0.12, -0.04, 0.07), bones.Head, [0, -0.5, 0]); add(rbox(0.025, 0.025, 0.025, 0.008), cm, H(0.07, -0.05, 0.13), bones.Head);
    vest(); add(rbox(0.34, 0.42, 0.2, 0.05), M.pouch, C(0, -0.02, -0.26), bones.spine_03); add(rbox(0.28, 0.03, 0.02, 0.01), M.visor, C(0, 0.12, -0.37), bones.spine_03);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 5), M.dark, C(0.12, 0.38, -0.3), bones.spine_03); add(rbox(0.035, 0.035, 0.035, 0.01), cm, C(0.12, 0.61, -0.3), bones.spine_03);
    for (const x of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), metal, C(x * 0.2, -0.05, -0.25), bones.spine_03);
    knees();
  } else if (char === 'lynx') { // kap, masker met lichtende ooglijn, smal harnas, dijholster
    add(new THREE.SphereGeometry(0.152, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth, H(0, 0.04, -0.025), bones.Head);
    add(rbox(0.22, 0.14, 0.08, 0.03), cloth, H(0, -0.09, -0.1), bones.Head);
    add(rbox(0.165, 0.1, 0.06, 0.025), M.dark, H(0, -0.03, 0.1), bones.Head); add(rbox(0.15, 0.016, 0.02, 0.006), cm, H(0, 0.035, 0.128), bones.Head);
    for (const z of [-0.45, 0.45]) add(rbox(0.045, 0.44, 0.02, 0.008), M.dark, C(0, -0.06, 0.135), bones.spine_03, [0, 0, z]);
    add(rbox(0.3, 0.3, 0.16, 0.05), cloth, C(0, -0.05, -0.02), bones.spine_03);
    add(rbox(0.05, 0.36, 0.05, 0.01), M.dark, C(0.08, -0.02, -0.14), bones.spine_03, [0, 0, 0.5]);
    { const t = wp(bones.thigh_r), c2 = wp(bones.calf_r), m = t.clone().lerp(c2, 0.45); add(rbox(0.08, 0.15, 0.09, 0.02), M.dark, m.add(V(0.07, 0, 0)), bones.thigh_r); }
  } else if (char === 'beton') { // zware helm met gezichtsplaat, dikke pantserplaten, armstukken en scheenplaten
    helmet(0.15, metal); add(rbox(0.21, 0.17, 0.06, 0.03), metal, H(0, -0.005, 0.11), bones.Head); add(rbox(0.15, 0.022, 0.02, 0.008), M.visor, H(0, 0.04, 0.142), bones.Head);
    vest(0.45, 0.44, 0.34, 2); add(rbox(0.35, 0.3, 0.05, 0.02), metal, C(0, -0.02, 0.2), bones.spine_03); add(rbox(0.35, 0.36, 0.06, 0.02), metal, C(0, -0.03, -0.21), bones.spine_03);
    add(rbox(0.22, 0.03, 0.012, 0.006), cm, C(0, 0.1, 0.227), bones.spine_03);
    shoulders(0.18, 0.11, 0.2, metal); forearms(new THREE.CylinderGeometry(0.058, 0.05, 0.14, 10), metal);
    for (const s of ['l', 'r']) { const k = wp(bones['calf_' + s]); add(rbox(0.11, 0.24, 0.06, 0.02), metal, k.clone().add(V(0, -0.1, 0.07)), bones['calf_' + s]); }
  } else { helmet(); add(rbox(0.19, 0.05, 0.06, 0.02), M.visor, H(0, 0.05, 0.1), bones.Head); vest(); knees(); }
  armband();
}

function boneMap(root) { const m = {}; root.traverse(o => { if (o.isBone) m[o.name] = o; }); return m; }

// Soldaat voor een bot (of de speler in derde persoon)
export function makeSoldier(team, weaponKey, char) {
  const root = SkeletonUtils.clone(SRC); const bones = boneMap(root);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
  const meshes = [];
  root.traverse(o => { if (o.isSkinnedMesh) { o.geometry = teamGeometry(o, team, false, char); o.material = mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; meshes.push(o); } });
  root.updateMatrixWorld(true);
  // uitrusting vastmaken in de rustpose (wereldpositie blijft behouden)
  const M = gm(team), wp = b => b.getWorldPosition(new THREE.Vector3());
  const head = wp(bones.Head), chest = wp(bones.spine_03), sp2 = wp(bones.spine_01);
  const gear = [];
  const add = (geo, mat, pos, bone, rot) => { const m = new THREE.Mesh(geo, mat); gear.push(m); m.position.copy(pos); if (rot) { if (rot.isQuaternion) m.quaternion.copy(rot); else m.rotation.set(...rot); } m.castShadow = true; root.add(m); m.updateMatrixWorld(); bone.attach(m); return m; };
  dressSoldier(char, M, bones, head, chest, sp2, wp, add);
  // uitrusting per bot en materiaal samenvoegen: veel minder tekenopdrachten per soldaat
  const groups = new Map();
  for (const m of gear) { const k = m.parent.uuid + '|' + m.material.uuid; let g = groups.get(k); if (!g) groups.set(k, g = { bone: m.parent, mat: m.material, list: [] }); g.list.push(m); }
  for (const g of groups.values()) {
    const geos = g.list.map(m => { m.updateMatrix(); let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a); geo.applyMatrix4(m.matrix); return geo; });
    for (const m of g.list) g.bone.remove(m);
    const merged = new THREE.Mesh(mergeGeometries(geos), g.mat); merged.castShadow = true; g.bone.add(merged); geos.forEach(x => x.dispose());
  }
  // gloed door muren (ping / röntgen): dezelfde huid, rood, zonder dieptetest
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, fog: false });
  const glow = [];
  for (const m of meshes) { const g = new THREE.SkinnedMesh(m.geometry, glowMat); g.bind(m.skeleton, m.bindMatrix); g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.copy(m.scale); g.renderOrder = 990; g.frustumCulled = false; g.visible = false; m.parent.add(g); glow.push(g); }
  const S = { look: team ? 1 : 0, char, root, bones, meshes, glow, glowMat, mixer: new THREE.AnimationMixer(root), actions: {}, gun: null, weaponKey: null, setGlow(on) { if (this._g !== on) { this._g = on; for (const g of glow) g.visible = on; } } };
  setSoldierWeapon(S, weaponKey);
  return S;
}

// uiterlijk van een soldaat naar een ander team zetten (voor ieder-voor-zich en terug)
export function setSoldierTeam(S, team) {
  const look = team ? 1 : 0; if (S.look === look) return; const from = gm(S.look === undefined ? (look ? 0 : 1) : S.look), to = gm(look);
  const map = new Map(Object.keys(from).map(k => [from[k], to[k]]));
  for (const m of S.meshes) m.geometry = teamGeometry(m, look, false, S.char);
  S.root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && map.has(o.material)) o.material = map.get(o.material); });
  S.look = look;
}
// wapen in de rechterhand zetten (gekalibreerd in de richtpose)
export function setSoldierWeapon(S, key) {
  if (S.weaponKey === key) return; S.weaponKey = key;
  if (S.gun) S.gun.parent.remove(S.gun);
  const gun = buildGun(key, true);
  const mx = new THREE.AnimationMixer(S.root); const a = mx.clipAction(CLIPS.Pistol_Aim_Neutral); a.play(); mx.update(0.01);
  S.root.updateMatrixWorld(true);
  const hand = S.bones.hand_r, mid = S.bones.middle_01_r;
  const hp = hand.getWorldPosition(new THREE.Vector3()), mp = mid.getWorldPosition(new THREE.Vector3());
  const palm = hp.clone().lerp(mp, 0.55);
  const rootQ = S.root.getWorldQuaternion(new THREE.Quaternion());
  gun.quaternion.copy(rootQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
  const grip = new THREE.Vector3(...(GRIP[key] || [0, -0.06, 0.08])).applyQuaternion(gun.quaternion);
  gun.position.copy(palm).sub(grip).add(new THREE.Vector3(0, 0.01, 0).applyQuaternion(rootQ));
  S.root.add(gun); gun.updateMatrixWorld(); hand.attach(gun); S.gun = gun;
  a.stop(); mx.uncacheRoot(S.root);
  S.root.traverse(o => { if (o.isBone) { o.position.copy(o.userData.rp || o.position); } });
}
export const GRIP = { m4: [0, -0.062, 0.085], ak: [0, -0.056, 0.074], mp5: [0, -0.058, 0.066], pistol: [0, -0.012, 0.004] };

// ---------------- first-person armen ----------------
const FINGERS = [];
for (const f of ['index', 'middle', 'pinky', 'ring', 'thumb']) for (let i = 1; i <= 3; i++) FINGERS.push(`${f}_0${i}`);
export class Arms {
  constructor(team) {
    this.root = SkeletonUtils.clone(SRC); this.bones = boneMap(this.root);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, alphaTest: 0.5 });
    this.root.traverse(o => { if (o.isSkinnedMesh) { o.geometry = teamGeometry(o, team, true); o.material = mat; o.frustumCulled = false; o.castShadow = false; } });
    // mouwmanchet en horloge voor wat extra detail
    this.mixer = new THREE.AnimationMixer(this.root);
    const a = this.mixer.clipAction(CLIPS.Pistol_Aim_Neutral); a.play(); this.mixer.update(0.01);
    this.root.updateMatrixWorld(true);
    // kalibratie: handoriëntatie ten opzichte van een denkbeeldig pistool dat recht vooruit wijst
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const Qg0 = rootQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    const inv = Qg0.clone().invert();
    this.qR = inv.clone().multiply(this.bones.hand_r.getWorldQuaternion(new THREE.Quaternion()));
    this.qL = inv.clone().multiply(this.bones.hand_l.getWorldQuaternion(new THREE.Quaternion()));
    const wr = this.bones.hand_r.getWorldPosition(new THREE.Vector3()), pr = wr.clone().lerp(this.bones.middle_01_r.getWorldPosition(new THREE.Vector3()), 0.55);
    const wl = this.bones.hand_l.getWorldPosition(new THREE.Vector3()), pl = wl.clone().lerp(this.bones.middle_01_l.getWorldPosition(new THREE.Vector3()), 0.55);
    this.offR = wr.clone().sub(pr).applyQuaternion(inv); this.offL = wl.clone().sub(pl).applyQuaternion(inv);
    // linkerhand onder de handbescherming: handpalm omhoog gedraaid
    this.qLrifle = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 1.2)).multiply(this.qL.clone());
    this.offLrifle = this.offL.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 1.2)));
    this.base = a;
    for (const b of ['Head', 'neck_01', 'thigh_l', 'thigh_r']) this.bones[b].scale.setScalar(0.001);
  }
  // details op de onderarmen per personage (zichtbaar in first person)
  setChar(char, team) {
    if (this.char === char) return; this.char = char;
    this.root.traverse(o => { if (o.isSkinnedMesh) o.geometry = teamGeometry(o, team, true, char); });
    for (const m of this.gear || []) m.parent && m.parent.remove(m); this.gear = [];
    this.root.updateMatrixWorld(true);
    const B = this.bones, wp = b => b.getWorldPosition(new THREE.Vector3()), cm = charMat(char);
    const put = (geo, mat, side, t, off = [0, 0, 0]) => { const a = wp(B['lowerarm_' + side]), b = wp(B['hand_' + side]), q = qAlong(a, b);
      const m = new THREE.Mesh(geo, mat); m.position.copy(a.clone().lerp(b, t)).add(new THREE.Vector3(...off).applyQuaternion(q)); m.quaternion.copy(q); B['lowerarm_' + side].attach(m); this.gear.push(m); return m; };
    const L = wp(B.lowerarm_r).distanceTo(wp(B.hand_r)), r = L * 0.115;
    const metal = xm('metal', { color: '#59616a', roughness: 0.45, metalness: 0.65 }), cloth = xm('cloth', { color: '#24272d', roughness: 0.95 }), leather = xm('leather', { color: '#5a3d26', roughness: 0.8 });
    const band = (rr, h) => new THREE.CylinderGeometry(rr, rr, h, 14);
    for (const s of ['l', 'r']) {
      if (char === 'beton') { put(new THREE.CylinderGeometry(r * 1.3, r * 1.12, L * 0.42, 12), metal, s, 0.7); put(band(r * 1.34, L * 0.04), cm, s, 0.52); }
      else if (char === 'lynx') { for (const t of [0.66, 0.77, 0.88]) put(band(r * 1.08, L * 0.06), cloth, s, t); }
      else if (char === 'flits') { put(band(r * 1.1, L * 0.1), cm, s, 0.86); }
      else if (char === 'ram') { put(band(r * 1.15, L * 0.22), M0(), s, 0.76); }
      else if (char === 'havik') { put(new THREE.CylinderGeometry(r * 1.14, r * 1.06, L * 0.34, 12), leather, s, 0.74); }
      else if (char === 'atlas') { put(band(r * 1.1, L * 0.18), cloth, s, 0.78); if (s === 'l') put(rbox(r * 1.5, L * 0.16, r * 0.5, r * 0.15), xm('screen', { color: '#081014', emissive: '#7fc8ff', emissiveIntensity: 1.8 }), s, 0.78, [0, 0, r * 1.15]); }
    }
    function M0() { return xm('ramband', { color: '#2b2f35', roughness: 0.6, metalness: 0.3 }); }
  }
  // CCD-IK: laat de pols van een armketting een doelpunt bereiken
  solve(chain, target, iters = 8) {
    const eff = chain[chain.length - 1], tmp = new THREE.Vector3(), ep = new THREE.Vector3(), jp = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let it = 0; it < iters; it++) {
      for (let i = chain.length - 2; i >= 0; i--) {
        const j = chain[i]; j.updateMatrixWorld(true);
        eff.getWorldPosition(ep); j.getWorldPosition(jp);
        a.subVectors(ep, jp).normalize(); b.subVectors(target, jp).normalize();
        const dot = Math.min(1, Math.max(-1, a.dot(b))); if (dot > 0.99999) continue;
        q.setFromUnitVectors(a, b);
        j.getWorldQuaternion(qi); const parentQ = j.parent.getWorldQuaternion(new THREE.Quaternion());
        const nw = q.multiply(qi); j.quaternion.copy(parentQ.invert().multiply(nw));
      }
      chain[0].updateMatrixWorld(true);
      if (eff.getWorldPosition(tmp).distanceTo(target) < 0.002) break;
    }
  }
  setHandWorldQuat(bone, qw) { const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()); bone.quaternion.copy(pq.invert().multiply(qw)); bone.updateMatrixWorld(true); }
  // gun = Object3D van het wapen (in dezelfde scène); grip/support in wapen-coördinaten
  pose(gun, grip, support, rifleL, leftOverride) {
    this.mixer.update(0);
    if (rifleL) for (const n of FINGERS) this.bones[n + '_l'].quaternion.copy(this.bones[n + '_r'].quaternion);
    this.root.updateMatrixWorld(true);
    const gq = gun.getWorldQuaternion(new THREE.Quaternion());
    const B = this.bones;
    const tR = gun.localToWorld(new THREE.Vector3(...grip)).add(this.offR.clone().applyQuaternion(gq));
    this.solve([B.upperarm_r, B.lowerarm_r, B.hand_r], tR);
    this.setHandWorldQuat(B.hand_r, gq.clone().multiply(this.qR));
    let tL, qL;
    if (leftOverride) { tL = leftOverride.pos; qL = leftOverride.quat; }
    else { tL = gun.localToWorld(new THREE.Vector3(...support)).add((rifleL ? this.offLrifle : this.offL).clone().applyQuaternion(gq)); qL = gq.clone().multiply(rifleL ? this.qLrifle : this.qL); }
    this.solve([B.upperarm_l, B.lowerarm_l, B.hand_l], tL);
    this.setHandWorldQuat(B.hand_l, qL);
  }
}

// trefzones uit de botten (bollen): [bot, straal, zone, offset omhoog]
export const HITZONES = [['Head', 0.13, 'head', 0.07], ['spine_03', 0.2, 'body', 0], ['spine_01', 0.19, 'body', 0], ['pelvis', 0.18, 'body', 0],
  ['thigh_l', 0.1, 'leg', -0.2], ['thigh_r', 0.1, 'leg', -0.2], ['calf_l', 0.085, 'leg', -0.2], ['calf_r', 0.085, 'leg', -0.2],
  ['upperarm_l', 0.07, 'body', 0], ['upperarm_r', 0.07, 'body', 0]];
