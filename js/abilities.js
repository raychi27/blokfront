// Personages, tactische uitrusting, dodelijke uitrusting, ultimates en killstreaks.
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
  flits: { name: 'Flits', role: 'Verkenner', color: '#7dffb0', icon: '»',
    passive: 'Rent 12% sneller en sprint langer door.', ult: 'Overdrive', ultDesc: '10 s veel sneller rennen, sneller richten en direct genezen.' },
  ram: { name: 'Ram', role: 'Aanvaller', color: '#ffb347', icon: '⟳',
    passive: 'Herlaadt 35% sneller.', ult: 'Supersoldaat', ultDesc: '10 s nog sneller herladen, 30% sneller schieten en 25% meer schade.' },
  havik: { name: 'Havik', role: 'Jager', color: '#ff6b6b', icon: '◎',
    passive: 'Wie je raakt, gloeit 2 s rood op, ook door muren.', ult: 'Röntgenblik', ultDesc: '10 s zie je alle vijanden door muren heen.' },
  atlas: { name: 'Atlas', role: 'Specialist', color: '#7fc8ff', icon: '✦',
    passive: 'Begint met 2 van elke uitrusting, laadt 45% sneller op (max 3).', ult: 'Arsenaal', ultDesc: '10 s laadt je uitrusting vrijwel direct op.' },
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
export function itemName(k) { return (WEAPONS[k] && WEAPONS[k].name) || (LETHS[k] && LETHS[k].name) || (k === 'air' ? 'Luchtaanval' : k === 'thermite' ? 'Thermiet' : k === 'melee' ? 'Mes' : k === 'takedown' ? 'Takedown' : k === 'barrel' ? 'Vat' : k === 'crane' ? 'Kraan' : STREAK_NAMES[k] || '') || ''; }

// ---------------- uitrusting per actor ----------------
export function makeKit(a, char, tac, leth) {
  a.char = char; a.kit = { char, tac: { key: tac, n: 0, max: 2, prog: 0 }, leth: { key: leth, n: 0, max: 2, prog: 0 }, ult: 0, ultUntil: 0, streak: 0, streaks: [], earned: new Set(), c4: [] };
  resetKit(a, true);
}
export function resetKit(a, first) {
  const k = a.kit, at = k.char === 'atlas';
  for (const s of [k.tac, k.leth]) { s.max = at ? 3 : 2; s.n = at ? 2 : 1; s.prog = 0; }
  k.streak = 0; k.earned.clear(); k.ultUntil = 0; if (first) k.ult = 0.15;
  a.flashUntil = a.stunUntil = a.stimUntil = a.pingUntil = 0;
}
export function mods(a) {
  const m = a._m || (a._m = {}); const t = G.time, k = a.kit, ult = k && k.ultUntil > t;
  m.speed = 1; m.reload = 1; m.rate = 1; m.dmg = 1; m.look = 1; m.regen = 1; m.ads = 1;
  if (!k) return m;
  if (k.char === 'flits') { m.speed *= 1.12; if (ult) { m.speed *= 1.3; m.ads = 1.5; } }
  if (k.char === 'ram') { m.reload *= 1.35; if (ult) { m.reload *= 2.2; m.rate = 1.3; m.dmg = 1.25; } }
  if (k.char === 'atlas') m.regen = ult ? 60 : 1 / 0.55;
  if (hasPerk(a, 'snel')) m.reload *= 1.3; if (hasPerk(a, 'licht')) m.speed *= 1.06;
  if (a.stimUntil > t) m.speed *= 1.15;
  if (a.stunUntil > t) { m.speed *= 0.5; m.look = 0.35; m.ads = 0.5; }
  return m;
}
export const ultActive = a => a.kit && a.kit.ultUntil > G.time;

export function updateKit(a, dt) {
  const k = a.kit; if (!k) return; const m = mods(a);
  for (const s of [k.tac, k.leth]) {
    if (s.n >= s.max) { s.prog = 0; continue; }
    const def = (s === k.tac ? TACS : LETHS)[s.key];
    s.prog += dt * m.regen / def.regen;
    if (s.prog >= 1) { s.n++; s.prog = 0; if (a === G.player) sfx('ready'); }
  }
  if (k.ultUntil <= G.time) { const was = k.ult; k.ult = Math.min(1, k.ult + dt / 100); if (was < 1 && k.ult >= 1 && a === G.player) { sfx('ready'); G.onUltReady && G.onUltReady(); } }
  // Flits: direct genezen tijdens overdrive
  if (k.char === 'flits' && ultActive(a) && a.alive) a.hp = Math.min(100, a.hp + 60 * dt);
}
export function onKillCredit(a) {
  const k = a.kit; if (!k) return;
  if (k.ultUntil <= G.time) k.ult = Math.min(1, k.ult + 0.12);
  k.streak++;
  if (G.match && G.match.def && G.match.def.noStreaks) return;
  for (const s of STREAKS) if (streakSet(a).includes(s.key) && k.streak >= streakCost(a, s) && !k.earned.has(s.key)) { k.earned.add(s.key); k.streaks.push(s.key); if (a === G.player) { sfx('streak'); G.onStreakEarned && G.onStreakEarned(s); } }
}

