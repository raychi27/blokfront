// Spelmodi: Team Deathmatch, Gun Game, Hardpoint en Search & Destroy.
// Elke modus regelt zijn eigen score, doelen in de wereld, HUD-tekst en wat de bots moeten doen.
import * as THREE from 'three';
import { G, V3, rand, pick } from './util.js';
import { sfx } from './audio.js';
import { WEAPONS, PRIMARIES, SECONDARIES } from './guns.js';
import { explode } from './abilities.js';

let X = null;              // koppeling naar game.js (speler, banner, popup, einde wedstrijd, ...)
export function initModes(ctx) { X = ctx; }

const near = (a, p, r, dy = 2.2) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < r && Math.abs(a.pos.y - p.y) < dy;
const alive = t => G.actors.filter(a => a.alive && !a.isDrone && (t === undefined || a.team === t));
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---------- markeringen in de wereld (ring op de grond + lichtzuil) ----------
let marks = [];
function marker(p, r, color, label) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.05; g.add(fill);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 15; g.add(beam);
  g.position.copy(p); G.scene.add(g);
  const el = document.createElement('div'); el.className = 'wmark'; el.innerHTML = `<b>${label}</b><span></span>`; $marks().appendChild(el);
  const m = { g, ring, fill, beam, el, p: p.clone(), color, set(c) { ring.material.color.set(c); fill.material.color.set(c); beam.material.color.set(c); this.el.style.setProperty('--c', '#' + new THREE.Color(c).getHexString()); } };
  m.set(color); marks.push(m); return m;
}
function $marks() { return document.getElementById('wmarks'); }
export function clearMarks() { for (const m of marks) { G.scene.remove(m.g); m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); m.el.remove(); } marks = []; }
// schermpositie van markeringen bijwerken
const pv = new V3();
export function updateMarks(cam) {
  for (const m of marks) {
    if (!m.g.visible) { m.el.style.display = 'none'; continue; }
    pv.set(m.p.x, m.p.y + 2.2, m.p.z).project(cam);
    let x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight;
    if (pv.z > 1) { x = innerWidth - x; y = innerHeight - 40; }
    x = Math.min(innerWidth - 40, Math.max(40, x)); y = Math.min(innerHeight - 60, Math.max(70, y));
    m.el.style.display = 'block'; m.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    m.el.querySelector('span').textContent = Math.round(cam.position.distanceTo(m.p)) + 'm';
  }
}

// ======================= TEAM DEATHMATCH =======================
const tdm = {
  name: 'Team Deathmatch', short: 'TDM', desc: 'Twee teams, eerste team met 40 kills wint.',
  setup(M) { M.limit = 40; M.time = 10 * 60; },
  sub: M => `Eerste team met ${M.limit} kills wint`,
  onKill(killer, victim) { if (killer && killer !== victim && killer.team !== victim.team) G.match.score[killer.team]++; },
  check(M) { if (M.score[0] >= M.limit || M.score[1] >= M.limit) X.endMatch(); },
  hud: () => '',
};

// ======================= GUN GAME =======================
// elke 2 kills een nieuw wapen; wie als eerste door de hele rij is, wint (in teams van 4)
export function ggLadder() {
  const all = [...PRIMARIES, ...SECONDARIES].filter(k => WEAPONS[k] && !WEAPONS[k].hidden);
  const order = ['mp5', 'm4', 'ak'], rest = all.filter(k => !order.includes(k) && k !== 'pistol');
  const list = [...order.filter(k => all.includes(k)), ...rest]; if (all.includes('pistol')) list.push('pistol');
  return list;
}
const GG_KILLS = 2;
const gg = {
  name: 'Gun Game', short: 'GG', desc: 'Elke 2 kills krijg je een nieuw wapen. Wie als eerste het laatste wapen haalt, wint.',
  noLethal: true, noStreaks: true,
  setup(M) { M.ladder = ggLadder(); M.limit = M.ladder.length; M.time = 10 * 60; for (const a of G.actors) { a.gg = 0; a.ggK = 0; } },
  sub: M => `${M.ladder.length} wapens · ${GG_KILLS} kills per wapen`,
  weapon: a => G.match.ladder[Math.min(a.gg || 0, G.match.ladder.length - 1)],
  onKill(killer, victim) {
    const M = G.match;
    if (!killer || killer === victim || killer.team === victim.team || killer.isDrone) return;
    killer.ggK = (killer.ggK || 0) + 1;
    if (killer.ggK >= GG_KILLS) {
      killer.ggK = 0; killer.gg = (killer.gg || 0) + 1;
      if (killer.gg >= M.ladder.length) { M.winner = killer; M.score[killer.team] = M.limit; X.endMatch(killer.team, `${killer.name} wint Gun Game`); return; }
      const k = M.ladder[killer.gg];
      if (killer === X.player) { X.player.setLoadout(k); X.banner(`WAPEN ${killer.gg + 1}/${M.ladder.length}`, WEAPONS[k].name); sfx('streak'); }
      else if (killer.setWeapon) { killer.setWeapon(k); killer.reloadT = -1; }
      if (killer.gg === M.ladder.length - 1) X.addFeedText(`${killer.name} zit op het laatste wapen!`);
    }
    for (const t of [0, 1]) M.score[t] = Math.max(0, ...G.actors.filter(a => a.team === t && !a.isDrone).map(a => a.gg || 0));
  },
  check() {},
  hud(M) { const p = X.player, k = M.ladder[Math.min(p.gg || 0, M.ladder.length - 1)]; return `<b>WAPEN ${(p.gg || 0) + 1}/${M.ladder.length}</b> ${WEAPONS[k].name} · nog ${GG_KILLS - (p.ggK || 0)} kill${GG_KILLS - (p.ggK || 0) === 1 ? '' : 's'}`; },
  boardExtra: a => `${(a.gg || 0) + 1}`,
};

