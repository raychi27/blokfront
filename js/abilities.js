// Personages (met vaardigheid), tactische uitrusting, dodelijke uitrusting en killstreaks.
import * as THREE from 'three';
import { G, V3, rand, pick, clamp, lerp } from './util.js';
import { WEAPONS } from './guns.js';
import { TEAMS } from './models.js';
import { applyDamage, traceShot, fireBullet } from './combat.js';
import { sfx, shot } from './audio.js';
import { TEXS, flashLight, spark, puff, impact, muzzleFlash } from './fx.js';
import { rumble } from './input.js';
import { hasPerk } from './progress.js';
import { breakGlassNear, barrelsNear, updateProps, clearProps, initProps } from './props.js';
import { runStreak, initStreaks, updateStreaks, clearStreaks, STREAK_NAMES, endCtrl } from './streaks.js';

// ---------------- definities ----------------
export const CHARS = {
  flits: { name: 'Flits', role: 'Verkenner', color: '#7dffb0', icon: '»', passive: 'Rent 12% sneller en sprint langer door.',
    ab: 'Raketsprong', abIcon: '⇑', cd: 16, abDesc: 'Lanceert je de lucht in: in één sprong op een dak of balkon. Ook handig om te ontsnappen.' },
  ram: { name: 'Ram', role: 'Aanvaller', color: '#ffb347', icon: '⟳', passive: 'Herlaadt 35% sneller.',
    ab: 'Stormram', abIcon: '⇨', cd: 18, abDesc: 'Stormt een paar meter vooruit. Wie je raakt, krijgt een flinke klap en is even verdoofd. Ramt ook ramen in.' },
  havik: { name: 'Havik', role: 'Jager', color: '#ff6b6b', icon: '◎', passive: 'Wie je raakt, gloeit 2 s rood op, ook door muren.',
    ab: 'Sonarpuls', abIcon: '◉', cd: 24, abDesc: 'Een puls die alle vijanden binnen 35 m 4 s lang door muren heen laat oplichten.' },
  atlas: { name: 'Atlas', role: 'Specialist', color: '#7fc8ff', icon: '✦', passive: 'Begint met 2 van elke uitrusting, laadt 45% sneller op (max 3).',
    ab: 'Voorraadkist', abIcon: '▤', cd: 30, abDesc: 'Zet een kist neer. Jij en je teamgenoten halen er volle munitie, volle HP en 1 extra granaat van elk.' },
  lynx: { name: 'Lynx', role: 'Sluiper', color: '#c79bff', icon: '◈', passive: 'Stille voetstappen: vijanden horen je niet lopen, sprinten of landen.',
    ab: 'Sprong', abIcon: '≫', cd: 7, charges: 2, abDesc: 'Een snelle dash in de richting waarin je loopt, ook in de lucht. Twee keer achter elkaar.' },
  beton: { name: 'Beton', role: 'Verdediger', color: '#e0cf9c', icon: '▦', passive: 'Krijgt 50% minder schade van explosies.',
    ab: 'Muur', abIcon: '▬', cd: 26, abDesc: 'Zet een betonnen muur voor je neer die kogels tegenhoudt. Bukken = volledig dekking, staan = eroverheen schieten. Houdt 25 s of tot hij kapotgeschoten is.' },
};
export const TACS = {
  flash: { name: 'Flitsgranaat', icon: '✺', regen: 22, desc: 'Verblindt iedereen die ernaar kijkt.' },
  stun: { name: 'Schokgranaat', icon: 'ϟ', regen: 20, desc: 'Vertraagt bewegen en richten van vijanden.' },
  stim: { name: 'Stim', icon: '✚', regen: 32, desc: 'Direct volledig genezen en even sneller.' },
  smoke: { name: 'Rookgranaat', icon: '☁', regen: 26, desc: 'Rookwolk die het zicht blokkeert.' },
  medic: { name: 'Medipuls', icon: '❤', regen: 34, desc: 'Geneest jou en teamgenoten in de buurt.' },
};
export const LETHS = {
  frag: { name: 'Granaat', icon: '●', regen: 25, desc: 'Stuitert, ontploft na 2,4 s.' },
  semtex: { name: 'Semtex', icon: '◉', regen: 30, desc: 'Plakt aan muren en spelers.' },
  c4: { name: 'C4', icon: '▣', regen: 38, desc: 'Plakt vast. Druk nog eens om te laten ontploffen.' },
  knife: { name: 'Werpmes', icon: '⟋', regen: 15, desc: 'Eén treffer is fataal.' },
  thermite: { name: 'Thermiet', icon: '♨', regen: 30, desc: 'Brandt 5 s lang op de plek waar het plakt.' },
};
export const STREAKS = [
  { key: 'scan', name: 'Scanner', kills: 3, icon: '◬', desc: 'Toont vijanden 25 s op de minikaart' },
  { key: 'mortar', name: 'Mortiersalvo', kills: 4, icon: '⊕', desc: 'Kies op de kaart 3 plekken voor een inslag' },
  { key: 'rcxd', name: 'Autobom', kills: 4, icon: '⛟', desc: 'Bestuur zelf een autootje en laat het ontploffen' },
  { key: 'napalm', name: 'Napalm', kills: 5, icon: '🔥', desc: 'Kies op de kaart een strook die 7 s brandt' },
  { key: 'turret', name: 'Wachtgeschut', kills: 5, icon: '⛫', desc: 'Geschut dat 75 s op vijanden schiet' },
  { key: 'missile', name: 'Bestuurbare raket', kills: 6, icon: '➶', desc: 'Stuur zelf een raket vanuit de lucht naar beneden' },
  { key: 'drone', name: 'Gevechtsdrone', kills: 7, icon: '⌖', desc: 'Drone die 30 s met je meevecht' },
  { key: 'heli', name: 'Helikopter', kills: 8, icon: '🚁', desc: 'Cirkelt 45 s boven de map en schiet vijanden neer' },
  { key: 'gunship', name: 'Hemelkanon', kills: 10, icon: '✈', desc: 'Zit 30 s in een vliegtuig en schiet zelf naar beneden' },
];
export const streakCost = (a, s) => Math.max(2, s.kills - (hasPerk(a, 'hardline') ? 1 : 0));
export const streakSet = a => a.streakSet || ['scan', 'mortar', 'napalm'];
export function itemName(k) { return (WEAPONS[k] && WEAPONS[k].name) || (LETHS[k] && LETHS[k].name) || (k === 'air' ? 'Luchtaanval' : k === 'thermite' ? 'Thermiet' : k === 'melee' ? 'Mes' : k === 'takedown' ? 'Takedown' : k === 'barrel' ? 'Vat' : k === 'crane' ? 'Kraan' : k === 'drown' ? 'Verdronken' : k === 'train' ? 'Trein' : k === 'ram' ? 'Stormram' : STREAK_NAMES[k] || '') || ''; }