// ---------------- gebruik ----------------
export function useUlt(a) {
  const k = a.kit; if (!k || k.ult < 1 || ultActive(a) || !a.alive) return false;
  k.ult = 0; k.ultUntil = G.time + 10; stat('ult_' + k.char); sfx('ult', a === G.player ? null : a.pos);
  if (k.char === 'atlas') { for (const s of [k.tac, k.leth]) s.n = s.max; }
  if (k.char === 'havik' && !a.isPlayer) for (const e of G.actors) if (e.alive && e.team !== a.team && !e.isDrone && a.remember) a.remember(e, true, 0.9);
  if (a === G.player) { rumble(0.6, 0.6, 300); G.onUlt && G.onUlt(k.char); }
  return true;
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
const FUSE = { rocket: 6, frag: 2.4, semtex: 2.0, c4: 999, knife: 6, thermite: 0.2, flash: 1.2, stun: 1.2, smoke: 1.0, medic: 0.7 };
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
          o.stuckTo = h.actor; o.off = h.point.clone().sub(h.actor.pos); o.pos.copy(h.point); sfx('beep', o.pos); if (h.actor === G.player) G.onStuck && G.onStuck(); return;
        }
      }
      const h = G.world.ray(o.pos, dir, len + 0.04, false);
      if (h) {
        if (STICKY.has(o.kind)) { o.pos.copy(h.point).addScaledVector(h.normal, 0.02); o.stuck = true; o.normal = h.normal.clone(); if (o.kind === 'knife') { o.fuse = o.t + 5; sfx('metal', o.pos); } else sfx('beep', o.pos); }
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
    case 'thermite': thermite(p, o.owner); break;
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
  explosionFx(p, s); sfx('boom', p); breakGlassNear(p, radius * 0.8); barrelsNear(p, radius, owner && owner.neutral ? null : owner);
  const P = G.player, dp = P ? P.pos.distanceTo(p) : 99;
  if (P && dp < 30) { P.shake = Math.max(P.shake || 0, (1 - dp / 30) * 0.6 * s); rumble(1 - dp / 30, 1 - dp / 30, 350); }
  for (const a of G.actors) {
    if (!a.alive) continue; if (a.team === owner.team && a !== owner) continue;
    const c = new V3(a.pos.x, a.pos.y + (a.height || 1) * 0.5, a.pos.z), d = c.distanceTo(p); if (d > radius) continue;
    const L = G.world.losRaw || G.world.los; if (!L(p, c) && !L(p, new V3(a.pos.x, a.pos.y + (a.height || 1) - 0.2, a.pos.z))) continue;
    const dmg = maxDmg * Math.pow(1 - d / radius, 0.7) * (a === owner ? 0.5 : 1) * (hasPerk(a, 'explo') ? 0.5 : 1);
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
  const sm = { p: base.clone().add(new V3(0, 1.4, 0)), r: 0, R: 4.6, t: 0, life: 11, sprites: [] };
  for (let i = 0; i < 34; i++) { const s = sprite(TEXS.puff, pick(['#b8bcc0', '#a2a6aa', '#cfd2d4']), 0); const a = rand(0, 6.3), rr = Math.sqrt(Math.random()); s.userData.o = new V3(Math.cos(a) * rr, rand(-0.25, 0.75), Math.sin(a) * rr); s.userData.sz = rand(2.6, 4.2); s.material.rotation = rand(0, 6); scene.add(s); sm.sprites.push(s); }
  G.smokes.push(sm);
}
function thermite(p, owner) {
  sfx('burn', p); const f = { p: p.clone(), owner, t: 0, life: 5, tick: 0, sprites: [], light: new THREE.PointLight('#ff7a1a', 8, 7, 2) };
  f.light.position.copy(p).add(new V3(0, 0.6, 0)); scene.add(f.light);
  for (let i = 0; i < 10; i++) { const s = sprite(TEXS.puff, pick(['#ff9a2a', '#ffcf5a', '#ff5a1a']), 0.9, true); s.userData.o = new V3(rand(-1, 1), rand(0, 0.8), rand(-1, 1)); scene.add(s); f.sprites.push(s); }
  effects.push({ kind: 'thermite', f, t: 0, life: 5 });
}
function healPulse(p, owner) {
  sfx('heal', p); ring(p, '#5bff8a', 8);
  for (let i = 0; i < 12; i++) puff(p.clone().add(new V3(rand(-1.5, 1.5), rand(0, 1.5), rand(-1.5, 1.5))), '#7dffa8', 0.5, 0.9, 1);
  for (const a of G.actors) if (a.alive && !a.isDrone && a.team === owner.team && a.pos.distanceTo(p) < 8.5) { a.hp = Math.min(100, a.hp + 60); a.lastHit = Math.min(a.lastHit, G.time - 3); if (a === G.player) G.onHealed && G.onHealed(); }
}
function ring(p, color, R) {
  ringGeo = ringGeo || new THREE.RingGeometry(0.85, 1, 48);
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = G.world.groundAt(p.x, p.z, 0.2, p.y + 0.4); m.rotation.x = -Math.PI / 2; m.position.set(p.x, (g > -40 ? g : p.y) + 0.08, p.z); scene.add(m);
  effects.push({ kind: 'ring', m, t: 0, life: 0.7, R }); return m;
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
    kills: 0, deaths: 0, score: 0, respawnAt: Infinity, mesh: g, rotors, until: G.time + 30, next: 0, target: null, sense: 0, lastShot: -9 };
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

// ---------------- per frame ----------------
export function initAbilities(sc) { scene = sc; initStreaks(sc); initProps(sc); }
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
  updatePickups(dt); updateStreaks(dt); updateProps(dt);
  for (let i = G.timers.length - 1; i >= 0; i--) if (G.time >= G.timers[i].at) { const t = G.timers.splice(i, 1)[0]; t.fn(); }
  for (const o of objs) { const n = Math.max(1, Math.ceil(dt / 0.012)); for (let k = 0; k < n && !o.done; k++) stepThrowable(o, dt / n); }
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].done) { scene.remove(objs[i].mesh); objs.splice(i, 1); }
  for (const d of drones.slice()) { updateDrone(d, dt); if (!d.alive) drones.splice(drones.indexOf(d), 1); }
  // rook
  for (let i = G.smokes.length - 1; i >= 0; i--) {
    const s = G.smokes[i]; s.t += dt; s.r = s.R * Math.min(1, s.t / 1.4);
    const fade = s.t > s.life - 2 ? (s.life - s.t) / 2 : Math.min(1, s.t / 0.8);
    for (const sp of s.sprites) { const u = sp.userData; sp.position.copy(s.p).addScaledVector(u.o, s.r); sp.scale.setScalar(u.sz * (0.4 + 0.6 * Math.min(1, s.t / 1.4))); sp.material.opacity = 0.62 * fade; sp.material.rotation += dt * 0.05; }
    if (s.t >= s.life) { for (const sp of s.sprites) { scene.remove(sp); sp.material.dispose(); } G.smokes.splice(i, 1); }
  }
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]; e.t += dt; const k = e.t / e.life;
    if (e.kind === 'fire') { e.m.scale.setScalar(e.s * (0.4 + k)); e.m.position.y += e.up * dt; e.m.material.opacity = 1 - k; }
    else if (e.kind === 'smk') { e.m.scale.setScalar(e.s * (0.5 + k * 0.9)); e.m.position.y += e.up * dt; e.m.material.opacity = 0.75 * (1 - k); }
    else if (e.kind === 'ring') { e.m.scale.setScalar(0.2 + e.R * Math.min(1, k * 1.5)); e.m.material.opacity = 0.9 * (1 - k); }
    else if (e.kind === 'decal') { if (k > 0.8) e.m.material.opacity = 0.8 * (1 - k) / 0.2; }
    else if (e.kind === 'thermite') {
      const f = e.f; f.light.intensity = 6 + Math.random() * 5;
      for (const s of f.sprites) { s.position.copy(f.p).add(s.userData.o.clone().multiplyScalar(1.3)); s.position.y += Math.random() * 0.4; s.scale.setScalar(rand(0.7, 1.4)); s.material.opacity = (1 - k) * 0.9; }
      if ((f.tick -= dt) <= 0) { f.tick = 0.25; if (Math.random() < 0.3) sfx('burn', f.p);
        for (const a of G.actors) if (a.alive && (a.team !== f.owner.team || a === f.owner) && Math.hypot(a.pos.x - f.p.x, a.pos.z - f.p.z) < 2.6 && Math.abs(a.pos.y - f.p.y) < 1.6) applyDamage(a, a === f.owner ? 4 : 9, f.owner, 'body', null, 'thermite'); }
      if (k >= 1) { scene.remove(f.light); for (const s of f.sprites) scene.remove(s); }
    }
    if (k >= 1) { if (e.m) { scene.remove(e.m); e.m.material && e.m.material.dispose(); } effects.splice(i, 1); }
  }
}
export function clearAbilities() {
  clearStreaks(); clearProps(); for (const o of objs) scene.remove(o.mesh); objs.length = 0; for (const k of pickups) scene.remove(k.g); pickups.length = 0;
  for (const d of drones) { scene.remove(d.mesh); const i = G.actors.indexOf(d); if (i >= 0) G.actors.splice(i, 1); } drones.length = 0;
  for (const s of G.smokes) for (const sp of s.sprites) scene.remove(sp); G.smokes.length = 0;
  for (const e of effects) { if (e.m) scene.remove(e.m); if (e.f) { scene.remove(e.f.light); for (const s of e.f.sprites) scene.remove(s); } } effects.length = 0;
  G.timers.length = 0; G.scan = [0, 0];
}
export function activeC4(a) { return a.kit && a.kit.c4.length > 0; }