// ======================= HARDPOINT =======================
const HP_TIME = 60;
const hardpoint = {
  name: 'Hardpoint', short: 'HP', desc: 'Houd de zone vast. Elke seconde in de zone is een punt. De zone verplaatst elke minuut.',
  setup(M) { M.limit = 150; M.time = 10 * 60; M.zi = 0; M.zt = HP_TIME; M.acc = 0; M.owner = -1; M.zones = G.world.points.hp.map(([x, z, y, r]) => ({ p: new V3(x, y, z), r }));
    M.mark = marker(M.zones[0].p, M.zones[0].r, '#ffffff', 'ZONE'); },
  sub: M => `Eerste team met ${M.limit} punten wint`,
  onKill(killer, victim) { if (killer && killer !== victim && killer.team !== victim.team && near(victim, G.match.zones[G.match.zi].p, G.match.zones[G.match.zi].r + 3)) { killer.score += 25; } },
  update(dt) {
    const M = G.match, Z = M.zones[M.zi];
    M.zt -= dt; if (M.zt <= 0) { M.zi = (M.zi + 1) % M.zones.length; M.zt = HP_TIME; const z = M.zones[M.zi]; M.mark.p.copy(z.p); M.mark.g.position.copy(z.p); M.mark.ring.geometry.dispose(); M.mark.ring.geometry = new THREE.RingGeometry(z.r - 0.18, z.r, 48); M.mark.fill.geometry.dispose(); M.mark.fill.geometry = new THREE.CircleGeometry(z.r, 48); X.banner('ZONE VERPLAATST', 'Volg de markering'); sfx('ready'); }
    const inn = [0, 0]; for (const a of alive()) if (near(a, Z.p, Z.r)) inn[a.team]++;
    M.owner = inn[0] && inn[1] ? 2 : inn[0] ? 0 : inn[1] ? 1 : -1; M.inn = inn;
    M.mark.set(M.owner === 2 ? '#ffd24a' : M.owner === 0 ? '#4fc8ff' : M.owner === 1 ? '#ff6a3d' : '#ffffff');
    M.acc += dt; if (M.acc >= 1) { M.acc -= 1; if (M.owner === 0 || M.owner === 1) { M.score[M.owner]++; for (const a of alive(M.owner)) if (near(a, Z.p, Z.r)) a.score += 10; } }
  },
  check(M) { if (M.score[0] >= M.limit || M.score[1] >= M.limit) X.endMatch(); },
  hud(M) { const me = X.player.team, s = M.owner === 2 ? 'BETWIST' : M.owner === me ? 'JULLIE HOUDEN DE ZONE' : M.owner === 1 - me ? 'VIJAND IN DE ZONE' : 'NIEMAND IN DE ZONE';
    return `<b>ZONE ${M.zi + 1}</b> ${s} · verplaatst over ${fmt(M.zt)}`; },
  botGoal(b) {
    const M = G.match, Z = M.zones[M.zi]; if (b.objRoll === undefined) b.objRoll = Math.random();
    const w = b.st && b.st.hold ? 0.55 : b.st && b.st.follow ? 0.7 : 0.85;
    if (b.objRoll > w && M.zt > 15) return null;
    if (!b.objOff || b.objZi !== M.zi) { b.objZi = M.zi; const a = rand(0, 6.28), d = rand(0, Z.r * 0.65); b.objOff = new V3(Math.cos(a) * d, 0, Math.sin(a) * d); }
    return { pos: Z.p.clone().add(b.objOff), r: 1.2, crouch: Math.random() < 0.3, urgent: M.owner !== b.team && M.zt < 50 };
  },
  minimap: M => [{ p: M.zones[M.zi].p, r: M.zones[M.zi].r, c: M.owner === 2 ? '#ffd24a' : M.owner === 0 ? '#4fc8ff' : M.owner === 1 ? '#ff6a3d' : '#ffffff' }],
};