// ---------------- uitrusting per actor ----------------
export function makeKit(a, char, tac, leth) {
  if (!CHARS[char]) char = 'flits';
  a.char = char; a.kit = { char, tac: { key: tac, n: 0, max: 2, prog: 0 }, leth: { key: leth, n: 0, max: 2, prog: 0 }, ab: { n: 0, max: CHARS[char].charges || 1, prog: 0 }, streak: 0, streaks: [], earned: new Set(), c4: [] };
  resetKit(a, true);
}
export function resetKit(a, first) {
  const k = a.kit, at = k.char === 'atlas';
  for (const s of [k.tac, k.leth]) { s.max = at ? 3 : 2; s.n = at ? 2 : 1; s.prog = 0; }
  k.streak = 0; k.earned.clear(); if (first) { k.ab.n = k.ab.max; k.ab.prog = 0; }
  a.flashUntil = a.stunUntil = a.stimUntil = a.pingUntil = 0; a.dashT = a.chargeT = 0;
}
export function mods(a) {
  const m = a._m || (a._m = {}); const t = G.time, k = a.kit;
  m.speed = 1; m.reload = 1; m.rate = 1; m.dmg = 1; m.look = 1; m.regen = 1; m.ads = 1;
  if (!k) return m;
  if (k.char === 'flits') m.speed *= 1.12;
  if (k.char === 'ram') m.reload *= 1.35;
  if (k.char === 'atlas') m.regen = 1 / 0.55;
  if (hasPerk(a, 'snel')) m.reload *= 1.3; if (hasPerk(a, 'licht')) m.speed *= 1.06;
  if (a.stimUntil > t) m.speed *= 1.15;
  if (a.stunUntil > t) { m.speed *= 0.5; m.look = 0.35; m.ads = 0.5; }
  return m;
}

export function updateKit(a, dt) {
  const k = a.kit; if (!k) return; const m = mods(a);
  for (const s of [k.tac, k.leth]) {
    if (s.n >= s.max) { s.prog = 0; continue; }
    const def = (s === k.tac ? TACS : LETHS)[s.key];
    s.prog += dt * m.regen / def.regen;
    if (s.prog >= 1) { s.n++; s.prog = 0; if (a === G.player) sfx('ready'); }
  }
  // vaardigheid laadt op (ook als je dood bent)
  const ab = k.ab; if (ab.n < ab.max) { ab.prog += dt / CHARS[k.char].cd; if (ab.prog >= 1) { ab.n++; ab.prog = 0; if (a === G.player) sfx('ready'); } } else ab.prog = 0;
  if (a.alive && a.chargeT > 0) ramHits(a);
}
export function onKillCredit(a) {
  const k = a.kit; if (!k) return;
  k.streak++;
  if (G.match && G.match.def && G.match.def.noStreaks) return;
  if (a === G.player && G.settings && G.settings.testStreaks) { // testmodus: elke kill geeft alle gekozen killstreaks
    const add = STREAKS.filter(s => streakSet(a).includes(s.key) && !k.streaks.includes(s.key));
    for (const s of add) { k.earned.add(s.key); k.streaks.push(s.key); }
    if (add.length) { sfx('streak'); G.onStreakEarned && G.onStreakEarned(add.length > 1 ? { name: 'Alle killstreaks' } : add[0]); }
    return;
  }
  for (const s of STREAKS) if (streakSet(a).includes(s.key) && k.streak >= streakCost(a, s) && !k.earned.has(s.key)) { k.earned.add(s.key); k.streaks.push(s.key); if (a === G.player) { sfx('streak'); G.onStreakEarned && G.onStreakEarned(s); } }
}

