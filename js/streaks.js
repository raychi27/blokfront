// Killstreaks: mortier, napalm, autobom, wachtgeschut, bestuurbare raket, helikopter en hemelkanon.
// Een aantal bestuur je zelf (G.ctrl): de camera en de knoppen gaan dan naar de killstreak.
import * as THREE from 'three';
import { G, V3, rand, pick, clamp, lerp, angDiff } from './util.js';
import { I } from './input.js';
import { sfx, shot } from './audio.js';
import { TEXS, flashLight, puff, muzzleFlash } from './fx.js';
import { applyDamage, fireBullet } from './combat.js';
import { WEAPONS } from './guns.js';
import { TEAMS } from './models.js';
import { explode } from './abilities.js';
import { hasPerk } from './progress.js';

let scene = null;
export function initStreaks(sc) { scene = sc; }
const units = [], fires = [], warns = [], jets = [];
const D = Math.PI / 180;
const mat = (c, e, ei = 1.5) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.5, emissive: e || '#000', emissiveIntensity: e ? ei : 0 });
const DOWN = new V3(0, -1, 0);
// punt op de grond (of op een dak) recht onder x,z
function ground(x, z, from = 60) { const h = G.world.ray(new V3(x, from, z), DOWN, from + 40, false); return h ? h.point : new V3(x, 0, z); }
const center = () => { const b = G.world.bounds; return new V3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); };
const mapSize = () => { const b = G.world.bounds; return Math.max(b.x1 - b.x0, b.z1 - b.z0); };
const enemyOf = (a, e) => e.alive && e.team !== a.team;
export const STREAK_NAMES = { mortar: 'Mortier', napalm: 'Napalm', rcxd: 'Autobom', missile: 'Raket', gunship: 'Hemelkanon', turret: 'Wachtgeschut', heli: 'Helikopter' };