// ======================= SEARCH & DESTROY =======================
const SD = { rounds: 4, roundTime: 100, fuse: 30, plant: 3.5, defuse: 5, swapAfter: 3 };
const snd = {
  name: 'Search & Destroy', short: 'S&D', desc: 'Geen respawn. Aanvallers plaatsen de bom op A of B, verdedigers houden ze tegen of maken de bom onschadelijk.',
  noRespawn: true,
  setup(M) { M.limit = SD.rounds; M.time = 99 * 60; M.att = 0; M.round = 0; M.sites = Object.entries(G.world.points.sites).map(([n, [x, z, y]]) => ({ n, p: new V3(x, y, z) }));
    M.siteMarks = M.sites.map(s => marker(s.p, 2.6, '#ffd24a', s.n)); M.bombMesh = null; this.newRound(M, true); },
  sub: M => `Eerste team met ${SD.rounds} rondes wint · jullie ${M.att === X.player.team ? 'vallen aan' : 'verdedigen'}`,
  spawnTeam: t => (G.match.att === 0 ? t : 1 - t),
  newRound(M, first) {
    M.round++; M.rt = SD.roundTime; M.bomb = null; M.prog = 0; M.who = null; M.over = 0; M.target = pick(M.sites);
    if (!first && M.round === SD.swapAfter + 1) { M.att = 1 - M.att; X.banner('WISSEL', 'Teams wisselen van kant'); }
    if (M.bombMesh) { G.scene.remove(M.bombMesh); M.bombMesh = null; }
    for (const m of M.siteMarks) m.g.visible = true;
    if (!first) X.resetRound();
    X.banner(`RONDE ${M.round}`, M.att === X.player.team ? 'AANVAL: plaats de bom op A of B' : 'VERDEDIG A en B');
    for (const a of G.actors) { a.objRoll = Math.random(); a.objOff = null; }
  },
  endRound(M, win, why) {
    if (M.over) return; M.over = G.time + 4.5; M.score[win]++; M.lastWin = win;
    X.banner(win === X.player.team ? 'RONDE GEWONNEN' : 'RONDE VERLOREN', why); sfx(win === X.player.team ? 'win' : 'lose');
  },
  onKill(killer, victim) {
    if (killer && killer !== victim && killer.team !== victim.team) killer.score += 50;
    victim.respawnAt = Infinity;
  },
  update(dt) {
    const M = G.match, P = X.player;
    if (M.over) { if (G.time > M.over) { if (M.score[0] >= SD.rounds || M.score[1] >= SD.rounds) X.endMatch(); else this.newRound(M); } return; }
    const att = M.att, def = 1 - att;
    if (!M.bomb) {
      M.rt -= dt; if (M.rt <= 0) return this.endRound(M, def, 'Tijd is op');
      if (!alive(att).length) return this.endRound(M, def, 'Alle aanvallers uitgeschakeld');
      if (!alive(def).length) return this.endRound(M, att, 'Alle verdedigers uitgeschakeld');
      // bom plaatsen: speler houdt de knop vast, bots staan stil op de plek
      let planter = null, site = null;
      for (const a of alive(att)) for (const s of M.sites) if (near(a, s.p, 2.2)) {
        const want = a === P ? G.input.use : (!a.target && a.mode === 'obj');
        if (want && (!M.who || M.who === a)) { planter = a; site = s; }
      }
      P.noReload = P.alive && P.team === att && M.sites.some(s => near(P, s.p, 2.2));
      if (planter) { if (M.who !== planter) { M.who = planter; M.prog = 0; } M.prog += dt; if (planter === P && Math.random() < dt * 4) sfx('beep');
        if (M.prog >= SD.plant) this.plant(M, planter, site); }
      else { M.who = null; M.prog = 0; }
    } else {
      M.fuse -= dt; M.beep -= dt;
      if (M.beep <= 0) { M.beep = Math.max(0.12, M.fuse / SD.fuse); sfx('beep', M.bomb.p); }
      M.bombMesh.children[1].material.emissiveIntensity = M.beep < 0.08 ? 6 : 1;
      if (M.fuse <= 0) { explode(M.bomb.p.clone().add(new V3(0, 0.5, 0)), M.bomb.by, 14, 400, 'bomb', 1.5); return this.endRound(M, att, 'De bom is ontploft'); }
      if (!alive(def).length) return this.endRound(M, att, 'Alle verdedigers uitgeschakeld');
      let defuser = null;
      for (const a of alive(def)) if (near(a, M.bomb.p, 1.8)) { const want = a === P ? G.input.use : (!a.target && a.mode === 'obj'); if (want && (!M.who || M.who === a)) defuser = a; }
      P.noReload = P.alive && P.team === def && near(P, M.bomb.p, 1.8);
      if (defuser) { if (M.who !== defuser) { M.who = defuser; M.prog = 0; } M.prog += dt; if (M.prog >= SD.defuse) { defuser.score += 300; if (defuser === P) X.popup('+300 BOM ONSCHADELIJK'); return this.endRound(M, def, `${defuser.name} heeft de bom onschadelijk gemaakt`); } }
      else { M.who = null; M.prog = 0; }
    }
  },
  plant(M, a, site) {
    M.bomb = { p: new V3(a.pos.x, site.p.y, a.pos.z), by: a, site }; M.fuse = SD.fuse; M.beep = 0; M.who = null; M.prog = 0; a.score += 300;
    const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), new THREE.MeshStandardMaterial({ color: '#2a2e33', roughness: 0.5, metalness: 0.6 })); c.position.y = 0.15; g.add(c);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2020', emissiveIntensity: 1 })); l.position.set(0.12, 0.33, 0); g.add(l);
    g.position.copy(M.bomb.p); G.scene.add(g); M.bombMesh = g;
    for (const m of M.siteMarks) m.g.visible = m === M.siteMarks[M.sites.indexOf(site)];
    X.banner('BOM GEPLAATST', `Op ${site.n} · ${M.att === X.player.team ? 'verdedig de bom' : 'maak hem onschadelijk!'}`); sfx('pin');
    if (a === X.player) X.popup('+300 BOM GEPLAATST');
    for (const b of G.bots) { b.objOff = null; }
  },
  check() {},
  clock: M => M.over ? 0 : M.bomb ? M.fuse : M.rt,
  hud(M) {
    const P = X.player, me = P.team, role = M.att === me ? 'AANVAL' : 'VERDEDIGING';
    let s = `<b>RONDE ${M.round}</b> ${role} · `;
    if (M.over) s += M.lastWin === me ? 'gewonnen' : 'verloren';
    else if (M.bomb) s += `bom op ${M.bomb.site.n}: ${fmt(M.fuse)}`;
    else s += fmt(M.rt);
    s += ` · nog in leven ${alive(me).length} tegen ${alive(1 - me).length}`;
    if (M.who === P) s += `<div class="prog"><i style="width:${Math.round(M.prog / (M.bomb ? SD.defuse : SD.plant) * 100)}%"></i></div>`;
    else if (P.noReload) s += `<div class="hint3">Houd ${G.input.mode === 'pad' ? 'de herlaadknop' : G.input.mode === 'touch' ? '⟳' : 'F'} vast om de bom ${M.bomb ? 'onschadelijk te maken' : 'te plaatsen'}</div>`;
    return s;
  },
  botGoal(b) {
    const M = G.match; if (M.over) return null;
    if (b.objRoll === undefined) b.objRoll = Math.random();
    const offs = (p, r) => { if (!b.objOff) { const a = rand(0, 6.28), d = rand(0.3, r); b.objOff = new V3(Math.cos(a) * d, 0, Math.sin(a) * d); } return p.clone().add(b.objOff); };
    if (b.team === M.att) {
      if (M.bomb) return { pos: offs(M.bomb.p, 7), r: 1.5, crouch: true };
      // een aanvaller loopt direct naar de bom-plek, de rest dekt hem of zoekt de verdediging op
      const lead = alive(M.att).filter(a => a !== X.player).sort((x, y) => x.objRoll - y.objRoll)[0];
      if (b === lead || b.objRoll > 0.55) { const p = b === lead ? M.target.p.clone() : offs(M.target.p, 6); return { pos: p, r: b === lead ? 0.9 : 1.6, urgent: b === lead }; }
      return null;
    }
    if (M.bomb) { const first = alive(1 - M.att).filter(a => a !== X.player).sort((x, y) => x.pos.distanceTo(M.bomb.p) - y.pos.distanceTo(M.bomb.p))[0];
      return b === first ? { pos: M.bomb.p.clone(), r: 0.8, urgent: true } : { pos: offs(M.bomb.p, 6), r: 1.5 }; }
    const s = M.sites[(b.objRoll < 0.5 ? 0 : 1) % M.sites.length];
    return { pos: offs(s.p, 5), r: 1.5, crouch: Math.random() < 0.5 };
  },
  minimap: M => M.bomb ? [{ p: M.bomb.p, r: 1.2, c: '#ff3030' }] : M.sites.map(s => ({ p: s.p, r: 2.6, c: '#ffd24a', t: s.n })),
};

export const MODES = { tdm, gg, hardpoint, snd };