// ---------------- gebruik ----------------
export function useAbility(a, opt = {}) {
  const k = a.kit; if (!k || !a.alive || k.ab.n < 1 || G.ctrl && G.ctrl.owner === a) return false;
  const ok = ABIL[k.char] && ABIL[k.char](a, opt); if (!ok) { if (a === G.player) sfx('empty'); return false; }
  if (k.ab.n >= k.ab.max) k.ab.prog = 0; k.ab.n--; stat('ab_' + k.char);
  if (a === G.player) { rumble(0.5, 0.4, 180); a.abFx = G.time + 0.45; }
  return true;
}
const flat = (a, d) => { const v = d || new V3(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)); v.y = 0; return v.lengthSq() > 1e-6 ? v.normalize() : new V3(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)); };
const feet = a => a.pos.clone().add(new V3(0, 0.15, 0));
const ABIL = {
  // Flits: hoog de lucht in, een beetje vooruit
  flits(a, o) {
    if (a.climb || a.zipR || a.trav) return false;
    const f = flat(a, o.dir);
    if (a.isPlayer) { a.prone = false; a.crouched = false; a.slideT = 0; a.mantle = null; a.vel.y = 10.8; a.vel.x += f.x * 3; a.vel.z += f.z * 3; a.onGround = false; a.boostT = G.time; }
    else { a.vy = 9.8; a.vel.x += f.x * 4; a.vel.z += f.z * 4; a.boostT = G.time; a.crouch = false; }
    for (let i = 0; i < 10; i++) puff(feet(a).add(new V3(rand(-0.4, 0.4), 0, rand(-0.4, 0.4))), pick(['#d8e2ea', '#b9c4cc']), rand(0.5, 0.9), 0.9, 0.6);
    for (let i = 0; i < 12; i++) spark(feet(a), new V3(0, -1, 0), pick(['#7dffb0', '#ffffff']), 6, true);
    sfx('boost', a === G.player ? null : a.pos); return true;
  },
  // Ram: stormt vooruit; botsen = schade + verdoving
  ram(a, o) {
    if (a.climb || a.zipR || a.trav) return false;
    a.chargeDir = flat(a, o.dir); a.chargeT = 0.8; a.chargeHit = new Set();
    if (a.isPlayer) { a.prone = false; a.crouched = false; a.slideT = 0; a.reloadT = -1; }
    sfx('charge', a === G.player ? null : a.pos); return true;
  },
  // Havik: sonarpuls door muren
  havik(a) {
    const R = 35; ring(a.pos.clone(), '#ff6b6b', R, 1.3); ring(a.pos.clone(), '#ffffff', R * 0.6, 0.9);
    sfx('pulse', a === G.player ? null : a.pos); let n = 0;
    for (const e of G.actors) { if (!e.alive || e.team === a.team || e.isDrone || e.pos.distanceTo(a.pos) > R) continue;
      e.pingUntil = Math.max(e.pingUntil || 0, G.time + 4); n++; if (a.remember) a.remember(e, false, 0.95);
      if (e === G.player) G.onScanned && G.onScanned(a); }
    if (a === G.player) G.onPulse && G.onPulse(n);
    return true;
  },
  // Atlas: voorraadkist
  atlas(a) {
    const f = flat(a), W = G.world; let p = null;
    for (const d of [1.3, 0.8, 0]) { const q = a.pos.clone().addScaledVector(f, d), g = W.groundAt(q.x, q.z, 0.25, a.pos.y + 0.6); if (g > -40 && Math.abs(g - a.pos.y) < 0.7) { p = new V3(q.x, g, q.z); break; } }
    if (!p) return false; spawnCrate(a, p); sfx('crate', a === G.player ? null : a.pos); return true;
  },
  // Lynx: dash
  lynx(a, o) {
    if (a.climb || a.zipR || a.trav || a.mantle) return false;
    a.dashDir = flat(a, o.dir); a.dashT = 0.17;
    if (a.isPlayer) { a.prone = false; a.slideT = 0; if (!a.onGround) a.vel.y = Math.max(a.vel.y, 1.2); }
    for (let i = 0; i < 6; i++) puff(a.pos.clone().add(new V3(rand(-0.3, 0.3), rand(0.3, 1.4), rand(-0.3, 0.3))), '#c79bff', rand(0.3, 0.6), 0.5, 0.3);
    sfx('dash', a === G.player ? null : a.pos); return true;
  },
  // Beton: muur
  beton(a, o) { return placeWall(a, o.dir); },
};
// Stormram: wie je raakt krijgt een klap
function ramHits(a) {
  const f = a.chargeDir; if (!f) return;
  breakGlassNear(a.pos.clone().add(new V3(f.x * 0.7, 1.1, f.z * 0.7)), 0.9);
  for (const e of G.actors) {
    if (!e.alive || e === a || e.team === a.team || e.isDrone || a.chargeHit.has(e)) continue;
    const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 1.45 || Math.abs(e.pos.y - a.pos.y) > 1.2 || (dx * f.x + dz * f.z) < -0.2) continue;
    a.chargeHit.add(e); const dir = new V3(dx, 0, dz).normalize();
    applyDamage(e, 55, a, 'body', dir, 'ram'); e.stunUntil = Math.max(e.stunUntil || 0, G.time + 1.6);
    if (e.vel) { e.vel.x += dir.x * 7; e.vel.z += dir.z * 7; } if (e === G.player) { G.onStunned && G.onStunned(); e.shake = Math.max(e.shake || 0, 0.7); }
    sfx('hit', e.pos); puff(e.pos.clone().add(new V3(0, 1.2, 0)), '#ffd08a', 0.6, 0.5, 0.4); if (a === G.player) a.shake = Math.max(a.shake || 0, 0.5);
    a.chargeT = Math.min(a.chargeT, 0.05);
  }
}
// werp-richting: speler gooit vanuit de camera, bot mikt een boog naar een punt
export const throwGrav = k => k === 'knife' ? 7 : 14;
export function throwVel(a, point, key) {
  if (a === G.player) {
    const f = a.forward(), knife = key === 'knife';
    return f.multiplyScalar(knife ? 36 : 22).add(new V3(0, knife ? 1.2 : 4, 0)).add(new V3(a.vel.x * 0.5, 0, a.vel.z * 0.5));
  }
  const o = a.eye(), d = point.clone().sub(o), h = Math.hypot(d.x, d.z), T = clamp(h / 13, 0.45, 1.5);
  return new V3(d.x / T, (d.y + 0.5 * 14 * T * T) / T, d.z / T);
}
export function throwOrigin(a) {
  if (a === G.player) { const f = a.forward(); return G.cam.position.clone().addScaledVector(f, 0.5).add(new V3(0, -0.12, 0)); }
  return a.eye().add(new V3(0, 0.1, 0));
}
function stat(k) { G.stats = G.stats || {}; G.stats[k] = (G.stats[k] || 0) + 1; }
export function useTac(a, point) {
  const s = a.kit && a.kit.tac; if (!s || s.n < 1 || !a.alive) return false;
  s.n--; stat(s.key);
  if (s.key === 'stim') { a.hp = 100; a.stimUntil = G.time + 3; a.lastHit = -9; sfx('stim', a === G.player ? null : a.pos); if (a === G.player) G.onStim && G.onStim(); return true; }
  spawnThrowable(a, s.key, throwOrigin(a), throwVel(a, point, s.key)); sfx('pin', a === G.player ? null : a.pos);
  if (a === G.player) a.throwAnim && a.throwAnim();
  return true;
}
export function useLeth(a, point) {
  if (G.match && G.match.def && G.match.def.noLethal) return false;
  const k = a.kit; const s = k && k.leth; if (!s || !a.alive) return false;
  if (s.key === 'c4' && k.c4.length) { for (const c of k.c4.splice(0)) c.fuse = 0.05; sfx('beep', a.pos); return true; }
  if (s.n < 1) return false;
  s.n--; stat(s.key);
  const v = throwVel(a, point, s.key);
  if (s.key === 'knife' && a !== G.player) { const d = point.clone().sub(a.eye()).normalize(); v.copy(d.multiplyScalar(36)).add(new V3(0, 1.2, 0)); }
  spawnThrowable(a, s.key, throwOrigin(a), v); sfx(s.key === 'knife' ? 'knife' : 'pin', a === G.player ? null : a.pos);
  if (a === G.player) a.throwAnim && a.throwAnim();
  return true;
}
export function useStreak(a, point) {
  const k = a.kit; if (!k || !k.streaks.length || !a.alive || G.ctrl) return false;
  const key = k.streaks.shift();
  if (key === 'scan') { G.scan = G.scan || [0, 0]; G.scan[a.team] = G.time + 25; G.onStreakUsed && G.onStreakUsed(a, 'Scanner'); }
  else if (key === 'drone') { spawnDrone(a); G.onStreakUsed && G.onStreakUsed(a, 'Gevechtsdrone'); }
  else if (key === 'air') { airstrike(a, point || G.world.hotspots[0].clone()); }
  else if (!runStreak(a, key, point)) { k.streaks.unshift(key); return false; }
  stat('ks_' + key);
  sfx('streak', a === G.player ? null : a.pos);
  return true;
}