// waarschuwingsring op de grond tot de inslag
function warn(p, r, until, enemy) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.2, r, 40), new THREE.MeshBasicMaterial({ color: enemy ? '#ff3020' : '#ffb020', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.copy(p).add(new V3(0, 0.07, 0)); scene.add(m); warns.push({ m, until });
}
const isEnemyOfPlayer = a => G.player && a.team !== G.player.team;

// ---------------- mortier: 3 inslagen ----------------
function mortarAt(owner, pts) {
  pts.forEach((p, i) => {
    const at = G.time + 1.6 + i * 0.55, g = ground(p.x, p.z);
    warn(g, 5, at, isEnemyOfPlayer(owner));
    G.timers.push({ at: at - 0.5, fn: () => sfx('whiz', g) });
    G.timers.push({ at, fn: () => explode(g.clone().add(new V3(0, 0.3, 0)), owner, 5.2, 180, 'mortar', 1.2) });
  });
}
// ---------------- napalm: straaljager legt een strook vuur ----------------
function napalmLine(owner, a, b) {
  const dir = b.clone().sub(a); dir.y = 0; if (dir.lengthSq() < 0.01) dir.set(1, 0, 0); dir.normalize();
  const len = 22, start = a.clone();
  const at = G.time + 1.6, enemy = isEnemyOfPlayer(owner);
  for (let i = 0; i <= 7; i++) warn(ground(start.x + dir.x * len * i / 7, start.z + dir.z * len * i / 7), 2.4, at + i * 0.06, enemy);
  sfx('jet'); spawnJet(start, dir, at);
  for (let i = 0; i <= 7; i++) G.timers.push({ at: at + i * 0.06, fn: () => {
    const g = ground(start.x + dir.x * len * i / 7, start.z + dir.z * len * i / 7); fireZone(g, owner, 2.4, 7);
    if (i % 3 === 0) explode(g.clone().add(new V3(0, 0.4, 0)), owner, 3, 60, 'napalm', 0.8);
  } });
}
function spawnJet(start, dir, at) {
  const g = new THREE.Group(), m = mat('#4b525c');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 6), m); g.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 1.8), m); wing.position.z = 0.4; g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 1.2), m); tail.position.set(0, 0.7, 2.4); g.add(tail);
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffb040', toneMapped: false })); fl.position.z = 3.2; g.add(fl);
  scene.add(g); jets.push({ g, start: start.clone().addScaledVector(dir, -70), dir: dir.clone(), t0: at - 1.1, life: 2.6 });
  g.lookAt(g.position.clone().sub(dir));
}
function fireZone(p, owner, r, life) {
  const f = { p: p.clone(), owner, r, until: G.time + life, tick: 0, sprites: [] };
  for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEXS.puff, color: pick(['#ff9a2a', '#ffcf5a', '#ff5a1a']), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    s.userData.o = new V3(rand(-r, r) * 0.7, 0, rand(-r, r) * 0.7); scene.add(s); f.sprites.push(s); }
  fires.push(f); sfx('burn', p);
}
// ---------------- eenheden (acteurs die beschoten kunnen worden) ----------------
function makeUnit(owner, kind, pos, o) {
  const d = Object.assign({ isDrone: true, unit: kind, label: STREAK_NAMES[kind] || kind, name: owner.name, owner, team: owner.team, pos: pos.clone(), vel: new V3(), height: 0.5, hp: 200, alive: true,
    yaw: owner.yaw || 0, pitch: 0, kills: 0, deaths: 0, score: 0, respawnAt: Infinity, next: 0, target: null, sense: 0, lastShot: -9, wkey: kind, perks: hasPerk(owner, 'spook') ? ['spook'] : [] }, o);
  d.die = () => { if (d.dead) return; d.dead = true; d.alive = false; scene.remove(d.mesh); explode(d.pos.clone().add(new V3(0, 0.4, 0)), d.owner, kind === 'rcxd' ? 4.5 : 2.5, kind === 'rcxd' ? 200 : 40, kind, kind === 'heli' ? 1.6 : 0.8);
    if (G.ctrl && G.ctrl.unit === d) endCtrl(); };
  units.push(d); G.actors.push(d); return d;
}
function removeUnit(d) { d.alive = false; d.dead = true; scene.remove(d.mesh); const i = G.actors.indexOf(d); if (i >= 0) G.actors.splice(i, 1); const j = units.indexOf(d); if (j >= 0) units.splice(j, 1); }
function seek(d, from, range) {
  d.sense -= 1 / 60; if (d.sense > 0 && d.target && d.target.alive) return d.target; d.sense = 0.2; d.target = null; let bd = range;
  for (const e of G.actors) { if (!enemyOf(d, e) || (e.isDrone && e.unit === 'rcxd')) continue; const h = new V3(e.pos.x, e.pos.y + (e.isDrone ? 0.3 : 1.2), e.pos.z), dd = h.distanceTo(from); if (dd < bd && G.world.los(from, h)) { bd = dd; d.target = e; } }
  return d.target;
}
function unitFire(d, from, wkey, spread, rate) {
  const t = d.target, h = new V3(t.pos.x, t.pos.y + (t.isDrone ? 0.3 : 1.1), t.pos.z), v = h.clone().sub(from).normalize();
  if (G.time < d.next) return v; d.next = G.time + rate;
  const a = rand(0, 6.3), r = Math.sqrt(Math.random()) * Math.tan(spread * D), right = new V3(-v.z, 0, v.x).normalize(), up = new V3().crossVectors(right, v);
  const dir = v.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
  const m = from.clone().addScaledVector(v, 0.5); fireBullet(d, from, dir, wkey, m, true); muzzleFlash(m, 0.45); shot(WEAPONS[wkey].snd || WEAPONS.drone.snd, from); d.lastShot = G.time;
  return v;
}
function spawnTurret(owner) {
  const f = new V3(-Math.sin(owner.yaw), 0, -Math.cos(owner.yaw)); let p = owner.pos.clone().addScaledVector(f, 1.4);
  if (!G.world.clearAt(p.x, owner.pos.y + 0.3, owner.pos.y + 1.4, p.z, 0.35)) p = owner.pos.clone();
  p.y = G.world.groundAt(p.x, p.z, 0.3, owner.pos.y + 0.6); if (p.y < -40) p.y = owner.pos.y;
  const g = new THREE.Group(), m = mat('#3a3f45'), acc = mat('#000', TEAMS[owner.team].accent, 2.5);
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.05), m); const a = i * 2.1; l.position.set(Math.sin(a) * 0.25, 0.33, Math.cos(a) * 0.25); l.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); g.add(l); }
  const head = new THREE.Group(); head.position.y = 0.8; g.add(head);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.5), m); head.add(box);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), m); bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.02, -0.5); head.add(bar);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.02), acc); eye.position.set(0, 0.06, -0.26); head.add(eye);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.04), m); shield.position.set(0, 0.05, -0.3); head.add(shield);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.copy(p); scene.add(g);
  const d = makeUnit(owner, 'turret', p, { mesh: g, head, hp: 300, height: 1.0, until: G.time + 75, wkey: 'turret' });
  d.update = dt => {
    const c = d.pos.clone().add(new V3(0, 0.85, 0)), t = seek(d, c, 42);
    if (t && t.alive) { const v = unitFire(d, c, 'turret', 2.6, 0.11); const y = Math.atan2(-v.x, -v.z); d.yaw += clamp(angDiff(d.yaw, y), -dt * 4, dt * 4); }
    else d.yaw += dt * 0.7;
    head.rotation.y = d.yaw;
  };
  sfx('pin', p);
}
function spawnHeli(owner) {
  const C = center(), R = mapSize() * 0.28, y = ground(C.x, C.z).y + 17;
  const g = new THREE.Group(), m = mat('#3c4434'), glass = mat('#10202a', '#2a5a7a', 0.4);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 3.2), m); g.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1), glass); nose.position.set(0, -0.05, -1.9); g.add(nose);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 3.4), m); tail.position.set(0, 0.25, 3.1); g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.6), m); fin.position.set(0, 0.7, 4.6); g.add(fin);
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.06, 0.3), mat('#111')); rotor.position.y = 0.85; g.add(rotor);
  const rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2; g.add(rotor2);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), mat('#222')); gun.rotation.x = Math.PI / 2; gun.position.set(0, -0.7, -1.6); g.add(gun);
  const lt = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat('#000', TEAMS[owner.team].accent, 4)); lt.position.set(0, -0.6, 0); g.add(lt);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
  const d = makeUnit(owner, 'heli', new V3(C.x + R, y, C.z), { mesh: g, hp: 650, height: 1.4, until: G.time + 45, wkey: 'heli', ang: 0, rotors: [rotor, rotor2] });
  d.update = dt => {
    d.ang += dt * 0.16; const want = new V3(C.x + Math.cos(d.ang) * R, y + Math.sin(G.time * 0.5) * 0.8, C.z + Math.sin(d.ang) * R);
    d.pos.lerp(want, Math.min(1, dt * 1.5));
    for (const r of d.rotors) r.rotation.y += dt * 30;
    const c = d.pos.clone().add(new V3(0, -0.8, 0)), t = seek(d, c, 75);
    let yaw = Math.atan2(-(-Math.sin(d.ang)), -(Math.cos(d.ang)));
    if (t && t.alive) { const v = unitFire(d, c, 'heli', 2.2, 0.09); yaw = Math.atan2(-v.x, -v.z); }
    d.yaw += clamp(angDiff(d.yaw, yaw), -dt * 2, dt * 2);
    g.position.copy(d.pos); g.rotation.set(0.12, d.yaw, Math.sin(G.time) * 0.05, 'YXZ');
    if (Math.random() < dt * 2) sfx('heli', d.pos);
  };
  sfx('jet');
}
function spawnRC(owner) {
  const f = new V3(-Math.sin(owner.yaw), 0, -Math.cos(owner.yaw)); const p = owner.pos.clone().addScaledVector(f, 1.2);
  const gy = G.world.groundAt(p.x, p.z, 0.25, owner.pos.y + 0.5); p.y = gy > -40 ? gy : owner.pos.y;
  if (!G.world.clearAt(p.x, p.y + 0.1, p.y + 0.4, p.z, 0.25)) p.copy(owner.pos);
  const g = new THREE.Group(), m = mat('#2b2f35'), acc = mat('#000', TEAMS[owner.team].accent, 3);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.56), m); body.position.y = 0.16; g.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.26), acc); top.position.set(0, 0.27, 0.04); g.add(top);
  const bomb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.18), mat('#6b6a55')); bomb.position.set(0, 0.26, -0.18); g.add(bomb);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.35, 4), m); ant.position.set(0.12, 0.4, 0.2); g.add(ant);
  const wheels = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10), mat('#111')); w.rotation.z = Math.PI / 2; w.position.set(x * 0.2, 0.08, z * 0.19); g.add(w); wheels.push(w); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.copy(p); scene.add(g);
  const d = makeUnit(owner, 'rcxd', p, { mesh: g, hp: 45, height: 0.35, until: G.time + 22, wkey: 'rcxd', speed: 0, wheels });
  d.update = () => {};
  return d;
}

