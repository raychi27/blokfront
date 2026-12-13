// Spelmodi: Team Deathmatch, Gun Game, Hardpoint en Search & Destroy.
// Elke modus regelt zijn eigen score, doelen in de wereld, HUD-tekst en wat de bots moeten doen.
import * as THREE from 'three';
import { G, V3, rand, pick, PAD_NAMES } from './util.js';
import { sfx } from './audio.js';
import { WEAPONS, PRIMARIES, SECONDARIES, ATT } from './guns.js';
import { setSoldierTeam } from './models.js';
import { explode } from './abilities.js';

let X = null;              // koppeling naar game.js (speler, banner, popup, einde wedstrijd, ...)
export function initModes(ctx) { X = ctx; }

const near = (a, p, r, dy = 2.2) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < r && Math.abs(a.pos.y - p.y) < dy;
const alive = t => G.actors.filter(a => a.alive && !a.isDrone && (t === undefined || a.team === t));
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---------- markeringen in de wereld (ring op de grond + lichtzuil) ----------
let marks = [], modeObjs = [];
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
export function clearMarks() { for (const o of modeObjs) G.scene.remove(o); modeObjs = []; for (const m of marks) { G.scene.remove(m.g); m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); m.el.remove(); } marks = []; }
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
  // vaste volgorde, de RPG doet niet mee; het pistool is het laatste wapen
  return ['vector', 'mp5', 'm4', 'ak', 'rpk', 'm870', 'sks', 'l96', 'revolver', 'pistol'].filter(k => WEAPONS[k]);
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
// Eén aanvaller draagt de bom. Valt hij, dan ligt de bom op de grond tot een andere aanvaller hem oppakt.
const SD = { rounds: 4, roundTime: 110, fuse: 30, plant: 3.5, defuse: 5, swapAfter: 3 };
const useKey = () => G.input.mode === 'pad' ? PAD_NAMES[G.settings.padMap.reload] : G.input.mode === 'touch' ? '⟳' : 'F';
function bombMesh(small) {
  const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.BoxGeometry(small ? 0.32 : 0.5, small ? 0.22 : 0.3, small ? 0.14 : 0.35), new THREE.MeshStandardMaterial({ color: '#2a2e33', roughness: 0.5, metalness: 0.6 })); c.position.y = 0.15; g.add(c);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2020', emissiveIntensity: 2 })); l.position.set(0.1, small ? 0.28 : 0.33, 0); g.add(l);
  const st = new THREE.Mesh(new THREE.BoxGeometry(small ? 0.34 : 0.52, 0.03, small ? 0.16 : 0.37), new THREE.MeshStandardMaterial({ color: '#c79a2a', roughness: 0.6 })); st.position.y = 0.2; g.add(st);
  G.scene.add(g); return g;
}
const snd = {
  name: 'Search & Destroy', short: 'S&D', desc: 'Geen respawn. Eén aanvaller draagt de bom en plaatst hem op A of B. Verdedigers houden hem tegen of maken de bom onschadelijk.',
  noRespawn: true,
  setup(M) { M.limit = SD.rounds; M.time = 99 * 60; M.att = 0; M.round = 0; M.sites = Object.entries(G.world.points.sites).map(([n, [x, z, y]]) => ({ n, p: new V3(x, y, z) }));
    M.siteMarks = M.sites.map(s => marker(s.p, 2.6, '#ffd24a', s.n)); M.bombMesh = null; M.carryMesh = null; M.dropMesh = null; M.bombMark = null; this.newRound(M, true); },
  sub: M => `Eerste team met ${SD.rounds} rondes wint · jullie ${M.att === X.player.team ? 'VALLEN AAN' : 'VERDEDIGEN'}`,
  spawnTeam: t => (G.match.att === 0 ? t : 1 - t),
  clearBomb(M) { for (const k of ['bombMesh', 'carryMesh', 'dropMesh']) if (M[k]) { G.scene.remove(M[k]); M[k] = null; } if (M.bombMark) { const i = marks.indexOf(M.bombMark); if (i >= 0) { G.scene.remove(M.bombMark.g); M.bombMark.el.remove(); marks.splice(i, 1); } M.bombMark = null; } },
  newRound(M, first) {
    M.round++; M.rt = SD.roundTime; M.bomb = null; M.prog = 0; M.who = null; M.over = 0; M.target = pick(M.sites); M.dropped = null;
    if (!first && M.round === SD.swapAfter + 1) { M.att = 1 - M.att; }
    this.clearBomb(M);
    for (const m of M.siteMarks) m.g.visible = true;
    if (!first) X.resetRound();
    // de bom gaat naar een willekeurige aanvaller
    M.carrier = null; M.needCarrier = true; M.carryMesh = bombMesh(true); M.carryMesh.visible = false;
    for (const a of G.actors) { a.objRoll = Math.random(); a.objOff = null; }
  },
  giveBomb(M, first) {
    const atts = alive(M.att); if (!atts.length) return; M.needCarrier = false; M.carrier = pick(atts);
    const me = X.player.team, attack = M.att === me;
    const swap = !first && M.round === SD.swapAfter + 1 ? 'Teams zijn gewisseld · ' : '';
    setTimeout(() => X.banner(attack ? '⚔ AANVALLEN' : '🛡 VERDEDIGEN', swap + (attack ? (M.carrier === X.player ? 'JIJ hebt de bom! Plaats hem op A of B' : `${M.carrier ? M.carrier.name : 'Een teamgenoot'} heeft de bom · bescherm hem`) : 'Houd A en B vast · maak een geplaatste bom onschadelijk met ' + useKey())), M.round === 1 ? 2600 : 50);
  },
  endRound(M, win, why) {
    if (M.over) return; M.over = G.time + 4.5; M.score[win]++; M.lastWin = win;
    X.banner(win === X.player.team ? 'RONDE GEWONNEN' : 'RONDE VERLOREN', why); sfx(win === X.player.team ? 'win' : 'lose');
  },
  onKill(killer, victim) {
    const M = G.match;
    if (killer && killer !== victim && killer.team !== victim.team) killer.score += 50;
    victim.respawnAt = Infinity;
    // drager valt: bom op de grond
    if (victim === M.carrier && !M.bomb) {
      M.carrier = null; const y = G.world.groundAt(victim.pos.x, victim.pos.z, 0.2, victim.pos.y + 0.5);
      M.dropped = new V3(victim.pos.x, y > -40 ? y : victim.pos.y, victim.pos.z); M.dropMesh = bombMesh(true); M.dropMesh.position.copy(M.dropped);
      if (M.carryMesh) M.carryMesh.visible = false;
      X.addFeedText('De bom is gevallen!'); if (M.att === X.player.team) X.popup('BOM GEVALLEN · PAK HEM OP');
    }
  },
  update(dt) {
    const M = G.match, P = X.player;
    if (M.over) { if (G.time > M.over) { if (M.score[0] >= SD.rounds || M.score[1] >= SD.rounds) X.endMatch(); else this.newRound(M); } return; }
    const att = M.att, def = 1 - att;
    if (M.needCarrier) this.giveBomb(M);
    if (!M.bomb) {
      M.rt -= dt; if (M.rt <= 0) return this.endRound(M, def, 'Tijd is op');
      if (!alive(att).length) return this.endRound(M, def, 'Alle aanvallers uitgeschakeld');
      if (!alive(def).length) return this.endRound(M, att, 'Alle verdedigers uitgeschakeld');
      // gevallen bom oppakken (alleen aanvallers)
      if (M.dropped) {
        M.dropMesh.rotation.y += dt * 1.5;
        for (const a of alive(att)) if (near(a, M.dropped, 1.4)) { M.carrier = a; M.dropped = null; G.scene.remove(M.dropMesh); M.dropMesh = null; sfx('magin', a === P ? null : a.pos); X.addFeedText(`${a.name} heeft de bom opgepakt`); if (a === P) X.popup('JIJ HEBT DE BOM'); break; }
      }
      // bom op de rug van de drager
      const C = M.carrier;
      if (C && M.carryMesh) { M.carryMesh.visible = C !== P && C.alive; const y = C.yaw || 0; M.carryMesh.position.set(C.pos.x + Math.sin(y) * 0.28, C.pos.y + (C.crouched ? 0.75 : 1.08), C.pos.z + Math.cos(y) * 0.28); M.carryMesh.rotation.y = y; }
      // bom plaatsen: alleen de drager; speler houdt de knop vast, bots staan stil op de plek
      let planter = null, site = null;
      if (C && C.alive) for (const s of M.sites) if (near(C, s.p, 2.2)) {
        const want = C === P ? G.input.use : (!C.target && C.mode === 'obj');
        if (want) { planter = C; site = s; }
      }
      P.noReload = P.alive && P === C && M.sites.some(s => near(P, s.p, 2.2));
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
      if (defuser) { if (M.who !== defuser) { M.who = defuser; M.prog = 0; } M.prog += dt; if (defuser === P && Math.random() < dt * 3) sfx('beep'); if (M.prog >= SD.defuse) { defuser.score += 300; if (defuser === P) X.popup('+300 BOM ONSCHADELIJK'); return this.endRound(M, def, `${defuser.name} heeft de bom onschadelijk gemaakt`); } }
      else { M.who = null; M.prog = 0; }
    }
  },
  plant(M, a, site) {
    M.bomb = { p: new V3(a.pos.x, site.p.y, a.pos.z), by: a, site }; M.fuse = SD.fuse; M.beep = 0; M.who = null; M.prog = 0; a.score += 300; M.carrier = null;
    if (M.carryMesh) M.carryMesh.visible = false;
    const g = bombMesh(false); g.position.copy(M.bomb.p); M.bombMesh = g;
    for (const m of M.siteMarks) m.g.visible = m === M.siteMarks[M.sites.indexOf(site)];
    const attack = M.att === X.player.team;
    M.bombMark = marker(M.bomb.p, 1.2, '#ff3030', attack ? 'VERDEDIG' : 'ONTMANTEL');
    X.banner('BOM GEPLAATST', `Op ${site.n} · ${attack ? 'verdedig de bom' : `ga erheen en houd ${useKey()} ingedrukt!`}`); sfx('pin');
    if (a === X.player) X.popup('+300 BOM GEPLAATST');
    for (const b of G.bots) { b.objOff = null; }
  },
  check() {},
  clock: M => M.over ? 0 : M.bomb ? M.fuse : M.rt,
  tag(a) { const M = G.match; return a === M.carrier && a.team === X.player.team ? ' 💣' : ''; },
  hud(M) {
    const P = X.player, me = P.team, attack = M.att === me;
    let s = `<span class="role ${attack ? 'att' : 'def'}">${attack ? '⚔ AANVAL' : '🛡 VERDEDIGING'}</span> <b>RONDE ${M.round}</b> · `;
    if (M.over) s += M.lastWin === me ? 'gewonnen' : 'verloren';
    else if (M.bomb) s += `bom op ${M.bomb.site.n}: ${fmt(M.fuse)}`;
    else s += fmt(M.rt);
    s += ` · nog in leven ${alive(me).length} tegen ${alive(1 - me).length}`;
    if (!M.over && !M.bomb && attack) s += `<div class="hint3">${M.carrier === P ? '💣 JIJ HEBT DE BOM · ga naar A of B' : M.dropped ? '💣 De bom ligt op de grond · pak hem op' : M.carrier ? `💣 ${M.carrier.name} heeft de bom` : ''}</div>`;
    if (M.who === P) s += `<div class="prog"><i style="width:${Math.round(M.prog / (M.bomb ? SD.defuse : SD.plant) * 100)}%"></i></div>`;
    else if (P.noReload) s += `<div class="hint3 big">Houd ${useKey()} ingedrukt om de bom ${M.bomb ? 'onschadelijk te maken' : 'te plaatsen'}</div>`;
    return s;
  },
  botGoal(b) {
    const M = G.match; if (M.over) return null;
    if (b.objRoll === undefined) b.objRoll = Math.random();
    const offs = (p, r) => { if (!b.objOff) { const a = rand(0, 6.28), d = rand(0.3, r); b.objOff = new V3(Math.cos(a) * d, 0, Math.sin(a) * d); } return p.clone().add(b.objOff); };
    if (b.team === M.att) {
      if (M.bomb) return { pos: offs(M.bomb.p, 7), r: 1.5, crouch: true };
      if (M.dropped) { const first = alive(M.att).filter(a => a !== X.player).sort((x, y) => x.pos.distanceTo(M.dropped) - y.pos.distanceTo(M.dropped))[0];
        if (b === first) return { pos: M.dropped.clone(), r: 0.6, urgent: true }; }
      // de drager loopt naar de bom-plek, de rest dekt hem of zoekt de verdediging op
      if (b === M.carrier) return { pos: M.target.p.clone(), r: 0.9, urgent: true };
      if (b.objRoll > 0.45) return { pos: offs(M.carrier ? M.carrier.pos : M.target.p, 6), r: 2, urgent: false };
      return null;
    }
    if (M.bomb) { const first = alive(1 - M.att).filter(a => a !== X.player).sort((x, y) => x.pos.distanceTo(M.bomb.p) - y.pos.distanceTo(M.bomb.p))[0];
      return b === first ? { pos: M.bomb.p.clone(), r: 0.8, urgent: true } : { pos: offs(M.bomb.p, 6), r: 1.5 }; }
    const s = M.sites[(b.objRoll < 0.5 ? 0 : 1) % M.sites.length];
    return { pos: offs(s.p, 5), r: 1.5, crouch: Math.random() < 0.5 };
  },
  minimap: M => {
    const mine = M.att === X.player.team, o = M.bomb ? [{ p: M.bomb.p, r: 1.2, c: '#ff3030', t: '💣' }] : M.sites.map(s => ({ p: s.p, r: 2.6, c: '#ffd24a', t: s.n }));
    if (!M.bomb && mine && M.dropped) o.push({ p: M.dropped, r: 1, c: '#ff3030', t: '💣' });
    if (!M.bomb && mine && M.carrier && M.carrier !== X.player && M.carrier.alive) o.push({ p: M.carrier.pos, r: 1, c: '#ffb020' });
    return o;
  },
};