// ---------------- werpvoorwerpen ----------------
let scene; const objs = [], effects = []; const M = {};
function mat(c, e, ei = 1.5) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.5, emissive: e || '#000', emissiveIntensity: e ? ei : 0 }); }
function meshFor(kind) {
  const g = new THREE.Group(); const cyl = (r, l, m) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10), m);
  if (kind === 'frag') { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat('#3a4a2a'))); const t = cyl(0.014, 0.03, mat('#888')); t.position.y = 0.05; g.add(t); }
  else if (kind === 'semtex') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.07), mat('#2c3340'))); const l = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.02), mat('#000', '#3fd6ff', 3)); l.position.y = 0.025; g.add(l); }
  else if (kind === 'c4') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.1), mat('#6b6a55'))); const l = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.02), mat('#000', '#ff2020', 3)); l.position.set(0.05, 0.03, 0); g.add(l); g.userData.light = l; }
  else if (kind === 'knife') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.025, 0.16), mat('#cfd6de')); b.position.z = -0.08; g.add(b); const h = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.09), mat('#222')); h.position.z = 0.04; g.add(h); }
  else if (kind === 'thermite') { g.add(cyl(0.03, 0.1, mat('#7a3a10', '#ff6a00', 0.8))); }
  else if (kind === 'rocket') { const w = mat('#5a6248'); const c = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 10), w); c.rotation.x = -Math.PI / 2; c.position.z = -0.12; g.add(c); const b = cyl(0.045, 0.16, w); b.rotation.x = Math.PI / 2; g.add(b);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffb040', toneMapped: false })); fl.position.z = 0.12; fl.scale.set(1, 1, 2.2); g.add(fl); }
  else if (kind === 'medic') { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat('#103a20', '#5bff8a', 2.5))); }
  else { const c = { flash: '#c8c8c8', stun: '#d8b030', smoke: '#5a6a5a' }[kind]; g.add(cyl(0.032, 0.11, mat(c))); const t = cyl(0.012, 0.025, mat('#888')); t.position.y = 0.065; g.add(t); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function rocketPuff(p) { puff(p.clone(), '#cfcac0', 0.22, 0.9, 0.12); }
export function fireRocket(owner, pos, dir) {
  const o = spawnThrowable(owner, 'rocket', pos, dir.clone().multiplyScalar(62)); o.mesh.lookAt(pos.clone().add(dir)); return o;
}
const FUSE = { rocket: 6, frag: 2.4, semtex: 2.0, c4: 999, knife: 6, thermite: 4, flash: 1.2, stun: 1.2, smoke: 1.0, medic: 0.7 };
const STICKY = new Set(['semtex', 'c4', 'thermite', 'knife']);
function spawnThrowable(owner, kind, pos, vel) {
  const mesh = meshFor(kind); mesh.position.copy(pos); scene.add(mesh);
  const o = { kind, owner, team: owner.team, mesh, pos: pos.clone(), vel, t: 0, fuse: FUSE[kind], stuck: false, stuckTo: null, off: null, beep: 0 };
  objs.push(o); if (kind === 'c4') owner.kit.c4.push(o);
  sfx('throw', owner === G.player ? null : owner.pos);
  return o;
}
const tmp = new V3(), dir = new V3();
function stepThrowable(o, dt) {
  o.t += dt;
  if (o.kind === 'rocket') {
    o.vel.y -= 1.5 * dt; const len = o.vel.length() * dt; dir.copy(o.vel).normalize();
    const h = traceShot({ team: o.team }, o.pos, dir, len + 0.1), wh = h.actor ? null : G.world.ray(o.pos, dir, len + 0.05, false);
    if (h.actor || wh || o.t > 5) { if (wh) o.pos.copy(wh.point).addScaledVector(wh.normal, 0.2); else if (h.actor) o.pos.copy(h.point); detonate(o); return; }
    o.pos.addScaledVector(o.vel, dt); o.mesh.position.copy(o.pos); o.mesh.lookAt(tmp.copy(o.pos).add(o.vel));
    if ((o.beep -= dt) <= 0) { o.beep = 0.03; rocketPuff(o.pos); }
    return;
  }
  if (o.stuckTo) { if (!o.stuckTo.alive && o.kind !== 'knife') { o.stuckTo = null; } else if (o.stuckTo) o.pos.copy(o.stuckTo.pos).add(o.off); }
  else if (!o.stuck) {
    o.vel.y -= throwGrav(o.kind) * dt;
    const len = o.vel.length() * dt;
    if (len > 1e-5) {
      dir.copy(o.vel).normalize();
      // spelers raken (plakken / mes)
      if (STICKY.has(o.kind)) {
        const h = traceShot({ team: o.team }, o.pos, dir, len + 0.05);
        if (h.actor) {
          if (o.kind === 'knife') { applyDamage(h.actor, 150, o.owner, h.zone, dir, 'knife'); o.done = true; sfx('hit', o.pos); return; }
          o.stuckTo = h.actor; o.off = h.point.clone().sub(h.actor.pos); o.pos.copy(h.point); sfx('beep', o.pos); if (o.kind === 'thermite') o.fuse = o.t + 0.1; if (h.actor === G.player) G.onStuck && G.onStuck(); return;
        }
      }
      const h = G.world.ray(o.pos, dir, len + 0.04, false);
      if (h) {
        if (STICKY.has(o.kind)) { o.pos.copy(h.point).addScaledVector(h.normal, 0.02); o.stuck = true; o.normal = h.normal.clone(); if (o.kind === 'knife') { o.fuse = o.t + 5; sfx('metal', o.pos); } else if (o.kind === 'thermite') { o.fuse = o.t + 0.12; sfx('metal', o.pos); } else sfx('beep', o.pos); }
        else {
          o.pos.copy(h.point).addScaledVector(h.normal, 0.03);
          const vn = h.normal.clone().multiplyScalar(o.vel.dot(h.normal));
          o.vel.sub(vn.multiplyScalar(1.5)).multiplyScalar(0.55);
          if (o.vel.length() > 1.5) sfx('bounce', o.pos);
          if (h.normal.y > 0.5 && o.vel.length() < 0.8) { o.stuck = true; o.vel.set(0, 0, 0); }
        }
      } else o.pos.addScaledVector(o.vel, dt);
    }
  }
  o.mesh.position.copy(o.pos);
  if (o.kind === 'knife' && !o.stuck && !o.stuckTo) o.mesh.lookAt(tmp.copy(o.pos).sub(o.vel));
  else if (!o.stuck) o.mesh.rotation.x += dt * 8;
  if (o.kind === 'c4' && o.mesh.userData.light) o.mesh.userData.light.visible = Math.sin(G.time * 10) > 0;
  if (o.kind === 'semtex' && (o.beep -= dt) <= 0) { o.beep = 0.35; sfx('beep', o.pos); }
  // C4 van een bot: ontploft als er een vijand dichtbij komt
  if (o.kind === 'c4' && !o.owner.isPlayer && o.t > 1) for (const e of G.actors) if (e.alive && e.team !== o.team && e.pos.distanceTo(o.pos) < 3.5) { o.fuse = Math.min(o.fuse, o.t + 0.15); }
  if (o.t >= o.fuse) detonate(o);
}
function detonate(o) {
  o.done = true; const p = o.pos.clone().add(o.normal ? o.normal.clone().multiplyScalar(0.15) : new V3(0, 0.15, 0));
  if (o.kind === 'c4') { const l = o.owner.kit.c4; const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); }
  switch (o.kind) {
    case 'rocket': explode(p, o.owner, 5.5, 175, 'rpg', 1.4); break;
    case 'frag': explode(p, o.owner, 6, 150, 'frag'); break;
    case 'semtex': explode(p, o.owner, 5, 150, 'semtex'); break;
    case 'c4': explode(p, o.owner, 6.5, 200, 'c4', 1.4); break;
    case 'thermite': thermite(o.pos.clone(), o.owner, o.stuckTo, o.off, o.normal); break;
    case 'flash': flashbang(p, o.owner); break;
    case 'stun': stungren(p, o.owner); break;
    case 'smoke': smokeCloud(p); break;
    case 'medic': healPulse(p, o.owner); break;
  }
}

