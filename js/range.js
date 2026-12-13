// Oefenterrein: schietbaan met stilstaande en bewegende doelen, schadegetallen en tijd-tot-kill.
// Geen bots, oneindig munitie. Bij het wapenrek pas je je wapens en onderdelen aan zonder de baan te verlaten.
import * as THREE from 'three';
import { G, V3, SHIELD, PAD_NAMES } from './util.js';
import { I } from './input.js';
import { WEAPONS, buildGun } from './guns.js';
import { sfx } from './audio.js';

let X = null;
export function initRange(ctx) { X = ctx; }

const useKey = () => I.mode === 'pad' ? PAD_NAMES[G.settings.padMap.reload] : I.mode === 'touch' ? '⟳' : 'F';
const fmtT = t => t.toFixed(2).replace('.', ',') + ' s';
const ZN = { head: 'HOOFD', body: 'ROMP', leg: 'BEEN' };

// ---------- doelpop ----------
let dmat = null;
function dummyMesh() {
  if (!dmat) dmat = {
    body: new THREE.MeshStandardMaterial({ color: '#c98a4a', roughness: 0.8 }), dark: new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.7, metalness: 0.3 }),
    ring: new THREE.MeshBasicMaterial({ color: '#e8402a', toneMapped: false }), white: new THREE.MeshBasicMaterial({ color: '#fff4e0', toneMapped: false }),
  };
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; body.add(o); return o; };
  add(new THREE.BoxGeometry(0.5, 0.62, 0.26), dmat.body, 0, 1.3, 0);            // borst
  add(new THREE.BoxGeometry(0.44, 0.3, 0.24), dmat.body, 0, 0.88, 0);           // buik
  add(new THREE.SphereGeometry(0.15, 14, 10), dmat.body, 0, 1.68, 0);          // hoofd
  add(new THREE.BoxGeometry(0.1, 0.12, 0.1), dmat.body, 0, 1.56, 0);            // nek
  for (const x of [-0.12, 0.12]) add(new THREE.BoxGeometry(0.17, 0.74, 0.18), dmat.body, x, 0.37, 0); // benen
  for (const x of [-0.33, 0.33]) add(new THREE.BoxGeometry(0.13, 0.56, 0.14), dmat.body, x, 1.24, 0); // armen
  const r1 = add(new THREE.RingGeometry(0.12, 0.16, 28), dmat.ring, 0, 1.32, 0.131), r2 = add(new THREE.CircleGeometry(0.05, 20), dmat.ring, 0, 1.32, 0.132);
  r1.castShadow = r2.castShadow = false;
  add(new THREE.CylinderGeometry(0.3, 0.34, 0.08, 16), dmat.dark, 0, 0.04, 0);
  // schildbalk boven het hoofd
  const bar = new THREE.Group(); bar.position.y = 2.05; g.add(bar);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.09), new THREE.MeshBasicMaterial({ color: '#10161e', transparent: true, opacity: 0.75, depthWrite: false })); bar.add(bg);
  const hp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.035), new THREE.MeshBasicMaterial({ color: '#59e38a', toneMapped: false })); hp.position.set(0, -0.02, 0.001); bar.add(hp);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.03), new THREE.MeshBasicMaterial({ color: '#4fc8ff', toneMapped: false })); sh.position.set(0, 0.022, 0.001); bar.add(sh);
  g.userData = { body, bar, hp, sh };
  return g;
}
class Dummy {
  constructor(x, z, o = {}) {
    this.home = new V3(x, 0, z); this.pos = this.home.clone(); this.vel = new V3(); this.team = 1; this.height = 1.8; this.yaw = 0;
    this.isDummy = true; this.name = o.name || 'Doel'; this.kills = this.deaths = this.score = 0; this.respawnAt = 1e9;
    this.amp = o.amp || 0; this.speed = o.speed || 0; this.ph = o.ph || 0; this.label = o.label || '';
    this.mesh = dummyMesh(); this.mesh.position.copy(this.pos); G.scene.add(this.mesh); this.reset();
  }
  reset() { this.alive = true; this.hp = 100; this.shield = G.match && G.match.shieldOn === false ? 0 : SHIELD; this._tot = this.hp + this.shield; this.t0 = -1; this.hits = 0; this.heads = 0; this.fall = 0; this.downT = 0; this.flash = 0; }
  zones(out) {
    const p = this.pos;
    out.push([new V3(p.x, p.y + 1.68, p.z), 0.15, 'head'], [new V3(p.x, p.y + 1.32, p.z), 0.27, 'body'], [new V3(p.x, p.y + 0.95, p.z), 0.24, 'body'],
      [new V3(p.x - 0.12, p.y + 0.45, p.z), 0.16, 'leg'], [new V3(p.x + 0.12, p.y + 0.45, p.z), 0.16, 'leg']);
    return out;
  }
  onHurt(dmg, attacker, dir, zone) {
    const tot = Math.max(0, this.hp) + this.shield, dealt = this._tot - tot; this._tot = tot;
    if (this.t0 < 0) this.t0 = G.time; this.hits++; if (zone === 'head') this.heads++; this.flash = 0.12;
    addNumber(this, dealt, zone);
  }
  die(killer, wkey, head) {
    this.alive = false; this.downT = G.time; this.deaths++;
    const M = G.match, P = X.player, ttk = this.t0 >= 0 ? G.time - this.t0 : 0, d = Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
    M.last = { w: killer === P ? P.W.name : wkey, d: Math.round(d), ttk, hits: this.hits, heads: this.heads, label: this.label };
    M.hist.unshift(M.last); M.hist.length = Math.min(M.hist.length, 4); M.kills++;
    sfx('kill');
  }
  update(dt) {
    const u = this.mesh.userData;
    if (this.amp) { const x = this.home.x + Math.sin(G.time * this.speed + this.ph) * this.amp; this.vel.x = (x - this.pos.x) / Math.max(dt, 1e-4); this.pos.x = x; this.mesh.position.x = x; }
    if (!this.alive) { this.fall = Math.min(1, this.fall + dt * 5); if (G.time - this.downT > 1.6) { this.reset(); sfx('ui'); } }
    else this.fall = Math.max(0, this.fall - dt * 6);
    u.body.rotation.x = -this.fall * 1.45;
    this.flash = Math.max(0, this.flash - dt); u.body.children[0].scale.setScalar(this.flash > 0 ? 1.06 : 1);
    const hpK = Math.max(0, this.hp) / 100, shK = this.shield / SHIELD;
    u.hp.scale.x = Math.max(0.001, hpK); u.hp.position.x = -0.3 * (1 - hpK); u.sh.scale.x = Math.max(0.001, shK); u.sh.position.x = -0.3 * (1 - shK); u.sh.visible = this.shield > 0;
    u.bar.visible = this.alive; u.bar.quaternion.copy(G.cam.quaternion);
  }
  remove() { G.scene.remove(this.mesh); }
}