// ======================= WAPENKOERS (ieder voor zich) =======================
// 18 stappen: elk wapen twee keer, de tweede keer met andere onderdelen. Elke kill = volgende wapen.
// Met het mes iemand doden zet die speler één wapen terug. Jezelf opblazen ook.
export const WK_LADDER = [
  ['mp5', { optic: 'red', muzzle: 'supp' }], ['mp5', { optic: 'holo', mag: 'ext', under: 'angled' }],
  ['vector', { laser: 'laser', stock: 'light' }], ['vector', { optic: 'red', mag: 'dual' }],
  ['m870', { under: 'stop' }], ['m870', { ammo: 'slug', optic: 'red' }],
  ['m4', { optic: 'holo', under: 'vert' }], ['m4', { trigger: 'burst', optic: 'x2' }],
  ['ak', { muzzle: 'comp', rgrip: 'rubber' }], ['ak', { optic: 'acog', mag: 'drum' }],
  ['rpk', { optic: 'red' }], ['rpk', { under: 'bipod', optic: 'x2' }],
  ['sks', { laser: 'laser' }], ['sks', { optic: 'acog', barrel: 'match' }],
  ['l96', {}], ['l96', { optic: 'scope3', trigger: 'bolt' }],
  ['revolver', {}], ['revolver', { mag: 'speed', barrel: 'long', optic: 'red' }],
];
const wkName = st => WEAPONS[st[0]].name + (Object.keys(st[1]).length ? ' +' : '');
const wkAtt = st => Object.values(st[1]).map(id => { for (const s in ATT) if (ATT[s].list[id]) return ATT[s].list[id].name; return id; }).join(', ');
const wapenkoers = {
  name: 'Wapenkoers', short: 'WK', ffa: true, extraName: 'Wapen',
  desc: 'Ieder voor zich. Elke kill geeft je het volgende wapen: 18 stappen, elk wapen twee keer. Een meskill zet je tegenstander een wapen terug.',
  noLethal: true, noStreaks: true,
  setup(M) { M.ladder = WK_LADDER; M.limit = WK_LADDER.length; M.time = 12 * 60; let t = 1;
    for (const a of G.actors) { a.wk = 0; if (a !== X.player && !a.isDrone) { a.team = t++; if (a.S) setSoldierTeam(a.S, 1); } } M.leadName = ''; },
  sub: M => `${M.ladder.length} wapens · elke kill een nieuw wapen · meskill = tegenstander een wapen terug`,
  weapon: a => { const st = G.match.ladder[Math.min(a.wk || 0, G.match.ladder.length - 1)]; return a.isPlayer ? { key: st[0], att: st[1] } : st[0]; },
  onKill(killer, victim, wkey) {
    const M = G.match, P = X.player;
    if (killer && killer.isDrone) killer = killer.owner;
    const demote = (a, why) => { if ((a.wk || 0) <= 0) return; a.wk--; if (a === P) { X.banner('TERUGGEZET', why); sfx('lose'); } else X.addFeedText(`${a.name} is een wapen teruggezet`); };
    if (!killer || killer === victim) { demote(victim, 'Je hebt jezelf gedood'); return this.tally(); }
    if (wkey === 'melee' || wkey === 'takedown') demote(victim, `${killer.name} pakte je met het mes`);
    killer.wk = (killer.wk || 0) + 1;
    if (killer.wk >= M.ladder.length) { M.score[0] = P.wk || 0; X.endMatch(killer.team, `${killer.name} wint Wapenkoers`); return; }
    const st = M.ladder[killer.wk];
    if (killer === P) { P.setLoadout({ key: st[0], att: st[1] }); X.banner(`WAPEN ${killer.wk + 1}/${M.ladder.length}`, WEAPONS[st[0]].name + (wkAtt(st) ? ' · ' + wkAtt(st) : '')); sfx('streak'); }
    else if (killer.setWeapon) { killer.setWeapon(st[0]); killer.reloadT = -1; }
    if (killer.wk === M.ladder.length - 1) X.addFeedText(`${killer.name} zit op het laatste wapen!`);
    this.tally();
  },
  tally() { const M = G.match, P = X.player; M.score[0] = P.wk || 0; let best = null; for (const a of G.actors) if (a !== P && !a.isDrone && (!best || (a.wk || 0) > (best.wk || 0))) best = a;
    M.score[1] = best ? best.wk || 0 : 0; const ln = best && (best.wk || 0) > (P.wk || 0) ? best.name : (P.wk || 0) > (best ? best.wk || 0 : 0) ? 'Jij' : 'Gelijk';
    if (ln !== M.leadName) { if (ln === 'Jij') X.popup('JIJ LIGT VOOR'); M.leadName = ln; } },
  check() {},
  hud(M) { const P = X.player, i = Math.min(P.wk || 0, M.ladder.length - 1), st = M.ladder[i], nx = M.ladder[i + 1];
    return `<b>WAPEN ${i + 1}/${M.ladder.length}</b> ${WEAPONS[st[0]].name}${wkAtt(st) ? ' <small>(' + wkAtt(st) + ')</small>' : ''}${nx ? ` · volgende: ${wkName(nx)}` : ' · <b>LAATSTE WAPEN</b>'}<div class="rng">Leider: <em>${M.leadName || '–'}</em> · ${M.score[1] + 1}/${M.ladder.length}</div>`; },
  boardExtra: a => `${(a.wk || 0) + 1}/${G.match.ladder.length}`,
  rank: (a, b) => ((b.wk || 0) - (a.wk || 0)) || (b.kills - a.kills),
};