// ---------------- zelf besturen ----------------
export function endCtrl() {
  const c = G.ctrl; if (!c) return; G.ctrl = null; c.cleanup && c.cleanup(); hideMarks();
  document.body.classList.remove('ctrl', 'ctrl-cross'); const el = document.getElementById('ctrlHud'); if (el) el.style.display = 'none';
  if (c.owner && c.owner.alive) { c.owner.revive && c.owner.revive(); }
}
function ctrlHud(title, help, cross) {
  document.body.classList.add('ctrl'); document.body.classList.toggle('ctrl-cross', !!cross);
  const el = document.getElementById('ctrlHud'); if (!el) return; el.style.display = 'block';
  el.querySelector('b').textContent = title; el.querySelector('span').textContent = help;
}
const padName = k => (I.mode === 'pad' ? ({ fire: 'R2', swap: '△', ads: 'L2' })[k] : I.mode === 'touch' ? ({ fire: 'VUUR', swap: 'WISSEL', ads: 'RICHT' })[k] : ({ fire: 'klik', swap: 'E', ads: 'rechtermuis' })[k]);
// rode markeringen boven vijanden zodat je ze van bovenaf ziet
const tmarks = []; let tmTex = null;
function markTex() {
  if (tmTex) return tmTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#ff2a2a'; x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(32, 60); x.lineTo(6, 14); x.lineTo(58, 14); x.closePath(); x.fill(); x.stroke();
  return tmTex = new THREE.CanvasTexture(c);
}
function hideMarks() { for (const m of tmarks) m.visible = false; }
function thermal(owner) {
  let n = 0; const cp = G.cam.position;
  for (const e of G.actors) if (e.alive && e.team !== owner.team && !(e.isDrone && e.unit === 'rcxd') && !hasPerk(e, 'spook')) {
    e.pingUntil = G.time + 0.2;
    let m = tmarks[n]; if (!m) { m = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex(), depthTest: false, transparent: true, toneMapped: false })); m.renderOrder = 30; scene.add(m); tmarks.push(m); }
    m.visible = true; m.position.set(e.pos.x, e.pos.y + (e.isDrone ? 1.2 : 2.6), e.pos.z); m.scale.setScalar(Math.max(0.6, m.position.distanceTo(cp) * 0.04)); n++;
  }
  for (let i = n; i < tmarks.length; i++) tmarks[i].visible = false;
}