// ---------- schadegetallen ----------
let nums = [], numBox = null;
function addNumber(t, dmg, zone) {
  if (dmg <= 0) return;
  const last = nums[nums.length - 1];
  if (last && last.t === t && G.time - last.born < 0.03) { last.v += dmg; last.head = last.head || zone === 'head'; last.el.textContent = Math.round(last.v); last.el.className = 'dnum' + (last.head ? ' head' : ''); return; }
  if (!numBox) { numBox = document.createElement('div'); numBox.id = 'dnums'; document.getElementById('hud').appendChild(numBox); }
  const el = document.createElement('div'); el.className = 'dnum' + (zone === 'head' ? ' head' : ''); el.textContent = Math.round(dmg); numBox.appendChild(el);
  nums.push({ t, v: dmg, el, born: G.time, head: zone === 'head', y: zone === 'head' ? 1.9 : zone === 'leg' ? 0.8 : 1.4, dx: (Math.random() - 0.5) * 0.5 });
}
const pv = new V3();
function updateNumbers() {
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i], k = G.time - n.born;
    if (k > 0.9) { n.el.remove(); nums.splice(i, 1); continue; }
    pv.set(n.t.pos.x + n.dx, n.t.pos.y + n.y + k * 0.7, n.t.pos.z).project(G.cam);
    if (pv.z > 1) { n.el.style.display = 'none'; continue; }
    n.el.style.display = 'block'; n.el.style.opacity = String(Math.min(1, (0.9 - k) * 4));
    n.el.style.transform = `translate(${(pv.x + 1) / 2 * innerWidth}px,${(1 - pv.y) / 2 * innerHeight}px) translate(-50%,-50%) scale(${k < 0.08 ? 1.35 : 1})`;
  }
}
function clearNumbers() { for (const n of nums) n.el.remove(); nums = []; }