// ======================= PENNINGJACHT =======================
// Wie sterft laat zijn penning vallen, plus alle penningen die hij droeg. Ze blijven liggen tot iemand ze oppakt.
// Punten krijg je pas als je ze inlevert bij een van de 3 banken (knop ingedrukt houden, je mag rustig bewegen).
const PJ = { limit: 40, bankR: 3.2, depTime: 0.7, pick: 1.4 };
let coinGeo = null, coinMat = null;
function coinMesh() {
  if (!coinGeo) { coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18); coinGeo.rotateX(Math.PI / 2); coinMat = new THREE.MeshStandardMaterial({ color: '#ffc935', emissive: '#7a4f00', emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.9 }); }
  const m = new THREE.Mesh(coinGeo, coinMat); m.castShadow = true; return m;
}
const penningjacht = {
  name: 'Penningjacht', short: 'PJ', extraName: 'Gebankt',
  desc: 'Wie sterft laat penningen vallen. Raap ze op en lever ze in bij een van de 3 banken. Eerste team met 50 gebankte penningen wint.',
  setup(M) {
    M.limit = PJ.limit; M.time = 10 * 60; M.coins = []; M.dep = 0;
    if (M.coinG) G.scene.remove(M.coinG); M.coinG = new THREE.Group(); G.scene.add(M.coinG); modeObjs.push(M.coinG);
    for (const a of G.actors) { a.coins = 0; a.banked = 0; a.dep = 0; }
    // 3 banken zo ver mogelijk uit elkaar
    const pts = G.world.points.hp.map(([x, z, y]) => new V3(x, y, z)); let best = null, bs = -1;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) { const m = Math.min(pts[i].distanceTo(pts[j]), pts[j].distanceTo(pts[k]), pts[i].distanceTo(pts[k])); if (m > bs) { bs = m; best = [pts[i], pts[j], pts[k]]; } }
    M.banks = best.map((p, i) => ({ p, n: 'ABC'[i], mark: marker(p, PJ.bankR, '#ffd24a', 'BANK ' + 'ABC'[i]) }));
  },
  sub: () => `Lever penningen in bij een bank · eerste team met ${PJ.limit} wint`,
  drop(victim) {
    const M = G.match, n = 1 + (victim.coins || 0); victim.coins = 0;
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = n > 1 ? rand(0.3, 1.1) : 0, p = new V3(victim.pos.x + Math.cos(a) * r, 0, victim.pos.z + Math.sin(a) * r);
      p.y = G.world.groundAt(p.x, p.z, 0.2, victim.pos.y + 1) + 0.45; const m = coinMesh(); m.position.copy(p); M.coinG.add(m); M.coins.push({ p, m, ph: rand(0, 6) }); }
    while (M.coins.length > 140) { const c = M.coins.shift(); M.coinG.remove(c.m); }
  },
  onKill(killer, victim) { if (victim.isDrone) return; this.drop(victim); },
  update(dt) {
    const M = G.match, P = X.player;
    for (const c of M.coins) { c.m.rotation.y += dt * 2.6; c.m.position.y = c.p.y + Math.sin(G.time * 2.5 + c.ph) * 0.08; }
    // oprapen
    for (const a of alive()) for (let i = M.coins.length - 1; i >= 0; i--) { const c = M.coins[i]; if (Math.abs(a.pos.x - c.p.x) < PJ.pick && Math.abs(a.pos.z - c.p.z) < PJ.pick && Math.abs(a.pos.y + 0.5 - c.p.y) < 1.6) {
      M.coinG.remove(c.m); M.coins.splice(i, 1); a.coins = (a.coins || 0) + 1; a.score += 10; if (a === P) { sfx('ui'); X.popup(`+1 PENNING (${a.coins})`); } } }
    // inleveren
    M.myBank = null;
    for (const a of alive()) {
      const bank = M.banks.find(b => near(a, b.p, PJ.bankR, 2.6));
      if (a === P) { M.myBank = bank && a.coins > 0 ? bank : null; P.noReload = !!M.myBank; }
      const want = bank && a.coins > 0 && (a === P ? G.input.use : true);
      if (!want) { a.dep = 0; continue; }
      a.dep += dt; if (a.dep < PJ.depTime) continue; a.dep = 0;
      const n = a.coins; a.coins = 0; a.banked = (a.banked || 0) + n; a.score += 50 * n; M.score[a.team] += n;
      if (a === P) { X.banner(`+${n} GEBANKT`, `Bank ${bank.n} · jullie hebben er nu ${M.score[a.team]}`); sfx('streak'); }
      else X.addFeedText(`${a.name} levert ${n} ${n === 1 ? 'penning' : 'penningen'} in (${a.team === P.team ? 'jullie team' : 'vijand'})`);
      this.check(M); if (G.state !== 'play') return;
    }
  },
  check(M) { if (M.score[0] >= M.limit || M.score[1] >= M.limit) X.endMatch(); },
  hud(M) {
    const P = X.player, n = P.coins || 0;
    let s = `<b>PENNINGEN</b>Je draagt <b style="margin:0 2px">${n}</b> 🪙`;
    if (M.myBank) s += P.dep > 0 ? `<div class="prog"><i style="width:${Math.round(P.dep / PJ.depTime * 100)}%"></i></div>` : `<div class="hint3 big">Houd ${useKey()} ingedrukt om ${n} ${n === 1 ? 'penning' : 'penningen'} in te leveren</div>`;
    else if (n) s += ' · lever ze in bij bank A, B of C';
    return s;
  },
  tag: a => a.coins ? ` · ${a.coins}🪙` : '',
  enemyTag: a => a.coins ? `🪙 ${a.coins}` : '',
  boardExtra: a => `${a.banked || 0}`,
  botGoal(b) {
    const M = G.match; if (M.over) return null; if (b.objRoll === undefined) b.objRoll = Math.random();
    const nb = M.banks.slice().sort((x, y) => x.p.distanceTo(b.pos) - y.p.distanceTo(b.pos))[0];
    if (b.coins >= 3 || (b.coins > 0 && nb.p.distanceTo(b.pos) < 18)) return { pos: nb.p.clone(), r: 1.6, urgent: b.coins >= 5 };
    let bc = null, bd = 30; for (const c of M.coins) { const d = c.p.distanceTo(b.pos); if (d < bd) { bd = d; bc = c; } }
    if (bc && (b.objRoll > 0.25 || bd < 12)) return { pos: new V3(bc.p.x, bc.p.y - 0.45, bc.p.z), r: 0.6, urgent: bd < 10 };
    return null;
  },
  minimap: M => [...M.banks.map(b => ({ p: b.p, r: PJ.bankR, c: '#ffd24a', t: b.n })), ...M.coins.slice(-40).map(c => ({ p: c.p, r: 0.3, c: '#ffc935' }))],
};

export const MODES = { tdm, gg, hardpoint, snd, wapenkoers, penningjacht };