// tactische kaart van bovenaf (mortier en napalm)
function mapCtrl(owner, kind, refund) {
  const C = center(), S = mapSize(), H = S * 0.95 + 10;
  const cur = new V3(owner.pos.x, 0, owner.pos.z), pts = [];
  const cursor = new THREE.Mesh(new THREE.RingGeometry(kind === 'mortar' ? 4.6 : 2.1, kind === 'mortar' ? 5.2 : 2.5, 40), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
  cursor.rotation.x = -Math.PI / 2; cursor.renderOrder = 20; scene.add(cursor);
  const marks = [], line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthTest: false }));
  line.rotation.x = -Math.PI / 2; line.renderOrder = 19; line.visible = false; scene.add(line);
  let prevFire = true, prevSwap = true;
  ctrlHud(kind === 'mortar' ? 'MORTIER' : 'NAPALM', kind === 'mortar' ? `Beweeg het doel en druk op ${padName('fire')} om 3 inslagen te kiezen · ${padName('swap')} = annuleren` : `Kies het begin van de vuurstrook (${padName('fire')}), daarna de richting (${padName('fire')}) · ${padName('swap')} = annuleren`);
  G.ctrl = { owner, kind, cleanup: () => { scene.remove(cursor); scene.remove(line); for (const m of marks) scene.remove(m); },
    update(dt) {
      const b = G.world.bounds, sp = 24;
      cur.x = clamp(cur.x + (I.move.x * sp * dt) + I.lookX * 14, b.x0, b.x1); cur.z = clamp(cur.z - (I.move.y * sp * dt) + I.lookY * 14, b.z0, b.z1);
      const g = ground(cur.x, cur.z); cursor.position.set(cur.x, g.y + 0.12, cur.z);
      const cam = G.cam; cam.position.set(C.x, H, C.z + 0.01); cam.rotation.set(-Math.PI / 2, 0, 0, 'YXZ'); cam.fov = 55; cam.updateProjectionMatrix();
      thermal(owner);
      if (kind === 'napalm' && pts.length === 1) { const a = pts[0], d = g.clone().sub(a); d.y = 0; if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize(); const mid = a.clone().addScaledVector(d, 11);
        line.visible = true; line.position.set(mid.x, a.y + 0.1, mid.z); line.scale.set(4.8, 22, 1); line.rotation.set(-Math.PI / 2, 0, Math.atan2(d.x, d.z)); }
      const fire = I.fire && !prevFire; prevFire = I.fire; const sw = I.swap && !prevSwap; prevSwap = !!I.swap;
      if (sw) { refund(); endCtrl(); return; }
      if (fire) {
        sfx('ui'); pts.push(g.clone());
        const mk = cursor.clone(); mk.material = cursor.material.clone(); mk.material.color.set('#ff5030'); scene.add(mk); marks.push(mk);
        if (kind === 'mortar' && pts.length >= 3) { mortarAt(owner, pts); G.onStreakUsed && G.onStreakUsed(owner, 'Mortier'); endCtrl(); }
        else if (kind === 'napalm' && pts.length >= 2) { napalmLine(owner, pts[0], pts[1]); G.onStreakUsed && G.onStreakUsed(owner, 'Napalm'); endCtrl(); }
      }
    } };
}
// autobom: rij zelf, ontploft op de vuurknop
function rcCtrl(owner) {
  const d = spawnRC(owner); let prevFire = true, yaw = owner.yaw;
  ctrlHud('AUTOBOM', `Rij met de linkerstick / WASD · ${padName('fire')} = ontploffen`, false);
  G.ctrl = { owner, kind: 'rcxd', unit: d, cleanup: () => { if (d.alive) d.die(); removeUnit(d); },
    update(dt) {
      if (!d.alive) { endCtrl(); return; }
      const w = G.world; yaw -= (I.move.x * 2.6 * dt) + I.lookX * 0.8; d.yaw = yaw;
      const want = I.move.y * 9.5; d.speed = lerp(d.speed, want, Math.min(1, dt * 4));
      const f = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)); d.pos.addScaledVector(f, d.speed * dt);
      w.collide(d.pos, 0.28, d.pos.y, 0.4, 0.3); const b = w.bounds; d.pos.x = clamp(d.pos.x, b.x0, b.x1); d.pos.z = clamp(d.pos.z, b.z0, b.z1);
      const gy = w.groundAt(d.pos.x, d.pos.z, 0.2, d.pos.y + 0.45); if (gy > -40) { if (gy < d.pos.y - 0.05) d.pos.y = Math.max(gy, d.pos.y - dt * 9); else d.pos.y = gy; }
      d.mesh.position.copy(d.pos); d.mesh.rotation.y = yaw; for (const wh of d.wheels) wh.rotation.x += d.speed * dt * 10;
      const cam = G.cam, back = d.pos.clone().addScaledVector(f, -2.3).add(new V3(0, 1.15, 0));
      if (!w.los(d.pos.clone().add(new V3(0, 0.4, 0)), back)) back.copy(d.pos).addScaledVector(f, -0.6).add(new V3(0, 0.7, 0));
      cam.position.lerp(back, Math.min(1, dt * 10)); cam.lookAt(d.pos.x + f.x * 2, d.pos.y + 0.3, d.pos.z + f.z * 2); cam.fov = 70; cam.updateProjectionMatrix();
      if (Math.random() < dt * 8) sfx('step', d.pos);
      const fire = I.fire && !prevFire; prevFire = I.fire;
      if (fire || G.time > d.until) { d.die(); removeUnit(d); endCtrl(); }
    } };
  G.onStreakUsed && G.onStreakUsed(owner, 'Autobom');
}
// bestuurbare raket van bovenaf
function missileCtrl(owner) {
  const C = center(), p = new V3(owner.pos.x * 0.4 + C.x * 0.6, ground(C.x, C.z).y + 78, owner.pos.z * 0.4 + C.z * 0.6 + 26);
  let yaw = 0, pitch = -1.15, speed = 15, prevFire = true; const t0 = G.time;
  ctrlHud('BESTUURBARE RAKET', `Stuur met de rechterstick / muis · ${padName('fire')} = boost`, true); sfx('jet');
  G.ctrl = { owner, kind: 'missile',
    update(dt) {
      yaw -= I.lookX * 0.9; pitch = clamp(pitch - I.lookY * 0.9, -1.55, -0.55);
      if (I.fire && !prevFire && speed < 30) { speed = 46; sfx('jet'); } prevFire = I.fire;
      const f = new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); const step = speed * dt;
      const h = G.world.ray(p, f, step + 0.3, false); let near = false;
      for (const e of G.actors) if (e.alive && e.team !== owner.team && !e.isDrone && e.pos.distanceTo(p) < 2.2) near = true;
      thermal(owner);
      if (h || near || G.time - t0 > 14 || p.y < -5) { const at = h ? h.point.clone().addScaledVector(h.normal, 0.3) : p.clone(); endCtrl(); explode(at, owner, 7.5, 260, 'missile', 2.2); return; }
      p.addScaledVector(f, step);
      if (Math.random() < 0.6) puff(p.clone().addScaledVector(f, -1.5), '#d0ccc4', 0.5, 0.8, 0.05);
      const cam = G.cam; cam.position.copy(p); cam.rotation.set(pitch, yaw, Math.sin(G.time * 9) * 0.004 * speed, 'YXZ'); cam.fov = 62; cam.updateProjectionMatrix();
    } };
  G.onStreakUsed && G.onStreakUsed(owner, 'Bestuurbare raket');
}
// hemelkanon: je zit 30 s in een vliegtuig boven de map
function gunshipCtrl(owner) {
  const C = center(), R = mapSize() * 0.42, H = ground(C.x, C.z).y + 58;
  let ang = Math.atan2(owner.pos.z - C.z, owner.pos.x - C.x), gy = 0, gp = 0, next = 0; const until = G.time + 30;
  ctrlHud('HEMELKANON', `Richt met de rechterstick / muis · ${padName('fire')} = schieten · ${padName('ads')} = inzoomen`, true); sfx('jet');
  G.ctrl = { owner, kind: 'gunship',
    update(dt) {
      ang += dt * 0.09; const cam = G.cam, pos = new V3(C.x + Math.cos(ang) * R, H, C.z + Math.sin(ang) * R);
      gy = clamp(gy - I.lookX * 0.7, -0.7, 0.7); gp = clamp(gp - I.lookY * 0.7, -0.5, 0.5);
      const to = C.clone().sub(pos), y0 = Math.atan2(-to.x, -to.z), p0 = Math.atan2(to.y, Math.hypot(to.x, to.z));
      const yaw = y0 + gy, pitch = clamp(p0 + gp, -1.5, -0.25);
      cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.fov = lerp(cam.fov, I.ads ? 18 : 40, Math.min(1, dt * 8)); cam.updateProjectionMatrix();
      thermal(owner);
      if (Math.random() < dt * 1.5) sfx('heli', pos);
      if (I.fire && G.time >= next) {
        next = G.time + 0.75; const f = new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        const h = G.world.ray(pos, f, 220, false); const at = h ? h.point.clone().addScaledVector(h.normal, 0.25) : pos.clone().addScaledVector(f, 120);
        shot(WEAPONS.rpk.snd, null); G.timers.push({ at: G.time + 0.45, fn: () => explode(at, owner, 4.2, 170, 'gunship', 1.1) });
      }
      document.getElementById('ctrlHud').querySelector('i').textContent = Math.ceil(until - G.time) + ' s';
      if (G.time > until) endCtrl();
    } };
  G.onStreakUsed && G.onStreakUsed(owner, 'Hemelkanon');
}