// ---------- de modus ----------
let dummies = [], deco = [];
export function clearRange() { for (const d of dummies) d.remove(); dummies = []; for (const o of deco) G.scene.remove(o); deco = []; clearNumbers(); }
export const range = {
  name: 'Oefenterrein', short: 'OEFEN', hidden: true, desc: 'Schiet op doelen op 10 tot 75 meter en test je wapens en onderdelen.',
  noStreaks: true, noBots: true, applyOnResume: true,
  setup(M) {
    clearRange(); M.time = 1e9; M.limit = 1; M.hist = []; M.last = null; M.kills = 0; M.hold = 0; M.shieldOn = M.shieldOn !== false;
    const add = (x, z, o) => { const d = new Dummy(x, z, o); dummies.push(d); G.actors.push(d); return d; };
    add(-18, -10, { label: '10 m' }); add(-12, -25, { label: '25 m' }); add(-6, -50, { label: '50 m' }); add(0, -75, { label: '75 m' });
    add(-15, -10, { label: '10 m' }); add(-3, -50, { label: '50 m' });
    add(15, -15, { amp: 6, speed: 1.15, label: '15 m bewegend' }); add(15, -35, { amp: 7, speed: 0.95, ph: 1.7, label: '35 m bewegend' });
    add(18, -5, { label: '5 m' }); add(21, -6, { label: '6 m' }); add(24, -5, { label: '5 m' });
    // wapens op het rek (alleen om naar te kijken)
    const keys = ['m4', 'ak', 'mp5', 'vector', 'sks', 'm870'];
    keys.forEach((k, i) => { const g = buildGun(k, true); g.scale.setScalar(1.6); g.rotation.set(0, Math.PI / 2, Math.PI / 2); g.position.set(-10.2 + i * 0.95, 1.7, 8.0); G.scene.add(g); deco.push(g); });
  },
  sub: () => 'Schiet op de doelen · pas je wapen aan bij het wapenrek',
  onKill() {}, check() {},
  clock: () => 0,
  update(dt) {
    const M = G.match, P = X.player, W = G.world;
    for (const d of dummies) d.update(dt);
    updateNumbers();
    if (!P.alive) return;
    // oneindig munitie
    for (const s of P.slots) if (s.reserve < s.W.mag * 3) s.reserve = s.W.mag * 6;
    const near = p => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 2.3 && Math.abs(P.pos.y - p.y) < 1.5;
    const rack = near(W.range.rack), btn = near(W.range.shieldBtn);
    P.noReload = rack || btn; M.at = rack ? 'rack' : btn ? 'btn' : null;
    if (M.at && I.use) { if (M.hold >= 0) M.hold += dt; if (M.hold > 0.3) { M.hold = -1;
      if (M.at === 'rack') X.openLoadout();
      else { M.shieldOn = !M.shieldOn; for (const d of dummies) if (d.alive) { d.shield = M.shieldOn ? SHIELD : 0; d._tot = Math.max(0, d.hp) + d.shield; } sfx('swap'); X.banner(M.shieldOn ? 'DOELEN MET SCHILD' : 'DOELEN ZONDER SCHILD', M.shieldOn ? '100 HP + 50 schild, net als spelers' : 'Alleen 100 HP'); } } }
    else if (!I.use) M.hold = 0;
  },
  hud(M) {
    const P = X.player, W = P.W;
    let s = `<b>OEFENTERREIN</b>${W.name} · doelen ${M.shieldOn ? 'met' : 'zonder'} schild`;
    if (M.last) { const L = M.last; s += `<div class="rng">Laatste: <em>${L.label}</em> · ${L.d} m · <em>${L.hits}</em> ${L.hits === 1 ? 'treffer' : 'treffers'}${L.heads ? ` (${L.heads} hoofd)` : ''} · ${L.hits === 1 ? '<em>in één schot</em>' : `tijd tot kill <em>${fmtT(L.ttk)}</em>`}</div>`; }
    if (M.at === 'rack') s += `<div class="hint3 big">Houd ${useKey()} ingedrukt: wapens en onderdelen</div>`;
    else if (M.at === 'btn') s += `<div class="hint3 big">Houd ${useKey()} ingedrukt: schild op doelen ${M.shieldOn ? 'uit' : 'aan'}</div>`;
    return s;
  },
  minimap: () => G.world.range ? [{ p: G.world.range.rack, r: 1, c: '#ffd24a', t: '⚙' }, { p: G.world.range.shieldBtn, r: 1, c: '#4fc8ff', t: '⛨' }] : [],
};