// ---------------- explosies en effecten ----------------
let fireMat, smokeMat, ringGeo;
function sprite(tex, color, op, add, tm = true) { return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: op, depthWrite: false, toneMapped: tm, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); }
export function explosionFx(p, s = 1) {
  { const f = sprite(TEXS.flash, '#fff2c0', 1, true); f.position.copy(p); scene.add(f); effects.push({ kind: 'fire', m: f, t: 0, life: 0.14, s: 6 * s, up: 0 }); }
  for (let i = 0; i < 8; i++) { const f = sprite(TEXS.puff, pick(['#ff5a08', '#ff7a10', '#d83a06']), 1, false, false); f.position.copy(p).add(new V3(rand(-0.5, 0.5), rand(0, 0.6), rand(-0.5, 0.5)).multiplyScalar(s)); scene.add(f); effects.push({ kind: 'fire', m: f, t: 0, life: rand(0.35, 0.55), s: rand(2.6, 3.6) * s, up: rand(0.8, 1.8) }); }
  for (let i = 0; i < 9; i++) { const f = sprite(TEXS.puff, pick(['#ffb040', '#ff7a20', '#ffd080']), 0.9, true, false); f.position.copy(p).add(new V3(rand(-0.6, 0.6), rand(-0.2, 0.7), rand(-0.6, 0.6)).multiplyScalar(s)); scene.add(f); effects.push({ kind: 'fire', m: f, t: 0, life: rand(0.35, 0.6), s: rand(1.6, 2.8) * s, up: rand(0.5, 1.5) }); }
  for (let i = 0; i < 10; i++) { const f = sprite(TEXS.puff, pick(['#2a2522', '#3d3631', '#1c1917']), 0.85); f.position.copy(p).add(new V3(rand(-1, 1), rand(0, 1), rand(-1, 1)).multiplyScalar(s)); scene.add(f); effects.push({ kind: 'smk', m: f, t: 0, life: rand(1.6, 2.8), s: rand(2, 3.6) * s, up: rand(0.6, 1.4) }); }
  for (let i = 0; i < 26; i++) spark(p, null, pick(['#ffcf70', '#ff8a3a']), 12 * s, true);
  flashLight(p, 40 * s, 22 * s);
  // schroeiplek
  const d = new THREE.Mesh(new THREE.CircleGeometry(1.3 * s, 16), new THREE.MeshBasicMaterial({ map: TEXS.decal, transparent: true, depthWrite: false, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -4 }));
  const g = G.world.groundAt(p.x, p.z, 0.1, p.y + 0.3); if (g > -40 && p.y - g < 1.5) { d.rotation.x = -Math.PI / 2; d.position.set(p.x, g + 0.02, p.z); scene.add(d); effects.push({ kind: 'decal', m: d, t: 0, life: 25 }); }
}
export function explode(p, owner, radius, maxDmg, key, s = 1) {
  explosionFx(p, s); sfx('boom', p); breakGlassNear(p, radius * 0.8); barrelsNear(p, radius, owner && owner.neutral ? null : owner); wallsNear(p, radius, maxDmg, owner);
  const P = G.player, dp = P ? P.pos.distanceTo(p) : 99;
  if (P && dp < 30) { P.shake = Math.max(P.shake || 0, (1 - dp / 30) * 0.6 * s); rumble(1 - dp / 30, 1 - dp / 30, 350); }
  for (const a of G.actors) {
    if (!a.alive) continue; if (a.team === owner.team && a !== owner) continue;
    const c = new V3(a.pos.x, a.pos.y + (a.height || 1) * 0.5, a.pos.z), d = c.distanceTo(p); if (d > radius) continue;
    const L = G.world.losRaw || G.world.los; if (!L(p, c) && !L(p, new V3(a.pos.x, a.pos.y + (a.height || 1) - 0.2, a.pos.z))) continue;
    const dmg = maxDmg * Math.pow(1 - d / radius, 0.7) * (a === owner ? 0.5 : 1) * (hasPerk(a, 'explo') ? 0.5 : 1) * (a.kit && a.kit.char === 'beton' ? 0.5 : 1);
    if (dmg > 3) applyDamage(a, dmg, owner, 'body', c.clone().sub(p).normalize(), key);
  }
  for (const n of G.bots) if (n.alive && n.pos.distanceTo(p) < 30 && n.hear) n.hear(owner);
}
function flashbang(p, owner) {
  sfx('flash', p); flashLight(p, 80, 25);
  for (let i = 0; i < 14; i++) spark(p, null, '#ffffff', 8, true);
  for (const a of G.actors) {
    if (!a.alive || a.isDrone || (a.team === owner.team && a !== owner)) continue;
    const eye = a === G.player ? G.cam.position.clone() : (a.eye ? a.eye() : a.pos), d = eye.distanceTo(p); if (d > 22 || !G.world.los(p, eye)) continue;
    let face = 1; if (a === G.player) { const f = a.forward(); face = clamp((f.dot(p.clone().sub(eye).normalize()) + 0.4) / 1.2, 0.15, 1); }
    else { const yaw = Math.atan2(-(p.x - a.pos.x), -(p.z - a.pos.z)); face = Math.abs(((yaw - a.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 1.2 ? 1 : 0.4; }
    const amt = face * (1 - d / 24) * (hasPerk(a, 'masker') ? 0.5 : 1); const dur = (0.8 + 3.2 * amt) * (hasPerk(a, 'masker') ? 0.35 : 1);
    a.flashUntil = Math.max(a.flashUntil || 0, G.time + dur); a.flashAmt = Math.max(amt, (a.flashUntil > G.time ? a.flashAmt || 0 : 0));
    if (a === G.player) { sfx('ring'); G.onFlashed && G.onFlashed(amt); }
    else if (a.target) { a.target = null; }
  }
}
function stungren(p, owner) {
  sfx('flash', p); flashLight(p, 30, 14);
  const r = ring(p, '#ffd84a', 7);
  for (const a of G.actors) {
    if (!a.alive || a.isDrone || (a.team === owner.team && a !== owner)) continue;
    const c = new V3(a.pos.x, a.pos.y + 1.2, a.pos.z); if (c.distanceTo(p) > 7.5 || !G.world.los(p, c)) continue;
    a.stunUntil = G.time + (hasPerk(a, 'masker') ? 1.2 : 3.8); if (a === G.player) G.onStunned && G.onStunned();
  }
}
function smokeCloud(p) {
  sfx('smoke', p); const g = G.world.groundAt(p.x, p.z, 0.2, p.y + 0.4); const base = new V3(p.x, Math.max(g, p.y - 1), p.z);
  const sm = { p: base.clone().add(new V3(0, 1.4, 0)), r: 0, R: 5.2, t: 0, life: 15, sprites: [] };
  // dikke wolk: veel lagen, de binnenste bijna ondoorzichtig
  for (let i = 0; i < 64; i++) { const s = sprite(TEXS.puff, pick(['#b8bcc0', '#a8acb0', '#c6c9cc', '#9da2a6']), 0); const a = rand(0, 6.3), rr = Math.pow(Math.random(), 0.7); s.userData.o = new V3(Math.cos(a) * rr * 0.95, rand(-0.28, 0.85), Math.sin(a) * rr * 0.95); s.userData.sz = rand(3.2, 5.4) * (1.15 - rr * 0.35); s.userData.op = 0.95 - rr * 0.25; s.material.rotation = rand(0, 6); scene.add(s); sm.sprites.push(s); }
  G.smokes.push(sm);
}
function thermite(p, owner, stuck, off, normal) {
  sfx('burn', p); sfx('flash', p);
  const f = { p: p.clone(), owner, stuck, off: off ? off.clone() : null, n: normal ? normal.clone() : new V3(0, 1, 0), t: 0, life: 5, tick: 0, sprites: [], light: new THREE.PointLight('#ff8a2a', 10, 9, 2) };
  f.light.position.copy(p).add(new V3(0, 0.5, 0)); scene.add(f.light);
  // kern (wit-heet), vlammen eromheen
  const core = sprite(TEXS.flash || TEXS.puff, '#fff6d8', 1, true, false); core.userData.core = true; scene.add(core); f.sprites.push(core);
  for (let i = 0; i < 12; i++) { const s = sprite(TEXS.puff, pick(['#ff9a2a', '#ffcf5a', '#ff5a1a', '#ffe08a']), 0.9, true, false); s.userData.o = new V3(rand(-0.6, 0.6), rand(0, 0.9), rand(-0.6, 0.6)); s.userData.ph = rand(0, 6); scene.add(s); f.sprites.push(s); }
  // gloeiende plas op de grond
  const g = G.world.groundAt(p.x, p.z, 0.1, p.y + 0.4);
  if (!stuck && g > -40 && p.y - g < 1.2) { const d = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20), new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    d.rotation.x = -Math.PI / 2; d.position.set(p.x, g + 0.03, p.z); scene.add(d); f.pool = d; }
  effects.push({ kind: 'thermite', f, t: 0, life: 5 });
}
function healPulse(p, owner) {
  sfx('heal', p); ring(p, '#5bff8a', 8);
  for (let i = 0; i < 12; i++) puff(p.clone().add(new V3(rand(-1.5, 1.5), rand(0, 1.5), rand(-1.5, 1.5))), '#7dffa8', 0.5, 0.9, 1);
  for (const a of G.actors) if (a.alive && !a.isDrone && a.team === owner.team && a.pos.distanceTo(p) < 8.5) { a.hp = Math.min(100, a.hp + 60); a.lastHit = Math.min(a.lastHit, G.time - 3); if (a === G.player) G.onHealed && G.onHealed(); }
}
function ring(p, color, R, life = 0.7) {
  ringGeo = ringGeo || new THREE.RingGeometry(0.85, 1, 48);
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = G.world.groundAt(p.x, p.z, 0.2, p.y + 0.4); m.rotation.x = -Math.PI / 2; m.position.set(p.x, (g > -40 ? g : p.y) + 0.08, p.z); scene.add(m);
  effects.push({ kind: 'ring', m, t: 0, life, R }); return m;
}
// rook blokkeert zichtlijnen (voor bots en richthulp)
export function smokeBlocks(a, b) {
  for (const s of G.smokes) {
    if (s.r < 1) continue; const ab = tmp.subVectors(b, a), L = ab.length(); ab.divideScalar(L);
    const t = clamp(new V3().subVectors(s.p, a).dot(ab), 0, L); const q = a.clone().addScaledVector(ab, t);
    if (q.distanceTo(s.p) < s.r * 0.85) return true;
  }
  return false;
}

// ---------------- killstreaks ----------------
function airstrike(owner, target) {
  sfx('jet'); G.onAirstrike && G.onAirstrike(owner, target);
  // markering
  const mk = ring(target, '#ff3030', 6); effects[effects.length - 1].life = 2.2;
  const side = new V3(rand(-1, 1), 0, rand(-1, 1)).normalize();
  for (let i = 0; i < 7; i++) {
    const at = G.time + 1.8 + i * 0.22, off = side.clone().multiplyScalar((i - 3) * 2.2).add(new V3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5)));
    G.timers.push({ at, fn: () => { const x = target.x + off.x, z = target.z + off.z; const h = G.world.ray(new V3(x, target.y + 12, z), new V3(0, -1, 0), 30, false); const p = h ? h.point.add(new V3(0, 0.3, 0)) : new V3(x, target.y, z); explode(p, owner, 5.5, 140, 'air', 1.2); } });
  }
}
const drones = [];
function spawnDrone(owner) {
  const g = new THREE.Group(), body = mat('#2a2f36'), glow = mat('#000', TEAMS[owner.team].accent, 3);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), body); g.add(b);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glow); eye.position.set(0, -0.08, -0.22); g.add(eye);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), body); gun.rotation.x = Math.PI / 2; gun.position.set(0, -0.12, -0.25); g.add(gun);
  const rotors = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.5), body); arm.position.set(x * 0.25, 0.02, z * 0.25); arm.rotation.y = Math.atan2(x, z); g.add(arm);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.01, 0.04), mat('#111')); r.position.set(x * 0.4, 0.09, z * 0.4); g.add(r); rotors.push(r); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
  const d = { isDrone: true, name: owner.name, owner, team: owner.team, pos: owner.pos.clone().add(new V3(0, 2.6, 0)), vel: new V3(), height: 0.5, hp: 220, alive: true, yaw: owner.yaw, pitch: 0,
    kills: 0, deaths: 0, score: 0, respawnAt: Infinity, mesh: g, rotors, until: G.time + 30, next: 0, target: null, sense: 0, lastShot: -9,
    zones: out => { out.length = 0; out.push([d.pos.clone().add(new V3(0, 0.25, 0)), 0.45, 'body']); return out; } };
  d.die = () => { d.alive = false; explosionFx(d.pos.clone().add(new V3(0, 0.25, 0)), 0.6); sfx('boom', d.pos); scene.remove(g); };
  drones.push(d); G.actors.push(d);
}
function updateDrone(d, dt) {
  if (!d.alive) return;
  if (G.time > d.until || !d.owner) { d.die(); d.alive = false; G.actors.splice(G.actors.indexOf(d), 1); return; }
  const o = d.owner, want = (o.alive ? o.pos : d.pos).clone().add(new V3(Math.sin(G.time * 0.7) * 2, 2.8, Math.cos(G.time * 0.7) * 2));
  // niet in een plafond vliegen
  const ceil = G.world.ceilingAt(want.x, want.z, 0.3, o.pos.y + 1.9); if (want.y + 0.5 > ceil) want.y = ceil - 0.6;
  d.pos.lerp(want, Math.min(1, dt * 1.8)); d.mesh.position.copy(d.pos).add(new V3(0, 0.25, 0));
  for (const r of d.rotors) r.rotation.y += dt * 40;
  d.sense -= dt;
  if (d.sense <= 0) { d.sense = 0.2; d.target = null; let bd = 34; const c = d.pos.clone().add(new V3(0, 0.25, 0));
    for (const e of G.actors) { if (!e.alive || e.team === d.team || e.isDrone) continue; const h = new V3(e.pos.x, e.pos.y + 1.2, e.pos.z), dd = h.distanceTo(c); if (dd < bd && G.world.los(c, h)) { bd = dd; d.target = e; } } }
  const c = d.pos.clone().add(new V3(0, 0.15, 0));
  if (d.target && d.target.alive) {
    const h = new V3(d.target.pos.x, d.target.pos.y + 1.15, d.target.pos.z), v = h.clone().sub(c); d.yaw = Math.atan2(-v.x, -v.z); d.mesh.rotation.y = d.yaw;
    if (G.time >= d.next) {
      d.next = G.time + 0.13; const sp = 2.2 * Math.PI / 180, a = rand(0, 6.3), r = Math.sqrt(Math.random()) * Math.tan(sp);
      const f = v.normalize(), right = new V3(Math.cos(d.yaw), 0, -Math.sin(d.yaw)), up = new V3().crossVectors(right, f);
      const dd = f.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      fireBullet(d, c, dd, 'drone', c.clone().addScaledVector(f, 0.35), true); muzzleFlash(c.clone().addScaledVector(f, 0.35), 0.35); shot(WEAPONS.drone.snd, c); d.lastShot = G.time;
    }
  } else d.mesh.rotation.y += dt * 0.6;
}