// ---------------- starten (speler of bot) ----------------
// geeft false terug als het nu niet kan (dan blijft de streak bewaard)
export function runStreak(a, key, point) {
  const player = a === G.player;
  if (player && G.ctrl) return false;
  const refund = () => { a.kit && a.kit.streaks.unshift(key); };
  const tgt = point || (G.world.hotspots && G.world.hotspots[0] ? G.world.hotspots[0].clone() : center());
  switch (key) {
    case 'mortar': if (player) mapCtrl(a, 'mortar', refund); else { mortarAt(a, [0, 1, 2].map(() => tgt.clone().add(new V3(rand(-5, 5), 0, rand(-5, 5))))); G.onStreakUsed && G.onStreakUsed(a, 'Mortier'); } return true;
    case 'napalm': if (player) mapCtrl(a, 'napalm', refund); else { const d = new V3(rand(-1, 1), 0, rand(-1, 1)).normalize(); napalmLine(a, tgt.clone().addScaledVector(d, -11), tgt.clone().addScaledVector(d, 11)); G.onStreakUsed && G.onStreakUsed(a, 'Napalm'); } return true;
    case 'rcxd': if (player) rcCtrl(a); else { mortarAt(a, [tgt]); } return true;
    case 'missile': if (player) missileCtrl(a); else { const g = ground(tgt.x, tgt.z); warn(g, 7, G.time + 2.4, isEnemyOfPlayer(a)); sfx('jet'); G.timers.push({ at: G.time + 2.4, fn: () => explode(g.clone().add(new V3(0, 0.4, 0)), a, 7.5, 260, 'missile', 2.2) }); G.onStreakUsed && G.onStreakUsed(a, 'Raket'); } return true;
    case 'gunship': if (player) gunshipCtrl(a); else { botGunship(a); G.onStreakUsed && G.onStreakUsed(a, 'Hemelkanon'); } return true;
    case 'turret': spawnTurret(a); G.onStreakUsed && G.onStreakUsed(a, 'Wachtgeschut'); return true;
    case 'heli': spawnHeli(a); G.onStreakUsed && G.onStreakUsed(a, 'Helikopter'); return true;
  }
  return false;
}
// bot met het hemelkanon: een reeks inslagen op vijanden die hij kent
function botGunship(a) {
  for (let i = 0; i < 8; i++) G.timers.push({ at: G.time + 1.5 + i * 1.6, fn: () => {
    const es = G.actors.filter(e => e.alive && e.team !== a.team && !e.isDrone && !hasPerk(e, 'spook')); if (!es.length) return;
    const e = pick(es), g = ground(e.pos.x + rand(-3, 3), e.pos.z + rand(-3, 3), e.pos.y + 8);
    warn(g, 4.2, G.time + 1.1, isEnemyOfPlayer(a)); G.timers.push({ at: G.time + 1.1, fn: () => explode(g.clone().add(new V3(0, 0.3, 0)), a, 4.2, 170, 'gunship', 1.1) });
  } });
}

