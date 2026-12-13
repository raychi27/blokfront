// Effecten: lichtsporen, mondingsvuur, inslagen met vonken/stof, kogelgaten, hulzen, rook.
import * as THREE from 'three';
import { G, V3, rand, pick } from './util.js';
import { shellMesh } from './guns.js';

let scene, tracers = [], parts = [], decals = [], lights = [];
const tmp = new V3();
function radialTex(stops) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export const TEXS = {};
let TR, FLASH, PUFF, SPARK, DECAL, flashTex, puffTex, decalTex;
export function initFx(sc) {
  scene = sc;
  flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64);
    for (let i = 0; i < 7; i++) { g.rotate(Math.PI * 2 / 7 + rand(-0.2, 0.2)); const gr = g.createLinearGradient(0, 0, 60, 0); gr.addColorStop(0, '#fffbe8'); gr.addColorStop(0.4, '#ffcf6a'); gr.addColorStop(1, '#ff8a0000'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(rand(40, 62), 0); g.lineTo(0, 5); g.fill(); }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#ffd27acc'); gr.addColorStop(1, '#ff900000'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  puffTex = radialTex([[0, '#ffffffcc'], [0.5, '#ffffff55'], [1, '#ffffff00']]);
  decalTex = radialTex([[0, '#000000ff'], [0.35, '#111111ee'], [0.55, '#2a2a2a88'], [1, '#00000000']]);
  TEXS.puff = puffTex; TEXS.flash = flashTex; TEXS.decal = decalTex;
  TR = new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  FLASH = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  DECAL = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
}
const trGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
export function flashSprite() { const s = new THREE.Sprite(FLASH.clone()); s.material.depthTest = true; s.renderOrder = 5; return s; }
export function tracer(a, b, speed = 380, w = 1) {
  const len = a.distanceTo(b); if (len < 1) return;
  const m = new THREE.Mesh(trGeo, TR); m.position.copy(a); m.lookAt(b); m.scale.set(w, w, 0.01); scene.add(m);
  tracers.push({ m, a: a.clone(), dir: b.clone().sub(a).normalize(), len, d: 0, v: speed });
}
export function muzzleFlash(pos, size = 0.5) {
  const s = new THREE.Sprite(FLASH); s.position.copy(pos); s.scale.setScalar(size * rand(0.8, 1.2)); s.material.rotation = rand(0, 6); scene.add(s);
  parts.push({ m: s, t: 0, life: 0.05, kind: 'flash' });
  flashLight(pos, 3, 7);
}
export function flashLight(pos, intensity, dist) {
  let L = lights.find(l => l.intensity <= 0.01); if (!L && lights.length < 4) { L = new THREE.PointLight('#ffc070', 0, dist, 2); scene.add(L); lights.push(L); }
  if (L) { L.position.copy(pos); L.intensity = intensity; L.distance = dist; }
}
const SURF = { metal: ['#ffd27a', '#bfc6cf'], dust: ['#b47a52', '#8a5a3c'], concrete: ['#a9a59f', '#77736d'], body: ['#d8d0c4', '#9a9286'], wood: ['#9a7650', '#6b4a30'], plaster: ['#e6e2da', '#bdb8ae'], glass: ['#d8f2ff', '#9fd8f0'] };
export function impact(point, normal, surf = 'metal', decal = true) {
  const cols = SURF[surf] || SURF.metal;
  if (decal && normal) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), DECAL); d.position.copy(point).addScaledVector(normal, 0.01); d.lookAt(tmp.copy(point).add(normal)); d.rotateZ(rand(0, 6)); scene.add(d);
    decals.push(d); if (decals.length > 140) { const o = decals.shift(); scene.remove(o); o.geometry.dispose(); }
  }
  const n = surf === 'metal' ? 7 : 4;
  for (let i = 0; i < n; i++) spark(point, normal, surf === 'metal' ? '#ffcf70' : cols[1], surf === 'metal' ? 6 : 2.5, surf === 'metal');
  puff(point.clone().addScaledVector(normal || tmp.set(0, 1, 0), 0.08), cols[surf === 'metal' ? 1 : 0], 0.22, 0.6, 0.4);
}
const sparkGeo = new THREE.BoxGeometry(0.02, 0.02, 0.06);
function spark(p, n, col, sp, glow) {
  const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending })); m.position.copy(p); scene.add(m);
  const v = new V3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(sp * rand(0.4, 1)); if (n) v.addScaledVector(n, sp * 0.7);
  parts.push({ m, t: 0, life: rand(0.15, 0.35), kind: 'spark', v });
}
export function puff(p, col, s, life, rise = 0.3) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: col, transparent: true, depthWrite: false, opacity: 0.55 })); m.position.copy(p); m.scale.setScalar(s); scene.add(m);
  parts.push({ m, t: 0, life, kind: 'puff', s, rise });
}
export { spark };
export function hitPuff(p) { puff(p, '#e8e0d0', 0.25, 0.35, 0.2); for (let i = 0; i < 3; i++) spark(p, null, '#ff6a3a', 3, true); }
export function shell(scn, pos, vel) {
  const m = shellMesh(); m.position.copy(pos); m.rotation.set(rand(0, 3), rand(0, 3), 0); scn.add(m);
  parts.push({ m, t: 0, life: 0.7, kind: 'shell', v: vel, scn, spin: rand(10, 25) });
}
export function updateFx(dt) {
  for (const t of tracers) { t.d += t.v * dt; const head = Math.min(t.d, t.len), tail = Math.max(0, t.d - 5); t.m.position.copy(t.a).addScaledVector(t.dir, head); t.m.scale.z = Math.max(0.01, head - tail); if (tail >= t.len) { t.dead = true; scene.remove(t.m); } }
  tracers = tracers.filter(t => !t.dead);
  for (const p of parts) {
    p.t += dt; const k = p.t / p.life;
    if (p.kind === 'spark') { p.v.y -= 12 * dt; p.m.position.addScaledVector(p.v, dt); p.m.lookAt(tmp.copy(p.m.position).add(p.v)); p.m.material.opacity = 1 - k; }
    else if (p.kind === 'puff') { p.m.scale.setScalar(p.s * (1 + k * 2)); p.m.position.y += p.rise * dt; p.m.material.opacity = 0.55 * (1 - k); }
    else if (p.kind === 'shell') { p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.spin * dt; }
    if (k >= 1) { p.dead = true; (p.scn || scene).remove(p.m); if (p.kind !== 'shell' && p.kind !== 'flash') p.m.material.dispose(); }
  }
  parts = parts.filter(p => !p.dead);
  for (const L of lights) L.intensity = Math.max(0, L.intensity - dt * 80);
}
export function clearFx() { for (const d of decals) scene.remove(d); decals = []; for (const t of tracers) scene.remove(t.m); tracers = []; for (const p of parts) (p.scn || scene).remove(p.m); parts = []; }