// ---------------- Beton: muur ----------------
const walls = [];
const WALL = { len: 2.6, th: 0.36, h: 1.45, hp: 520, life: 25 };
let wallGeo, wallMat, wallMatHurt;
function placeWall(a, dir) {
  const W = G.world, f = flat(a, dir), alongX = Math.abs(f.x) < Math.abs(f.z); // muur dwars op de kijkrichting, recht op het raster
  const nx = alongX ? 0 : Math.sign(f.x), nz = alongX ? Math.sign(f.z) : 0;
  for (const d of [1.5, 1.2, 0.95]) {
    const cx = a.pos.x + nx * d + (alongX ? f.x * 0.4 : 0), cz = a.pos.z + nz * d + (alongX ? 0 : f.z * 0.4);
    const g = W.groundAt(cx, cz, 0.3, a.pos.y + 0.6); if (g < -40 || Math.abs(g - a.pos.y) > 0.75) continue;
    const hx = alongX ? WALL.len / 2 : WALL.th / 2, hz = alongX ? WALL.th / 2 : WALL.len / 2;
    const b = { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0: g, y1: g + WALL.h };
    // past hij? (geen muren of andere dingen in de weg)
    let free = true; for (const o of W.query(b.x0, b.z0, b.x1, b.z1, [])) if (o.solid && o.y0 < b.y1 - 0.05 && o.y1 > b.y0 + 0.3 && b.x0 < o.x1 && b.x1 > o.x0 && b.z0 < o.z1 && b.z1 > o.z0) { free = false; break; }
    if (!free) continue;
    Object.assign(b, { solid: true, shoot: true, floor: true, surf: 'concrete', stair: false });
    const w = { box: b, team: a.team, owner: a, hp: WALL.hp, t: 0, until: G.time + WALL.life, c: new V3(cx, g, cz), alongX };
    b.wallRef = w; W.add(b);
    // wie erin staat, wordt eruit geduwd
    for (const e of G.actors) if (e.alive && !e.isDrone && e.pos.y < b.y1 && e.pos.y + (e.height || 1.7) > b.y0) W.collide(e.pos, 0.4, e.pos.y, e.height || 1.7, 0.05);
    // mesh
    wallGeo = wallGeo || new THREE.BoxGeometry(1, 1, 1);
    const M0 = W.mats && W.mats.concrete; wallMat = wallMat || (M0 ? M0.clone() : mat('#9a9a94')); wallMatHurt = wallMatHurt || (() => { const m = wallMat.clone(); m.color.set('#6f6a62'); return m; })();
    const grp = new THREE.Group(), body = new THREE.Mesh(wallGeo, wallMat); body.scale.set(hx * 2, WALL.h, hz * 2); body.position.y = WALL.h / 2; body.castShadow = body.receiveShadow = true; grp.add(body);
    const strip = new THREE.Mesh(wallGeo, mat('#111', TEAMS[a.team].accent, 2)); strip.scale.set(hx * 2 + 0.02, 0.06, hz * 2 + 0.02); strip.position.y = WALL.h - 0.12; grp.add(strip);
    for (const s of [-1, 1]) { const ft = new THREE.Mesh(wallGeo, mat('#3a3d42')); ft.scale.set(alongX ? 0.3 : 0.9, 0.14, alongX ? 0.9 : 0.3); ft.position.set(alongX ? s * (hx - 0.3) : 0, 0.07, alongX ? 0 : s * (hz - 0.3)); grp.add(ft); }
    grp.position.set(cx, g, cz); grp.scale.y = 0.05; scene.add(grp); w.mesh = grp; w.body = body;
    // bots lopen eromheen
    w.nodes = G.world.nav.filter(n => n.x > b.x0 - 0.45 && n.x < b.x1 + 0.45 && n.z > b.z0 - 0.45 && n.z < b.z1 + 0.45 && Math.abs(n.y - g) < 1.2);
    for (const n of w.nodes) n.wall = (n.wall || 0) + 1;
    for (let i = 0; i < 10; i++) puff(new V3(cx + rand(-hx, hx), g + 0.2, cz + rand(-hz, hz)), '#b8b2a6', rand(0.5, 0.9), 0.9, 0.5);
    sfx('wall', a === G.player ? null : w.c); walls.push(w); return true;
  }
  return false;
}
export function hitWall(w, dmg, by) {
  if (!w || w.dead || (by && by.team === w.team && by !== w.owner)) return;
  w.hp -= dmg; if (w.hp <= 0) breakWall(w, true);
  else if (w.hp < WALL.hp * 0.4 && w.body.material !== wallMatHurt) w.body.material = wallMatHurt;
}
function breakWall(w, shot, silent) {
  if (w.dead) return; w.dead = true; const b = w.box; b.solid = false; b.shoot = false; b.floor = false;
  for (const n of w.nodes) n.wall = Math.max(0, (n.wall || 1) - 1);
  scene.remove(w.mesh); if (silent) return;
  for (let i = 0; i < (shot ? 16 : 9); i++) puff(new V3(rand(b.x0, b.x1), w.c.y + rand(0.2, 1.3), rand(b.z0, b.z1)), pick(['#b8b2a6', '#8f8a80', '#cfc9bd']), rand(0.6, 1.1), 1.2, 0.6);
  for (let i = 0; i < 14; i++) spark(new V3(rand(b.x0, b.x1), w.c.y + rand(0.3, 1.2), rand(b.z0, b.z1)), new V3(0, 1, 0), pick(['#9a958c', '#6d6a64']), 5, false);
  sfx(shot ? 'crumble' : 'impact', w.c);
}
function wallsNear(p, r, maxDmg, owner) {
  for (const w of walls) { if (w.dead) continue; const b = w.box;
    const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1), dy = Math.max(b.y0 - p.y, 0, p.y - b.y1), dz = Math.max(b.z0 - p.z, 0, p.z - b.z1), d = Math.hypot(dx, dy, dz);
    if (d < r) hitWall(w, maxDmg * 1.6 * (1 - d / r) + 30, owner); }
}
function updateWalls(dt) {
  for (let i = walls.length - 1; i >= 0; i--) { const w = walls[i];
    if (!w.dead) { w.t += dt; w.mesh.scale.y = Math.min(1, 0.05 + w.t / 0.28); if (G.time > w.until) breakWall(w, false); }
    if (w.dead) walls.splice(i, 1); }
}