// ---------------- per frame ----------------
export function updateStreaks(dt) {
  if (G.ctrl) { if (!G.ctrl.owner.alive) endCtrl(); else G.ctrl.update(dt); }
  for (const d of units.slice()) {
    if (!d.alive) { removeUnit(d); continue; }
    if (G.time > d.until && d.unit !== 'rcxd') { d.die(); removeUnit(d); continue; }
    d.update(dt);
  }
  for (let i = warns.length - 1; i >= 0; i--) { const w = warns[i], k = w.until - G.time; w.m.material.opacity = 0.45 + 0.4 * Math.abs(Math.sin(G.time * (k < 0.8 ? 14 : 6))); if (k <= 0) { scene.remove(w.m); w.m.geometry.dispose(); warns.splice(i, 1); } }
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i], left = f.until - G.time;
    for (const s of f.sprites) { const o = s.userData.o; s.position.set(f.p.x + o.x, f.p.y + 0.5 + Math.abs(Math.sin(G.time * 7 + o.x * 3)) * 0.6, f.p.z + o.z); s.scale.setScalar((1.3 + Math.sin(G.time * 11 + o.z) * 0.3) * Math.min(1, left)); }
    if ((f.tick -= dt) <= 0) { f.tick = 0.25;
      for (const a of G.actors) if (a.alive && !a.isDrone && (a.team !== f.owner.team || a === f.owner) && Math.hypot(a.pos.x - f.p.x, a.pos.z - f.p.z) < f.r && Math.abs(a.pos.y - f.p.y) < 1.6)
        applyDamage(a, (a === f.owner ? 6 : 13) * (hasPerk(a, 'explo') ? 0.5 : 1), f.owner, 'body', new V3(0, 1, 0), 'napalm');
    }
    if (left <= 0) { for (const s of f.sprites) { scene.remove(s); s.material.dispose(); } fires.splice(i, 1); }
  }
  for (let i = jets.length - 1; i >= 0; i--) { const j = jets[i], t = G.time - j.t0; if (t < 0) { j.g.visible = false; continue; } j.g.visible = true;
    j.g.position.copy(j.start).addScaledVector(j.dir, t * 70).setY(j.start.y + 24); if (t > j.life) { scene.remove(j.g); jets.splice(i, 1); } }
}
export function clearStreaks() {
  if (G.ctrl) endCtrl();
  for (const d of units.slice()) removeUnit(d);
  for (const w of warns) scene.remove(w.m); warns.length = 0;
  for (const f of fires) for (const s of f.sprites) scene.remove(s); fires.length = 0;
  for (const j of jets) scene.remove(j.g); jets.length = 0;
}