// ---------------- Atlas: voorraadkist ----------------
const crates = [];
function spawnCrate(a, p) {
  const g = new THREE.Group(), body = mat('#4a5a3a'), dark = mat('#23272b'), glow = mat('#111', TEAMS[a.team].accent, 2.2);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), body); b.position.y = 0.25; g.add(b);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.64), dark); lid.position.y = 0.54; g.add(lid);
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.3), dark); h.position.set(s * 0.48, 0.36, 0); g.add(h); }
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.62), glow); st.position.y = 0.3; g.add(st);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEXS.puff, color: TEAMS[a.team].accent, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sign.scale.setScalar(0.7); sign.position.y = 1.0; g.add(sign);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.copy(p); g.rotation.y = a.yaw; g.scale.setScalar(0.2); scene.add(g);
  crates.push({ g, sign, team: a.team, pos: p.clone(), until: G.time + 25, used: new Set(), t: 0 });
}
function resupply(e) {
  e.hp = 100; e.lastHit = Math.min(e.lastHit, G.time - 3);
  if (e.slots) for (const sl of e.slots) { sl.reserve = Math.max(sl.reserve, (sl.W.reserve ?? sl.W.mag * 4) + sl.W.mag); }
  if (e.kit) for (const s of [e.kit.tac, e.kit.leth]) if (s.n < s.max) s.n++;
}
function updateCrates(dt) {
  for (let i = crates.length - 1; i >= 0; i--) { const c = crates[i]; c.t += dt;
    c.g.scale.setScalar(Math.min(1, 0.2 + c.t * 4)); c.sign.material.opacity = 0.45 + Math.sin(G.time * 4) * 0.25; c.sign.position.y = 1 + Math.sin(G.time * 2) * 0.06;
    for (const e of G.actors) if (e.alive && !e.isDrone && e.team === c.team && !c.used.has(e) && e.pos.distanceTo(c.pos) < 1.9) {
      c.used.add(e); resupply(e); sfx('magin', e === G.player ? null : c.pos); if (e === G.player) { sfx('heal'); G.onResupply && G.onResupply(); } }
    if (G.time > c.until) { scene.remove(c.g); crates.splice(i, 1); } }
}

// ---------------- per frame ----------------
export function initAbilities(sc) { scene = sc; initStreaks(sc); initProps(sc); G.hitWall = hitWall; }
// Aaseter: munitiedoos op de plek waar een vijand viel
const pickups = [];
export function dropAmmo(p) {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.22), mat('#4a5a34')); b.position.y = 0.1; g.add(b);
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.24), mat('#222', '#ffd166', 1.2)); l.position.y = 0.21; g.add(l);
  const y = G.world.groundAt(p.x, p.z, 0.2, p.y + 0.5); g.position.set(p.x, y > -40 ? y : p.y, p.z); scene.add(g); pickups.push({ g, t: 0 });
}
function updatePickups(dt) {
  const P = G.player;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i]; k.t += dt; k.g.rotation.y += dt * 1.5;
    const take = P && P.alive && P.pos.distanceTo(k.g.position) < 1.6;
    if (take) {
      for (const sl of P.slots) sl.reserve = Math.min(sl.reserve + sl.W.mag, (sl.W.reserve ?? sl.W.mag * 4) + sl.W.mag * 2);
      if (P.kit && Math.random() < 0.4 && P.kit.leth.n < P.kit.leth.max) P.kit.leth.n++;
      sfx('magin'); G.onPickup && G.onPickup();
    }
    if (take || k.t > 25) { scene.remove(k.g); pickups.splice(i, 1); }
  }
}
// rook blokkeert zicht: per map opnieuw aanhaken
export function hookWorld(W) { const los0 = W.los.bind(W); W.losRaw = los0; W.los = (a, b) => los0(a, b) && !smokeBlocks(a, b); }
export function updateAbilities(dt) {
  updatePickups(dt); updateStreaks(dt); updateProps(dt); updateWalls(dt); updateCrates(dt);
  for (let i = G.timers.length - 1; i >= 0; i--) if (G.time >= G.timers[i].at) { const t = G.timers.splice(i, 1)[0]; t.fn(); }
  for (const o of objs) { const n = Math.max(1, Math.ceil(dt / 0.012)); for (let k = 0; k < n && !o.done; k++) stepThrowable(o, dt / n); }
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].done) { scene.remove(objs[i].mesh); objs.splice(i, 1); }
  for (const d of drones.slice()) { updateDrone(d, dt); if (!d.alive) drones.splice(drones.indexOf(d), 1); }
  // rook
  for (let i = G.smokes.length - 1; i >= 0; i--) {
    const s = G.smokes[i]; s.t += dt; s.r = s.R * Math.min(1, s.t / 1.4);
    const fade = s.t > s.life - 2 ? (s.life - s.t) / 2 : Math.min(1, s.t / 0.8);
    for (const sp of s.sprites) { const u = sp.userData; sp.position.copy(s.p).addScaledVector(u.o, s.r); sp.scale.setScalar(u.sz * (0.4 + 0.6 * Math.min(1, s.t / 1.4))); sp.material.opacity = (u.op || 0.62) * fade; sp.material.rotation += dt * 0.05; }
    if (s.t >= s.life) { for (const sp of s.sprites) { scene.remove(sp); sp.material.dispose(); } G.smokes.splice(i, 1); }
  }
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]; e.t += dt; const k = e.t / e.life;
    if (e.kind === 'fire') { e.m.scale.setScalar(e.s * (0.4 + k)); e.m.position.y += e.up * dt; e.m.material.opacity = 1 - k; }
    else if (e.kind === 'smk') { e.m.scale.setScalar(e.s * (0.5 + k * 0.9)); e.m.position.y += e.up * dt; e.m.material.opacity = 0.75 * (1 - k); }
    else if (e.kind === 'ring') { e.m.scale.setScalar(0.2 + e.R * Math.min(1, k * 1.5)); e.m.material.opacity = 0.9 * (1 - k); }
    else if (e.kind === 'decal') { if (k > 0.8) e.m.material.opacity = 0.8 * (1 - k) / 0.2; }
    else if (e.kind === 'thermite') {
      const f = e.f; if (f.stuck) { if (f.stuck.alive) f.p.copy(f.stuck.pos).add(f.off); else f.stuck = null; }
      const fl = 0.75 + Math.random() * 0.5, fade = k > 0.85 ? (1 - k) / 0.15 : 1; f.light.intensity = (8 + Math.random() * 7) * fade; f.light.position.copy(f.p).add(new V3(0, 0.5, 0));
      for (const s of f.sprites) { const u = s.userData;
        if (u.core) { s.position.copy(f.p).addScaledVector(f.n, 0.12); s.scale.setScalar(0.55 * fl * fade + 0.1); s.material.opacity = fade; continue; }
        const up = ((G.time * 1.6 + u.ph) % 1); s.position.copy(f.p).add(new V3(u.o.x * (1 - up * 0.5), u.o.y * 0.3 + up * 1.4, u.o.z * (1 - up * 0.5))); s.scale.setScalar((0.9 - up * 0.5) * rand(0.85, 1.15)); s.material.opacity = (1 - up) * 0.85 * fade; }
      if (f.pool) f.pool.material.opacity = (0.4 + Math.random() * 0.2) * fade;
      // vonkenregen en rook
      for (let i = 0; i < 3; i++) spark(f.p.clone().addScaledVector(f.n, 0.1), f.n, pick(['#fff1b0', '#ffb040', '#ff7a20']), 7, true);
      if (Math.random() < dt * 9) puff(f.p.clone().add(new V3(rand(-0.3, 0.3), 0.6, rand(-0.3, 0.3))), '#3a3430', rand(0.6, 1), 1.6, 1.4);
      if ((f.tick -= dt) <= 0) { f.tick = 0.2; if (Math.random() < 0.4) sfx('burn', f.p); for (const w of walls) if (!w.dead && Math.hypot(w.c.x - f.p.x, w.c.z - f.p.z) < 2.2 && Math.abs(w.c.y - f.p.y) < 2) hitWall(w, 35, f.owner);
        for (const a of G.actors) { if (!a.alive || (a.team === f.owner.team && a !== f.owner)) continue;
          const on = f.stuck === a, d = Math.hypot(a.pos.x - f.p.x, a.pos.z - f.p.z);
          if (on || (d < 2.6 && a.pos.y - f.p.y < 1.4 && f.p.y - a.pos.y < 2)) applyDamage(a, on ? 45 : (a === f.owner ? 3 : 8 * (d < 1.2 ? 1.5 : 1)), f.owner, 'body', null, 'thermite'); } }
      if (k >= 1) { scene.remove(f.light); for (const s of f.sprites) scene.remove(s); if (f.pool) scene.remove(f.pool); }
    }
    if (k >= 1) { if (e.m) { scene.remove(e.m); e.m.material && e.m.material.dispose(); } effects.splice(i, 1); }
  }
}
export function clearAbilities() {
  clearStreaks(); clearProps(); for (const w of walls) breakWall(w, false, true); walls.length = 0; for (const c of crates) scene.remove(c.g); crates.length = 0;
  for (const o of objs) scene.remove(o.mesh); objs.length = 0; for (const k of pickups) scene.remove(k.g); pickups.length = 0;
  for (const d of drones) { scene.remove(d.mesh); const i = G.actors.indexOf(d); if (i >= 0) G.actors.splice(i, 1); } drones.length = 0;
  for (const s of G.smokes) for (const sp of s.sprites) scene.remove(sp); G.smokes.length = 0;
  for (const e of effects) { if (e.m) scene.remove(e.m); if (e.f) { scene.remove(e.f.light); for (const s of e.f.sprites) scene.remove(s); if (e.f.pool) scene.remove(e.f.pool); } } effects.length = 0;
  G.timers.length = 0; G.scan = [0, 0];
}
export function activeC4(a) { return a.kit && a.kit.c4.length > 0; }
