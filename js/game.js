// Hoofdprogramma: renderer, wedstrijd (Team Deathmatch 4 tegen 4), HUD, menu's met controller-navigatie.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G, $, V3, loadSave, save, cloudInit, rand, pick, clamp, lerp, SHIELD, PAD_NAMES, PAD_ACTIONS, PAD_PRESETS } from './util.js';
import { audioInit, setVolume, sfx } from './audio.js';
import { buildMap, buildSky, MAPS } from './world.js';
import { MODES, initModes, clearMarks, updateMarks } from './modes.js';
import { loadCharacters, TEAMS, setSoldierTeam, makeSoldier, CLIPS } from './models.js';
import { initFx, updateFx, clearFx } from './fx.js';
import { I, initInput, pollInput, lock, unlock, isTouch } from './input.js';
import { Player } from './player.js';
import { Bot, BOT_NAMES } from './bots.js';
import { WEAPONS, PRIMARIES, SECONDARIES, ATT, SLOTS, slotsFor, attOptions, attUnlockLevel, wstats, WMAX, wxpFor, buildGun, MAX_ATT, KLASSE, KLASSE_NAAM } from './guns.js';
import { PERKS, PERK_SLOTS, chosenAtt, chosenPerks, attUnlocked, perkUnlocked, weaponLevel, wxp, myLevel, plevel, pxpFor, PMAX, levelProgress, addWeaponXP, addPlayerXP } from './progress.js';
import { STYLES } from './bots.js';
import { dropAmmo } from './abilities.js';
import { initEvents, setupEvents, updateEvents, clearEvents } from './events.js';
import { resetProps } from './props.js';
import { range, initRange, clearRange } from './range.js';
import { CHARS, TACS, LETHS, STREAKS, streakCost, makeKit, resetKit, updateKit, onKillCredit, initAbilities, updateAbilities, clearAbilities, itemName, mods, hookWorld } from './abilities.js';

G.settings = loadSave();
cloudInit(() => { try { setVolume(); applyGfx(); if (cam) { cam.fov = G.settings.fov; cam.updateProjectionMatrix(); } if (panel) showPanel(panel); } catch (e) {} });
const canvas = $('c');
let renderer, scene, cam, sun, hemi, env, W, player, mapRoot = null, clock = new THREE.Timer();
G.input = I;
const GFX = { laag: { pr: 1, shadow: 0 }, normaal: { pr: 1.5, shadow: 2048 }, hoog: { pr: 2, shadow: 4096 } };

function setLoad(p, txt) { $('lbar').style.width = Math.round(p * 100) + '%'; if (txt) { $('ltxt').textContent = txt; $('ltxt').dataset.step = txt; } }

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { $('ltxt').textContent = 'WebGL wordt niet ondersteund op dit apparaat.'; return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = G.scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#8a5a5e', 45, 190);
  cam = G.cam = new THREE.PerspectiveCamera(G.settings.fov, 1, 0.04, 700); cam.rotation.order = 'YXZ'; scene.add(cam);
  env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.45;
  hemi = new THREE.HemisphereLight('#b9c8f0', '#4a342c', 0.85); scene.add(hemi);
  sun = new THREE.DirectionalLight('#ffc89a', 2.4); sun.position.set(-30, 26, -38); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  const sc = sun.shadow.camera; sc.left = -36; sc.right = 36; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  applyGfx(); resize(); window.addEventListener('resize', resize);
  setLoad(0.08, 'Wereld bouwen…'); await frameWait();
  initFx(scene); initAbilities(scene); initEvents({ scene, sun, hemi }); loadMap(G.settings.map);
  setLoad(0.2, 'Soldaten laden…');
  await loadCharacters('assets/soldier.json', p => setLoad(0.2 + p * 0.6));
  setLoad(0.85, 'Wapens bouwen…'); await frameWait();
  player = G.player = new Player(0); player.vmScene.environment = env;
  player.setLoadout(G.settings.primary, G.settings.secondary);
  makeKit(player, G.settings.char, G.settings.tac, G.settings.leth);
  // 3 bondgenoten + 4 tegenstanders, elk met een eigen speelstijl
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5), styles = Object.keys(STYLES).sort(() => Math.random() - 0.5);
  for (let i = 0; i < 7; i++) { const b = new Bot(i < 3 ? 0 : 1, names[i], styles[i]); G.bots.push(b); }
  G.actors = [player, ...G.bots];
  setLoad(1, 'Klaar'); await frameWait();
  // shaders voorverwarmen zodat het eerste gevecht niet hapert
  for (const b of G.bots) { b.spawn({ ...pick(W.spawns.mid), y: 0, yaw: 0 }); b.S.root.position.set(rand(-5, 5), 0, rand(-5, 5)); }
  renderer.compile(scene, cam); for (const b of G.bots) { b.alive = false; b.S.root.visible = false; }
  initModes({ get player() { return player; }, banner, popup, addFeedText, endMatch: (t, w) => endMatch(t, w), resetRound });
  initRange({ get player() { return player; }, banner, popup, openLoadout: () => { if (G.state !== 'play') return; pause(); fromRack = true; actions.loadout(); } });
  initInput(canvas, menuNav);
  G.onPad = on => { updatePadBadge(); document.body.classList.toggle('pad', on && I.mode === 'pad'); };
  updatePadBadge();
  $('loading').classList.add('hide');
  G.state = 'menu'; showPanel('menu');
  requestAnimationFrame(frame);
}
const frameWait = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
// map (her)bouwen: oude map opruimen, nieuwe bouwen, licht/lucht/mist instellen
function loadMap(key) {
  if (!MAPS[key]) key = 'nexus';
  if (W && W.mapKey === key) return;
  if (mapRoot) { scene.remove(mapRoot); mapRoot.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  mapRoot = new THREE.Group(); scene.add(mapRoot);
  W = G.world = buildMap(key, mapRoot); buildSky(mapRoot, W.theme); hookWorld(W);
  const T = W.theme; scene.fog.color.set(T.fog[0]); scene.fog.near = T.fog[1]; scene.fog.far = T.fog[2];
  sun.color.set(T.sunCol); sun.intensity = T.sunI; hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2]; scene.environmentIntensity = T.env;
  const b = W.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, half = Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.62;
  sun.target.position.set(cx, 0, cz); sun.position.set(cx + T.sun[0], T.sun[1] * 1.2, cz + T.sun[2]).sub(sun.target.position).normalize().multiplyScalar(70).add(sun.target.position);
  const sc = sun.shadow.camera; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 170; sc.updateProjectionMatrix();
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  buildMinimap();
  if (player) for (const b2 of G.bots) { b2.alive = false; b2.S.root.visible = false; }
}
// automatische resolutie: zakt als de beeldjes te traag komen, stijgt weer als er ruimte is
const AQ = { scale: 1, acc: 0, n: 0, slow: 0, maxPr: 1 };
function basePr() { const g = GFX[G.settings.gfx] || GFX.normaal; return Math.min(window.devicePixelRatio || 1, isTouch ? Math.min(g.pr, 1.25) : g.pr); }
function adaptQuality(rawDt) {
  if (G.state !== 'play' || rawDt > 0.5) { AQ.acc = AQ.n = 0; return; }
  AQ.acc += rawDt; AQ.n++; if (AQ.acc < 1.2) return;
  const fps = AQ.n / AQ.acc; AQ.acc = 0; AQ.n = 0;
  let sc = AQ.scale;
  if (fps < 45) sc = Math.max(0.5, sc - (fps < 30 ? 0.15 : 0.08)); else if (fps > 57 && sc < 1) sc = Math.min(1, sc + 0.05);
  AQ.slow = fps < 40 && sc <= 0.5 ? AQ.slow + 1 : 0;
  // nog steeds te traag op de laagste resolutie: schaduwen minder vaak bijwerken
  renderer.shadowMap.autoUpdate = AQ.slow < 2;
  if (sc !== AQ.scale) { AQ.scale = sc; renderer.setPixelRatio(Math.max(0.5, basePr() * sc)); resize(); }
}
function applyGfx() {
  const g = GFX[G.settings.gfx] || GFX.normaal;
  renderer.setPixelRatio(Math.max(0.5, basePr() * AQ.scale));
  renderer.shadowMap.enabled = g.shadow > 0; sun.castShadow = g.shadow > 0;
  if (g.shadow) { sun.shadow.mapSize.set(g.shadow, g.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const mm = $('mini'); if (mm) { const s = Math.round(Math.min(170, Math.max(110, Math.min(w, h) * 0.2))); mm.width = mm.height = s * 2; mm.style.width = mm.style.height = s + 'px'; }
}

// ---------------- wedstrijd ----------------
function pickSpawn(actor, first) {
  const team = actor.team, def = G.match && G.match.def, ffa = !!(def && def.ffa), side = ffa ? 0 : def && def.spawnTeam ? def.spawnTeam(team) : team;
  const list = ffa ? [...W.spawns[0], ...W.spawns[1], ...W.spawns.mid] : first ? W.spawns[side] : [...W.spawns[side], ...W.spawns.mid];
  let best = null, bs = -1e9;
  for (const s of list) {
    if (first && s.used) continue;
    const p = new V3(s.x, s.y + 1.5, s.z); let dmin = 99, ally = 0, occupied = false;
    for (const a of G.actors) {
      if (!a.alive || a === actor) continue; const d = a.pos.distanceTo(p);
      if (d < 1.3) occupied = true;
      if (a.team !== team) { let dd = d; if (d < 35 && W.los(p, new V3(a.pos.x, a.pos.y + 1.5, a.pos.z))) dd -= 18; dmin = Math.min(dmin, dd); }
      else if (d < 20) ally += 1;
    }
    if (occupied) continue;
    // eigen kant van de map heeft voorkeur, en niet vlak bij waar je net doodging
    const own = W.prog(p), sideB = first || ffa ? 0 : (side === 0 ? 1 - own : own) * 8;
    const dd = actor.deathAt && !first ? Math.hypot(actor.deathAt.x - s.x, actor.deathAt.z - s.z) : 99;
    const sc = Math.min(dmin, 40) + Math.min(ally, 3) * 1.5 + rand(0, 4) + (!ffa && W.spawns[side].includes(s) ? 3 : 0) + sideB - (dd < 12 ? 12 - dd : 0);
    if (sc > bs) { bs = sc; best = s; }
  }
  best = best || pick(list); if (first) best.used = true;
  // naar het midden kijken
  const yaw = best.yaw;
  return { x: best.x + rand(-0.3, 0.3), y: best.y, z: best.z + rand(-0.3, 0.3), yaw };
}
function startMatch(o = {}) {
  audioInit(); setVolume();
  G.time = 0; // eerst de klok terugzetten: spawn- en schiettijden zijn op G.time gebaseerd
  const S = G.settings, mk = o.mode === 'range' ? 'range' : MODES[S.mode] && !MODES[S.mode].hidden ? S.mode : 'tdm';
  loadMap(o.map || (MAPS[S.map] && !MAPS[S.map].hidden ? S.map : 'nexus'));
  clearRange(); clearEvents(); clearFx(); clearAbilities(); clearMarks(); resetProps(); $('feed').innerHTML = '';
  document.body.classList.toggle('range', mk === 'range');
  G.rep = { shots: 0, hits: 0, heads: 0, dmg: 0, wk: {}, kills: [], deaths: [], best: 0, bangs: 0, revenge: 0 }; G.vs = new Map(); G.nemesis = null; setupEvents();
  const def = mk === 'range' ? range : MODES[mk];
  G.actors = def.noBots ? [player] : [player, ...G.bots];
  if (def.noBots) for (const b of G.bots) { b.alive = false; b.S.root.visible = false; }
  G.match = { mode: mk, def, score: [0, 0], limit: 40, time: 8 * 60, over: false };
  makeKit(player, S.char, S.tac, S.leth);
  for (const a of [player, ...G.bots]) { if (a.baseTeam === undefined) a.baseTeam = a.team; a.team = a.baseTeam; if (a.S) setSoldierTeam(a.S, a.team); }
  for (const a of G.actors) { a.kills = a.deaths = a.score = 0; a.alive = false; a.respawnAt = 0; a.objRoll = undefined; a.objOff = null; }
  def.setup(G.match);
  spawnAll(true);
  G.state = 'play'; showPanel(null); document.body.classList.add('playing');
  sfx('spawn'); lock(canvas); banner(def.name.toUpperCase(), `${W.name} · ${def.sub(G.match)}`);
}
// iedereen (opnieuw) neerzetten: begin van de wedstrijd of een nieuwe S&D-ronde
function spawnAll(first) {
  for (const t of [0, 1, 'mid']) for (const s of W.spawns[t]) s.used = false;
  const def = G.match.def;
  if (!def.noBots) for (const b of G.bots) { b.setWeapon(def.weapon ? def.weapon(b) : pick(b.st.w)); b.spawn(pickSpawn(b, true)); resetKit(b, first); if (first) { b.kit.streaks.length = 0; b.streakSet = ['scan', pick(['mortar', 'napalm', 'rcxd', 'missile']), pick(['turret', 'drone', 'heli', 'gunship'])]; } b.think = rand(0.2, 1.2); b.mem.clear(); b.target = null; b.respawnAt = 0; }
  playerLoadout(); player.revive(); player.spawn(pickSpawn(player, true)); resetKit(player, first); player.respawnAt = 0; player.noReload = false;
  $('death').classList.remove('show');
}
function playerLoadout() { const def = G.match.def, S = G.settings; player.perks = chosenPerks(); player.streakSet = chosenStreaks();
  if (def.weapon) player.setLoadout(def.weapon(player));
  else player.setLoadout({ key: S.primary, att: chosenAtt(S.primary) }, { key: S.secondary, att: chosenAtt(S.secondary) }); }
function resetRound() { clearFx(); clearAbilities(); resetProps(); for (const a of G.actors) { a.objRoll = Math.random(); a.objOff = null; } spawnAll(false); sfx('spawn'); }
G.onKill = (killer, victim, wkey, head) => {
  if (G.state === 'end') return;
  if (victim.isDummy) { victim.die(killer, wkey, head); return; }
  if (killer && killer.neutral) killer = null;
  const fromStreak = !!(killer && killer.isDrone) || STREAKS.some(s => s.key === wkey);
  if (killer && killer.isDrone) { wkey = killer.wkey || 'drone'; killer = killer.owner; }
  if (victim.isDrone) { victim.alive = false; victim.die && victim.die(); const i = G.actors.indexOf(victim); if (i >= 0) G.actors.splice(i, 1);
    if (killer && killer !== victim.owner) { killer.score += 50; if (killer === player) popup('+50 ' + (victim.label || 'drone').toUpperCase() + ' NEERGEHAALD'); } addFeedText(`${victim.owner.name}'s ${(victim.label || 'drone').toLowerCase()} neergeschoten`); return; }
  const def = G.match.def;
  victim.deaths++; victim.alive = false; victim.deathAt = { x: victim.pos.x, z: victim.pos.z }; victim.respawnAt = G.time + (victim.isPlayer ? 3.4 : 3.8);
  if (victim.die) victim.die(killer);
  if (killer && killer !== victim) {
    killer.kills++; if (!fromStreak) killer.streak = (killer.streak || 0) + 1; killer.score += 100 + (head || wkey === 'melee' ? 25 : 0) + (wkey === 'takedown' ? 50 : 0);
    if (!fromStreak) onKillCredit(killer);
  }
  def.onKill(killer, victim, wkey, head);
  for (const b of G.bots) if (b.target === victim) { b.target = null; b.mem.delete(victim); }
  addFeed(killer, victim, wkey, head);
  if (killer === player && victim !== player && WEAPONS[wkey] && !['drone', 'turret', 'heli', 'gunship'].includes(wkey)) addWeaponXP(wkey, head ? 125 : 100, (t, sub) => setTimeout(() => banner(t, sub), 700));
  if (killer && killer.isPlayer && victim !== killer && killer.perks && killer.perks.includes('aaseter')) dropAmmo(victim.pos);
  trackKill(killer, victim, wkey);
  if (killer === player && victim !== player) { sfx('kill'); popup(wkey === 'takedown' ? '+150 TAKEDOWN' : wkey === 'melee' ? '+125 MESKILL' : head ? '+125 HOOFDSCHOT' : '+100 UITGESCHAKELD'); if (player.streak >= 3) banner(`${player.streak} OP RIJ`, ''); }
  if (victim === player) { const env = !killer && ['drown', 'crane', 'train'].includes(wkey); $('death').classList.add('show'); $('dkiller').textContent = killer && killer !== player ? killer.name : env ? itemName(wkey) : 'jezelf'; $('dkiller').style.color = killer && killer !== player ? TEAMS[killer.team].css : '#fff'; $('dgun').textContent = wkey && !env ? itemName(wkey) : ''; }
  if (victim === player && def.noRespawn) $('respawn').textContent = 'Je kijkt mee tot de volgende ronde';
  def.check(G.match);
};
function updateMatch(dt) {
  const M = G.match, def = M.def;
  M.time -= dt; if (M.time <= 0) { M.time = 0; endMatch(); return; }
  if (def.update) def.update(dt); if (G.state !== 'play') return;
  if (def.noRespawn) return;
  for (const a of G.actors) if (!a.alive && G.time >= a.respawnAt) {
    if (a === player) { player.revive(); $('death').classList.remove('show'); playerLoadout();
      const S = G.settings, k = player.kit; if (k.char !== S.char || k.tac.key !== S.tac || k.leth.key !== S.leth) { const keep = { ab: k.ab, char: k.char, streaks: k.streaks }; makeKit(player, S.char, S.tac, S.leth); keepAb(player.kit, keep); player.kit.streaks = keep.streaks; } }
    else if (def.weapon && a.setWeapon) a.setWeapon(def.weapon(a));
    a.spawn(pickSpawn(a, false)); if (a.kit) resetKit(a);
  }
}
function endMatch(winTeam, why) {
  if (G.state === 'end') return;
  const M = G.match; G.state = 'end'; M.over = true; unlock(); document.body.classList.remove('playing'); clearEvents();
  const me = player.team, raw = winTeam !== undefined ? winTeam : M.score[0] === M.score[1] ? -1 : M.score[0] > M.score[1] ? 0 : 1;
  const win = raw === -1 ? -1 : raw === me ? 0 : 1;
  sfx(win === 0 ? 'win' : 'lose');
  $('endTitle').textContent = win === -1 ? 'GELIJKSPEL' : win === 0 ? 'OVERWINNING' : 'NEDERLAAG';
  $('endTitle').className = win === 0 ? 'win' : win === 1 ? 'lose' : '';
  $('endScore').innerHTML = `<span style="color:${TEAMS[0].css}">${M.score[0]}</span> – <span style="color:${TEAMS[1].css}">${M.score[1]}</span>` + (why ? `<small style="display:block;font-size:15px;margin-top:6px">${why}</small>` : '');
  player.noReload = false; clearMarks(); $('obj').innerHTML = '';
  $('endBoard').innerHTML = boardHTML(); renderReport();
  const xp = Math.round(player.score / 4 + (win === 0 ? 250 : 100)), lv = addPlayerXP(xp); save();
  $('endXp').innerHTML = `+${xp} XP` + (lv.after > lv.before ? ` · <b style="color:var(--acc)">LEVEL ${lv.after}!</b>` + (lv.perks.length ? ` <small>Nieuwe perk: ${lv.perks.join(', ')}</small>` : '') : '');
  $('death').classList.remove('show');
  setTimeout(() => showPanel('end'), 900);
}
function boardHTML() {
  let h = ''; const def = G.match.def, ex = def && def.boardExtra;
  const row = a => `<tr class="${a === player ? 'me' : ''}${a.alive || !def.noRespawn ? '' : ' dead'}"><td>${a.name} <small style="color:${CHARS[a.char] ? CHARS[a.char].color : '#aaa'}">${CHARS[a.char] ? CHARS[a.char].name : ''}${a.st ? ' · ' + a.st.name : ''}</small></td>${ex ? `<td>${ex(a)}</td>` : ''}<td>${a.kills}</td><td>${a.deaths}</td><td>${a.score}</td></tr>`;
  if (def && def.ffa) { // ieder voor zich: één lijst
    const list = G.actors.filter(a => !a.isDrone && !a.isDummy).sort(def.rank || ((a, b) => b.score - a.score));
    return `<table class="board t0"><tr><th style="color:#ffd166">IEDER VOOR ZICH</th>${ex ? `<th>${def.extraName || 'Wapen'}</th>` : ''}<th>K</th><th>D</th><th>Punten</th></tr>${list.map(row).join('')}</table>`;
  }
  for (const t of [0, 1]) {
    const list = G.actors.filter(a => a.team === t && !a.isDrone && !a.isDummy).sort((a, b) => b.score - a.score);
    h += `<table class="board t${t}"><tr><th style="color:${TEAMS[t].css}">${TEAMS[t].name} · ${G.match.score[t]}</th>${ex ? `<th>${def.extraName || 'Wapen'}</th>` : ''}<th>K</th><th>D</th><th>Punten</th></tr>`;
    for (const a of list) h += row(a);
    h += '</table>';
  }
  return h;
}

// ---------------- HUD ----------------
const feedEl = () => $('feed');
function addFeedText(t) { const d = document.createElement('div'); d.className = 'kf'; d.textContent = t; feedEl().prepend(d); setTimeout(() => d.remove(), 5000); }
function addFeed(k, v, wkey, head) {
  const d = document.createElement('div'); d.className = 'kf' + (k === player || v === player ? ' me' : '');
  const nm = a => a ? `<b style="color:${TEAMS[a.team].css}">${a.name}</b>` : '';
  d.innerHTML = k && k !== v ? `${nm(k)} <i>${itemName(wkey)}${head ? ' ⌖' : ''}</i> ${nm(v)}` : `${nm(v)} <i>${wkey ? itemName(wkey) : 'viel'}</i>`;
  feedEl().prepend(d); setTimeout(() => d.classList.add('out'), 5000); setTimeout(() => d.remove(), 5600);
  while (feedEl().children.length > 6) feedEl().lastChild.remove();
}
let popT = 0;
// ---------------- rapport en aartsvijand ----------------
function trackKill(killer, victim, wkey) {
  const R = G.rep; if (!R) return;
  if (killer === player && victim !== player) { R.wk[wkey] = (R.wk[wkey] || 0) + 1; R.kills.push({ x: victim.pos.x, z: victim.pos.z }); R.best = Math.max(R.best, player.streak || 0); }
  if (victim === player) R.deaths.push({ x: player.pos.x, z: player.pos.z });
  const bot = killer === player ? victim : victim === player ? killer : null;
  if (!bot || !G.bots.includes(bot)) return;
  const r = G.vs.get(bot) || { k: 0, d: 0 }; G.vs.set(bot, r);
  if (victim === player) { r.k++;
    if (!G.nemesis && r.k - r.d >= 3) { G.nemesis = bot; setTimeout(() => banner('👑 AARTSVIJAND', `${bot.name} heeft je ${r.k}× uitgeschakeld · wraak = +200`), 600); }
  } else { r.d++;
    if (bot === G.nemesis) { G.nemesis = null; r.k = 0; r.d = 0; player.score += 200; R.revenge++; setTimeout(() => { popup('+200 WRAAK OP JE AARTSVIJAND'); sfx('streak'); }, 350); }
  }
}
function renderReport() {
  const R = G.rep; if (!R) { $('endReport').innerHTML = ''; return; }
  const acc = R.shots ? Math.round(R.hits / R.shots * 100) : 0, bw = Object.entries(R.wk).sort((a, b) => b[1] - a[1])[0];
  const nem = [...G.vs.entries()].sort((a, b) => (b[1].k - b[1].d) - (a[1].k - a[1].d))[0];
  const tile = (v, l) => `<div class="rt"><b>${v}</b><small>${l}</small></div>`;
  $('endReport').innerHTML = `<div class="rtiles">${tile(acc + '%', 'Raak')}${tile(R.heads, 'Hoofdschoten')}${tile(Math.round(R.dmg), 'Schade')}${tile(R.best, 'Langste reeks')}${tile(bw ? itemName(bw[0]) + ' · ' + bw[1] : '—', 'Beste wapen')}${tile(R.bangs, 'Door muren')}${nem && nem[1].k >= 2 ? tile(nem[0].name + ' · ' + nem[1].k + '×', 'Aartsvijand') : ''}${R.revenge ? tile(R.revenge, 'Wraak') : ''}</div><canvas id="repMap" width="230" height="230"></canvas>`;
  const c = $('repMap'), g = c.getContext('2d'), b = W.bounds, src = miniBase.c, sc = Math.min(c.width / src.width, c.height / src.height), ox = (c.width - src.width * sc) / 2, oy = (c.height - src.height * sc) / 2;
  g.fillStyle = 'rgba(8,12,18,0.85)'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, ox, oy, src.width * sc, src.height * sc);
  const P = p => [ox + (p.x - b.x0) * miniBase.S * sc, oy + (p.z - b.z0) * miniBase.S * sc];
  for (const k of R.kills) { const [x, y] = P(k); g.fillStyle = '#5dff8a'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
  for (const d of R.deaths) { const [x, y] = P(d); g.strokeStyle = '#ff4a3a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); }
  g.fillStyle = '#cfd8e2'; g.font = '11px system-ui'; g.fillText('● kills   ✕ doodgegaan', 8, c.height - 8);
}
function popup(t) { const p = $('popup'); p.textContent = t; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); }
function banner(a, b) { const e = $('banner'); e.innerHTML = `<b>${a}</b>${b ? `<span>${b}</span>` : ''}`; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
G.onHitMarker = (head, kill) => {
  const h = $('hitm'); h.className = ''; void h.offsetWidth; h.className = 'show' + (kill ? ' kill' : head ? ' head' : '');
  sfx(head ? 'head' : 'hit');
};
G.onPlayerHurt = from => {
  const d = document.createElement('div'); d.className = 'dmg';
  const dx = from.x - player.pos.x, dz = from.z - player.pos.z, ang = Math.atan2(-dx, -dz) - player.yaw;
  d.style.transform = `translate(-50%,-50%) rotate(${-ang}rad)`; $('dmgs').appendChild(d); setTimeout(() => d.remove(), 1300);
};
let mini, miniBase;
function buildMinimap() {
  const b = W.bounds, S = 6, c = document.createElement('canvas'); c.width = (b.x1 - b.x0) * S; c.height = (b.z1 - b.z0) * S;
  const g = c.getContext('2d'); g.fillStyle = 'rgba(14,20,28,0.82)'; g.fillRect(0, 0, c.width, c.height);
  const sorted = W.boxes.slice().sort((a, b2) => a.y1 - b2.y1);
  for (const x of sorted) {
    const h = x.y1 - x.y0; if (x.y0 < -1 && x.y1 < 0.2) continue;
    if (x.floor && x.y1 > 1) g.fillStyle = 'rgba(90,110,130,0.55)';
    else if (x.floor) continue;
    else if (h > 1.3 && x.y0 < 2) g.fillStyle = 'rgba(190,210,230,0.85)';
    else if (h > 0.6) g.fillStyle = 'rgba(120,140,160,0.7)';
    else continue;
    g.fillRect((x.x0 - b.x0) * S, (x.z0 - b.z0) * S, Math.max(1, (x.x1 - x.x0) * S), Math.max(1, (x.z1 - x.z0) * S));
  }
  miniBase = { c, S }; mini = $('mini');
}
// DOM alleen aanpassen als de waarde echt verandert (scheelt veel haperingen op iPad/Safari)
let miniT = 0;
function setT(el, v) { v = String(v); if (el._t !== v) { el._t = v; el.textContent = v; } }
function setV(el, p, v) { v = String(v); const k = '_v' + p; if (el[k] !== v) { el[k] = v; el.style.setProperty(p, v); } }
function setS(el, p, v) { v = String(v); const k = '_s' + p; if (el[k] !== v) { el[k] = v; el.style[p] = v; } }
function drawMinimap() {
  const ctx = mini.getContext('2d'), w = mini.width, b = W.bounds, S = miniBase.S, zoom = w / (38 * S);
  ctx.save(); ctx.clearRect(0, 0, w, w);
  ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(8,12,18,0.75)'; ctx.fillRect(0, 0, w, w);
  ctx.translate(w / 2, w / 2); ctx.rotate(player.yaw); ctx.scale(zoom, zoom);
  ctx.translate(-(player.pos.x - b.x0) * S, -(player.pos.z - b.z0) * S);
  ctx.drawImage(miniBase.c, 0, 0);
  for (const a of G.actors) {
    if (!a.alive || a === player) continue;
    const enemy = a.team !== player.team; if (enemy && !(G.time - (a.lastShot || -9) < (player.perk('spotter') ? 4 : 1.6) && !a.quiet) && !(G.scan && G.scan[player.team] > G.time && !(a.perks && a.perks.includes('spook'))) && !(a.pingUntil > G.time)) continue;
    ctx.fillStyle = enemy ? '#ff5a3a' : TEAMS[a.team].css; ctx.beginPath(); ctx.arc((a.pos.x - b.x0) * S, (a.pos.z - b.z0) * S, 5 / zoom * 2, 0, Math.PI * 2); ctx.fill();
  }
  // doelen van de spelmodus
  const om = G.match && G.match.def && G.match.def.minimap ? G.match.def.minimap(G.match) : [];
  for (const o of om) { ctx.strokeStyle = o.c; ctx.lineWidth = 3 / zoom * 2; ctx.beginPath(); ctx.arc((o.p.x - b.x0) * S, (o.p.z - b.z0) * S, Math.max(o.r * S, 6 / zoom * 2), 0, Math.PI * 2); ctx.stroke();
    if (o.t) { ctx.save(); ctx.translate((o.p.x - b.x0) * S, (o.p.z - b.z0) * S); ctx.rotate(-player.yaw); ctx.fillStyle = o.c; ctx.font = `bold ${Math.round(14 / zoom * 2)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.t, 0, 0); ctx.restore(); } }
  ctx.restore();
  // speler-pijl
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(w / 2, w / 2 - 14); ctx.lineTo(w / 2 + 9, w / 2 + 10); ctx.lineTo(w / 2, w / 2 + 5); ctx.lineTo(w / 2 - 9, w / 2 + 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 - 3, 0, Math.PI * 2); ctx.stroke();
}
const tagEls = new Map(); const pv = new V3();
function updateAware() {
  let el = $('aware'); if (!el) { el = document.createElement('div'); el.id = 'aware'; el.className = 'aware'; $('dmgs').appendChild(el); }
  let best = null, bd = 1e9;
  if (player.alive && player.perk('bewust')) for (const b of G.bots) if (b.alive && b.team !== player.team && b.target === player && b.seen) { const d = b.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = b; } }
  if (!best) { setS(el, 'display', 'none'); return; }
  const ang = Math.atan2(-(best.pos.x - player.pos.x), -(best.pos.z - player.pos.z)) - player.yaw;
  setS(el, 'display', 'block'); el.style.transform = `translate(-50%,-50%) rotate(${(-ang).toFixed(2)}rad)`;
}
function updateHUD() {
  updateAware();
  const M = G.match, P = player, S = P.slot, Wp = P.W;
  setT($('sA'), M.score[0]); setT($('sB'), M.score[1]);
  setS($('bA'), 'width', (M.score[0] / M.limit * 100) + '%'); setS($('bB'), 'width', (M.score[1] / M.limit * 100) + '%');
  const t = Math.max(0, Math.ceil(M.def.clock ? M.def.clock(M) : M.time)); setT($('timer'), `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  setT($('wname'), Wp.name); setT($('amag'), S.mag); setT($('ares'), S.reserve);
  $('amag').classList.toggle('low', S.mag <= Wp.mag * 0.25);
  setS($('hpb'), 'width', P.hp + '%'); setS($('shb'), 'width', Math.round(P.shield / SHIELD * 100) + '%');
  setS($('vig'), 'opacity', P.alive ? clamp((80 - P.hp) / 50, 0, 1) : 0); $('vig').classList.toggle('crit', P.alive && P.hp < 40);
  const hint = P.alive && P.travHint ? P.travHint : P.alive && P.reloadT < 0 && S.mag <= Wp.mag * 0.25 ? (S.reserve > 0 ? 'HERLADEN' : 'GEEN MUNITIE') : '';
  setT($('hint'), hint);
  // dynamisch richtkruis: opening volgt de spreiding
  const spr = lerp(Wp.spread[0], Wp.spread[1], P.adsK) * (Math.hypot(P.vel.x, P.vel.z) > 1 ? 1.35 : 1) * (P.onGround ? 1 : 2.2) + P.bloom;
  const px = Math.tan(spr * Math.PI / 180) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2;
  const cr = $('cross'); setV(cr, '--g', Math.round(Math.max(6, px)) + 'px'); setS(cr, 'opacity', P.alive ? (1 - P.adsK) * (P.sprinting ? 0.15 : 1) : 0);
  if (P.alive) setT($('respawn'), ''); else setT($('respawn'), M.def.noRespawn ? 'Je kijkt mee tot de volgende ronde' : `Terug in ${Math.max(0, P.respawnAt - G.time).toFixed(1)}`);
  // namen boven teamgenoten
  for (const a of G.bots) {
    let el = tagEls.get(a); if (!el) { el = document.createElement('div'); el.className = 'tag'; $('tags').appendChild(el); tagEls.set(a, el); }
    const nem = a === G.nemesis && a.alive && player.alive && a.pos.distanceTo(player.pos) < 45 && W.los(cam.position, pv.set(a.pos.x, a.pos.y + 1.6, a.pos.z));
    const et = a.alive && a.team !== player.team && M.def.enemyTag ? M.def.enemyTag(a) : '';
    const etShow = et && player.alive && a.pos.distanceTo(player.pos) < 55 && (a._tagT > G.time - 0.25 ? a._tagV : (a._tagT = G.time, a._tagV = W.los(cam.position, pv.set(a.pos.x, a.pos.y + 1.6, a.pos.z))));
    const show = a.alive && (a.team === player.team || nem || etShow);
    if (show) { pv.set(a.pos.x, a.pos.y + 2.05, a.pos.z).project(cam); if (pv.z > 1) { setS(el, 'display', 'none'); continue; }
      setS(el, 'display', 'block'); setT(el, a.team !== player.team && !nem ? et : (nem ? '👑 ' + a.name : a.name) + (M.def.tag ? M.def.tag(a) : '')); setS(el, 'color', nem ? '#ffd24a' : TEAMS[a.team].css); setS(el, 'transform', `translate(${(pv.x + 1) / 2 * innerWidth}px,${(1 - pv.y) / 2 * innerHeight}px) translate(-50%,-100%)`); }
    else setS(el, 'display', 'none');
  }
  if (++miniT % 3 === 0) drawMinimap();
  { const def = M.def, h = def.hud ? def.hud(M) : ''; if (h !== updateHUD.oh) { updateHUD.oh = h; $('obj').innerHTML = h; } }
  updateMarks(cam);
  const showBoard = I.board || (I.pad && I.pad.buttons[8] && I.pad.buttons[8].pressed);
  $('board').classList.toggle('show', !!showBoard); if (showBoard) $('board').innerHTML = boardHTML();
}
addEventListener('keydown', e => { if (e.code === 'Tab' && G.state === 'play') { I.board = true; e.preventDefault(); } });
addEventListener('keyup', e => { if (e.code === 'Tab') I.board = false; });

// ---------------- abilities: HUD, gloed en effecten ----------------
function updateGlow() {
  for (const b of G.bots) b.S.setGlow(b.alive && b.team !== player.team && player.alive && b.pingUntil > G.time);
}
function updateAbilityHUD() {
  const P = player, k = P.kit; if (!k) return;
  const slot = (id, s, defs) => {
    const el = $(id), d = defs[s.key];
    setT(el.querySelector('.ic'), d.icon); setT(el.querySelector('.n'), s.n);
    setV(el, '--p', Math.round((s.n >= s.max ? 1 : s.prog) * 360) + 'deg'); el.classList.toggle('empty', s.n === 0);
    el.classList.toggle('c4', s.key === 'c4' && k.c4.length > 0);
  };
  slot('eqTac', k.tac, TACS); slot('eqLeth', k.leth, LETHS);
  { const M = G.settings.padMap; setT($('kTac'), 'Q · ' + PAD_NAMES[M.tac]); setT($('kLeth'), 'G · ' + PAD_NAMES[M.leth]); setT($('ultKey'), CHARS[k.char].ab.toUpperCase() + ' · Z · ' + PAD_NAMES[M.ult]); }
  if (isTouch) { setT($('tTac').firstChild, TACS[k.tac.key].icon); setT($('tLeth').firstChild, k.c4.length ? '💥' : LETHS[k.leth.key].icon); $('tUlt').classList.toggle('act', k.ab.n >= 1); setT($('tUlt').firstChild, CHARS[k.char].abIcon); setS($('tStreak'), 'opacity', k.streaks.length ? 1 : 0.35); }
  const ch = CHARS[k.char], u = $('ult'), ab = k.ab, act = P.abFx > G.time;
  setV(u, '--p', Math.round((ab.n >= 1 ? 1 : ab.prog) * 360) + 'deg'); setV(u, '--c', ch.color);
  u.classList.toggle('ready', ab.n >= 1); u.classList.toggle('act', act);
  setT($('ultIc'), ch.abIcon); setT($('ultPct'), ab.n >= 1 ? (ab.max > 1 ? ab.n + '×' : 'KLAAR') : Math.ceil((1 - ab.prog) * ch.cd) + 's');
  // killstreaks
  let h = `<div class="ksn">${k.streak} OP RIJ</div>`;
  for (const st of STREAKS.filter(s => (player.streakSet || chosenStreaks()).includes(s.key))) { const ready = k.streaks.includes(st.key); h += `<div class="ks ${ready ? 'ready' : ''} ${k.earned.has(st.key) && !ready ? 'used' : ''}"><b>${st.icon}</b><span>${st.name}</span><i>${streakCost(player, st)}</i></div>`; }
  if (h !== updateAbilityHUD.last) { $('streaks').innerHTML = h; updateAbilityHUD.last = h; }
  // schermeffecten
  const t = G.time;
  setS($('flashOv'), 'opacity', P.flashUntil > t ? Math.min(1, (P.flashUntil - t) / 1.2) * (0.55 + 0.45 * (P.flashAmt || 1)) : 0);
  setS($('stunOv'), 'opacity', P.stunUntil > t ? Math.min(1, (P.stunUntil - t) / 1) * 0.8 : 0);
  const ov = $('ultOv'), fxA = act ? Math.min(1, (P.abFx - G.time) / 0.25) : 0; setS(ov, 'opacity', (fxA * 0.85).toFixed(2)); if (act && ov.className !== 'ov u-' + k.char) ov.className = 'ov u-' + k.char;
  let smk = 0; for (const sm of G.smokes) if (sm.r > 1) { const d = sm.p.distanceTo(cam.position) / sm.r; if (d < 1) smk = Math.max(smk, Math.min(1, (1 - d) * 2.5)); } setS($('smokeOv'), 'opacity', (smk * 0.92).toFixed(2));
  const scanA = G.scan && G.scan[P.team] > t, scanE = G.scan && G.scan[1 - P.team] > t;
  { const st = (scanA ? '<span class="ok">◬ SCANNER ACTIEF</span>' : '') + (scanE ? '<span class="bad">◬ VIJANDELIJKE SCANNER</span>' : '') + (P.stimUntil > t ? '<span class="ok">✚ STIM</span>' : ''); if (st !== updateAbilityHUD.st) { updateAbilityHUD.st = st; $('status').innerHTML = st; } }
}
G.onScanned = a => { popup(`GESCAND DOOR ${a.name.toUpperCase()}`); sfx('beep'); };
G.onPulse = n => popup(n ? `SONAR: ${n} VIJAND${n > 1 ? 'EN' : ''}` : 'SONAR: NIEMAND IN DE BUURT');
G.onResupply = () => popup('BEVOORRAAD');
function keepAb(kit, keep) { if (keep.char === kit.char) kit.ab = keep.ab; else { kit.ab.n = 0; kit.ab.prog = 0.5; } }
G.onEvent = (t, sub) => { banner(t, sub); sfx('streak'); };
G.onWallbang = () => { if (G.rep) G.rep.bangs++; };
G.onStreakEarned = s => banner(s.name.toUpperCase() + ' BESCHIKBAAR', I.mode === 'pad' ? `Druk op ${PAD_NAMES[G.settings.padMap.streak]} om te gebruiken` : isTouch ? 'Tik op de killstreak-knop' : 'Druk op X om te gebruiken');
G.onStreakUsed = (a, name) => { if (a.team === player.team) banner(a === player ? name.toUpperCase() : `${a.name}: ${name}`, ''); else banner(`VIJAND: ${name.toUpperCase()}`, name === 'Luchtaanval' ? 'Zoek dekking!' : ''); };
G.onAirstrike = () => {};
G.onFlashed = () => {}; G.onStunned = () => popup('VERDOOFD');
G.onHealed = () => popup('+60 GENEZEN'); G.onPickup = () => popup('MUNITIE OPGEPAKT'); G.onStim = () => popup('STIM');
G.onStuck = () => banner('JE ZIT VAST AAN EEN GRANAAT!', '');

// ---------------- menu's ----------------
let panel = null, focusI = 0;
function showPanel(id) {
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('show', p.id === id);
  panel = id; focusI = 0; document.body.classList.toggle('inmenu', !!id);
  if (id === 'loadout') renderLoadout(); if (id === 'settings') renderSettings(); if (id === 'chars') renderChars(); if (id === 'padmap') renderPadMap(); if (id === 'gunsmith') renderGunsmith(); if (id === 'setup') renderSetup();
  if (id === 'menu') { const M = G.settings.padMap, n = k => PAD_NAMES[M[k]]; $('padHelp').textContent = `${n('fire')} vuur · ${n('ads')} richten · ${n('sprint')} sprint · ${n('jump')} springen · ${n('crouch')} bukken/sliden (vasthouden = liggen) · ${n('melee')} mes · ${n('reload')} herladen · ${n('swap')} wisselen · ${n('tac')} tactisch · ${n('leth')} dodelijk · ${n('ult')} vaardigheid · ${n('streak')} killstreak · knoppen aan te passen bij Instellingen`; }
  if (id === 'menu') { $('playSub').textContent = `${(MODES[G.settings.mode] || MODES.tdm).name} · ${(MAPS[G.settings.map] || MAPS.nexus).name}`; $('xpv').textContent = `Level ${myLevel()} · ${G.settings.xp || 0} XP`; const c = CHARS[G.settings.char]; $('charSub').textContent = `${c.name} · ${c.role} · ${TACS[G.settings.tac].name} + ${LETHS[G.settings.leth].name}`; }
  setFocus();
}
function focusables() { return panel ? [...$(panel).querySelectorAll('.btn')].filter(e => e.getClientRects().length) : []; }
function setFocus() { const f = focusables(); if (focusI >= f.length) focusI = Math.max(0, f.length - 1); f.forEach((e, i) => e.classList.toggle('focus', i === focusI && I.mode === 'pad')); if (f[focusI] && I.mode === 'pad') { f[focusI].scrollIntoView({ block: 'nearest' }); onFocus(f[focusI]); } }
function focusEl(el) { const f = focusables(), i = f.indexOf(el); if (i >= 0) focusI = i; setFocus(); }
// wat er gebeurt als een knop focus krijgt (controller) of als je eroverheen beweegt (muis)
function onFocus(el, mouse) {
  if (panel === 'loadout') loadInfo(el);
  else if (panel === 'gunsmith') gsFocus(el, mouse);
}
document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('.btn'); if (b && panel && I.mode !== 'pad' && $(panel).contains(b)) onFocus(b, true); });
// ruimtelijke navigatie: spring naar de dichtstbijzijnde knop in de richting die je indrukt
function navMove(dir) {
  const f = focusables(), cur = f[focusI]; if (!cur) { focusI = 0; return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = -1, bs = 1e9;
  f.forEach((e, i) => {
    if (e === cur) return; const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    let main, side;
    if (dir === 'down' || dir === 'up') {
      if (dir === 'down' ? by <= ay + 3 : by >= ay - 3) return;
      main = Math.max(0, dir === 'down' ? b.top - a.bottom : a.top - b.bottom); const gap = Math.max(0, b.left - a.right, a.left - b.right); side = gap * 3 + Math.abs(bx - ax) * (gap > 0 ? 0.25 : 0.02);
    } else {
      if (dir === 'right' ? bx <= ax + 3 : bx >= ax - 3) return;
      main = Math.max(0, dir === 'right' ? b.left - a.right : a.left - b.right); const gap = Math.max(0, b.top - a.bottom, a.top - b.bottom); side = gap * 3 + Math.abs(by - ay) * (gap > 0 ? 0.25 : 0.02);
    }
    const sc = main + side; if (sc < bs) { bs = sc; best = i; }
  });
  if (best >= 0) { focusI = best; sfx('ui'); }
}
function menuNav(dir, amt) {
  if (!panel) return; const f = focusables(); if (!f.length) return;
  if (dir === 'scroll') { const sc = $(panel).querySelector('.scroll'); if (sc) sc.scrollTop += amt; return; }
  I.mode = 'pad';
  const el = f[focusI];
  if (dir === 'tabL' || dir === 'tabR') { if (panel === 'loadout') { loadTab = (loadTab + (dir === 'tabR' ? 1 : -1) + LTABS.length) % LTABS.length; sfx('swap'); renderLoadout(true); } else if (panel === 'gunsmith') gsCycleSlot(dir === 'tabR' ? 1 : -1); return; }
  if (dir === 'alt') { if (panel === 'gunsmith') gsRemove(el); return; }
  if ((dir === 'left' || dir === 'right') && el && el.dataset.k) { adjust(el.dataset.k, dir === 'right' ? 1 : -1); renderSettings(); }
  else if (panel === 'gunsmith' && dir === 'left' && el && el.dataset.opt !== undefined) { const sb = $('gsSlotList').querySelector('.slot.on'); if (sb) { sfx('ui'); return focusEl(sb); } }
  else if (panel === 'gunsmith' && dir === 'right' && el && el.dataset.gslot) { const o = $('gsOpts').querySelector('.sel') || $('gsOpts').querySelector('.btn'); if (o) { sfx('ui'); return focusEl(o); } }
  else if (dir === 'up' || dir === 'down' || dir === 'left' || dir === 'right') navMove(dir);
  else if (dir === 'ok') { audioInit(); el.click(); }
  else if (dir === 'back') { if (panel === 'gunsmith' && el && el.dataset.opt !== undefined) { const sb = $('gsSlotList').querySelector('.slot.on'); if (sb) { sfx('ui'); focusEl(sb); return; } } const b = $(panel).querySelector('[data-back]'); if (b) b.click(); }
  setFocus();
}
function pause() { if (G.state !== 'play') return; G.state = 'paused'; unlock(); showPanel('pause'); }
function resume() {
  fromRack = false; G.state = 'play'; showPanel(null); lock(canvas);
  // oefenterrein: nieuwe uitrusting meteen gebruiken
  if (G.match && G.match.def.applyOnResume && player.alive) { const S = G.settings, k = player.kit; playerLoadout(); if (k.char !== S.char || k.tac.key !== S.tac || k.leth.key !== S.leth) { const keep = { ab: k.ab, char: k.char, streaks: k.streaks }; makeKit(player, S.char, S.tac, S.leth); keepAb(player.kit, keep); player.kit.streaks = keep.streaks; } sfx('swap'); }
}
let backTo = 'menu', fromRack = false;
const actions = {
  play: () => startMatch(),
  setup: () => { backTo = panel; showPanel('setup'); const f = focusables(); focusI = Math.max(0, f.findIndex(e => e.dataset.a === 'play')); setFocus(); },
  loadout: () => { if (panel !== 'gunsmith') backTo = panel; showPanel('loadout'); },
  gsP: () => { gsKey = G.settings.primary; showPanel('gunsmith'); },
  gsS: () => { if (WEAPONS[G.settings.secondary].noAtt) return; gsKey = G.settings.secondary; showPanel('gunsmith'); },
  chars: () => { backTo = panel; showPanel('chars'); },
  settings: () => { if (panel !== 'padmap') backTo = panel; I.capture = null; showPanel('settings'); },
  padmap: () => showPanel('padmap'),
  back: () => { if (fromRack && G.state === 'paused') { fromRack = false; return resume(); } showPanel(backTo === 'pause' && G.state === 'paused' ? 'pause' : 'menu'); },
  resume: () => resume(),
  range: () => startMatch({ mode: 'range', map: 'range' }),
  quit: () => { clearRange(); document.body.classList.remove('range'); clearEvents(); clearMarks(); clearAbilities(); player.noReload = false; $('obj').innerHTML = ''; G.state = 'menu'; for (const b of G.bots) { b.alive = false; b.S.root.visible = false; } player.alive = false; $('death').classList.remove('show'); document.body.classList.remove('playing'); showPanel('menu'); },
  again: () => startMatch(),
  menu: () => actions.quit(),
  fullscreen: () => { const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen).call(d); } catch (e) {} },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { audioInit(); sfx('ui'); actions[b.dataset.a](); } });

const MODE_ICON = { tdm: '⚔', gg: '🔫', hardpoint: '◎', snd: '💣', wapenkoers: '🎯', penningjacht: '🪙' }, MAP_ICON = { nexus: '☢', haven: '⚓', kantoor: '🏢', sneeuw: '❄', medina: '🕌', station: '🚉' };
function renderSetup() {
  const S = G.settings;
  $('modeList').innerHTML = Object.entries(MODES).filter(([, m]) => !m.hidden).map(([k, m]) => `<div class="btn card ${S.mode === k ? 'sel' : ''}" data-mode="${k}"><div class="cico">${MODE_ICON[k] || ''}</div><b>${m.name}</b><small>${m.desc}</small></div>`).join('');
  $('mapList').innerHTML = Object.entries(MAPS).filter(([, m]) => !m.hidden).map(([k, m]) => `<div class="btn card ${S.map === k ? 'sel' : ''}" data-map="${k}"><div class="cico">${MAP_ICON[k] || ''}</div><b>${m.name}</b><small>${m.desc}</small></div>`).join('');
  for (const c of $('setup').querySelectorAll('[data-mode]')) c.onclick = () => { S.mode = c.dataset.mode; save(); sfx('swap'); const f = focusI; renderSetup(); focusI = f; setFocus(); };
  for (const c of $('setup').querySelectorAll('[data-map]')) c.onclick = () => { S.map = c.dataset.map; save(); sfx('swap'); const f = focusI; renderSetup(); focusI = f; setFocus(); };
}
// portret van elk personage: één keer renderen naar een plaatje
const portraits = {};
function charPortrait(key) {
  if (portraits[key] !== undefined) return portraits[key];
  try {
    const w = 220, h = 300, S = makeSoldier(player.team || 0, { havik: 'sks', ram: 'mp5', lynx: 'vector', beton: 'rpk', atlas: 'm4' }[key] || 'm4', key);
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#eef3ff', '#5a5046', 2.4)); const dl = new THREE.DirectionalLight('#fff4e4', 3.4); dl.position.set(1.6, 3, 3); sc.add(dl); const fl = new THREE.DirectionalLight('#dfe8ff', 1.4); fl.position.set(-1.5, 1, 3); sc.add(fl);
    const rim = new THREE.DirectionalLight(CHARS[key].color, 1.6); rim.position.set(-2, 1.5, -2); sc.add(rim);
    sc.add(S.root); S.root.rotation.y = 0.75;
    for (const [c, wt] of [['Idle_Loop', 1], ['Pistol_Aim_Neutral', 1]]) { const a = S.mixer.clipAction(CLIPS[c]); a.play(); a.setEffectiveWeight(wt); }
    S.mixer.update(0.6); S.root.updateMatrixWorld(true);
    const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 30); cam.position.set(0.1, 1.3, 3.9); cam.lookAt(0, 1.08, 0);
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    const buf = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); renderer.setRenderTarget(null); renderer.setClearColor(prevC, prevA); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0); portraits[key] = cv.toDataURL('image/png');
  } catch (e) { console.warn('portret', e); portraits[key] = ''; }
  return portraits[key];
}
function renderChars() {
  $('charList').innerHTML = Object.entries(CHARS).map(([k, c]) => `<div class="btn card char ${G.settings.char === k ? 'sel' : ''}" data-c="${k}" style="--cc:${c.color}">${charPortrait(k) ? `<img class="portrait" src="${charPortrait(k)}" alt="">` : ''}<div class="cico">${c.icon}</div><b>${c.name}</b><small>${c.role}</small>
    <div class="ab"><em>VAARDIGHEID · ${c.abIcon} ${c.ab.toUpperCase()}</em>${c.abDesc} <span class="cd">Oplaadtijd ${c.cd} s${c.charges ? ', ' + c.charges + ' ladingen' : ''}.</span></div><div class="ab"><em>PASSIEF</em>${c.passive}</div></div>`).join('');
  for (const c of $('chars').querySelectorAll('.char')) c.onclick = () => { G.settings.char = c.dataset.c; save(); sfx('swap'); const f = focusI; renderChars(); focusI = f; setFocus(); };
}
const wstat = W => [['Schade', W.dmg * (W.pellets || 1) / 70, Math.round(W.dmg) + (W.pellets ? '×' + W.pellets : '')], ['Vuursnelheid', (1 / W.rate) / 20, Math.round(60 / W.rate)], ['Bereik', W.range[1] / 120, Math.round(W.range[1]) + 'm'],
  ['Wendbaarheid', (W.move - 0.82) / 0.26, Math.round(W.move * 100)], ['Richtsnelheid', (0.56 - W.adsTime) / 0.44, Math.round(W.adsTime * 1000) + 'ms'], ['Controle', 1 - (W.rec[0] + W.rec[1] * 0.7) / 5.6, Math.round(100 - (W.rec[0] + W.rec[1] * 0.7) / 5.6 * 100)], ['Magazijn', W.mag / 75, W.mag]];
function attLine(k) { const a = chosenAtt(k), n = Object.entries(a).map(([s, id]) => ATT[s].list[id].name); return n.length ? n.join(' · ') : 'geen attachments'; }
const statBars = (W, n = 7) => `<div class="sts">${wstat(W).slice(0, n).map(([nm, v, t]) => `<div class="st"><span>${nm}</span><i style="width:${Math.round(clamp(v, 0.05, 1) * 70)}px"></i><em style="font-style:normal;margin-left:6px">${t}</em></div>`).join('')}</div>`;
const LTABS = [['w', 'WAPENS'], ['u', 'GRANATEN'], ['p', 'PERKS'], ['k', 'KILLSTREAKS']];
let loadTab = 0;
function loadInfo(el) {
  const S = G.settings, d = el.dataset; let h = '';
  if (d.w && WEAPONS[d.w]) { const k = d.w, W = WEAPONS[k]; h = `<b>${W.name}</b> · ${W.cls}${W.noAtt ? '' : ` · wapenlevel ${weaponLevel(k)} · ${attLine(k)}`}${statBars(W.noAtt ? W : wstats(k, chosenAtt(k)), 5)}`; }
  else if (d.w && (TACS[d.w] || LETHS[d.w])) { const x = TACS[d.w] || LETHS[d.w]; h = `<b>${x.icon} ${x.name}</b> · ${x.desc} · oplaadtijd ${x.regen} s · ingedrukt houden om te richten`; }
  else if (d.perk) { const p = PERKS[d.perk]; h = `<b>${p.icon} ${p.name}</b> · ${p.desc}${perkUnlocked(d.perk) ? '' : ` · <b>vrij op level ${p.lvl}</b>`}`; }
  else if (d.ks) { const k = STREAKS.find(x => x.key === d.ks); h = `<b>${k.icon} ${k.name}</b> · ${k.kills} kills · ${k.desc}`; }
  else if (d.a === 'gsP' || d.a === 'gsS') { const k = d.a === 'gsP' ? S.primary : S.secondary; h = `<b>${WEAPONS[k].name} aanpassen</b> · kies tot 5 onderdelen: vizier, monding, loop, laser, kolf, grepen, munitie, magazijn en trekker`; }
  else if (d.tab) h = I.mode === 'pad' ? 'Wissel van tabblad met <b>L1</b> en <b>R1</b>' : 'Kies een tabblad';
  else h = 'Kies je uitrusting. Wijzigingen gelden bij je volgende spawn.';
  if ($('loadInfo').innerHTML !== h) $('loadInfo').innerHTML = h;
}
function renderLoadout(tabSwitch) {
  const S = G.settings, lv = myLevel(), T = LTABS[loadTab][0];
  $('lvlTag').textContent = `LEVEL ${lv}` + (S.unlockAll ? ' · ALLES VRIJ' : '');
  $('loadTabs').innerHTML = `<span class="tk">L1</span>` + LTABS.map(([id, n], i) => `<div class="btn tab ${i === loadTab ? 'on' : ''}" data-tab="${i}">${n}</div>`).join('') + `<span class="tk">R1</span>`;
  const nAtt = k => Object.keys(chosenAtt(k)).length;
  const wcard = (k, slot) => { const W = WEAPONS[k]; return `<div class="btn mc ${S[slot] === k ? 'sel' : ''}" data-w="${k}" data-slot="${slot}"><b>${W.name}</b><small>${W.cls}</small>${W.noAtt ? '<span class="lv">&nbsp;</span>' : `<span class="lv">LV ${weaponLevel(k)} · ${nAtt(k)}/5</span>`}</div>`; };
  const ecard = (k, d, slot) => `<div class="btn mc ${S[slot] === k ? 'sel' : ''}" data-w="${k}" data-slot="${slot}"><b><span class="ico">${d.icon}</span>${d.name}</b><small>Oplaadtijd ${d.regen} s</small></div>`;
  let h = '';
  if (T === 'w') {
    h = `<div class="sec">PRIMAIR WAPEN</div><div class="g4">${PRIMARIES.map(k => wcard(k, 'primary')).join('')}</div>
      <div class="btn gsb2" data-a="gsP">⚙ ${WEAPONS[S.primary].name} AANPASSEN <span class="cnt">${nAtt(S.primary)}/5</span><small>${attLine(S.primary)}</small></div>
      <div class="sec">SECUNDAIR WAPEN</div><div class="g4">${SECONDARIES.map(k => wcard(k, 'secondary')).join('')}
      ${WEAPONS[S.secondary].noAtt ? '<div></div>' : `<div class="btn gsb2" data-a="gsS" style="flex-direction:column;align-items:flex-start;gap:2px">⚙ ${WEAPONS[S.secondary].name} AANPASSEN <span class="cnt">${nAtt(S.secondary)}/5</span></div>`}</div>`;
  } else if (T === 'u') {
    h = `<div class="colz" style="grid-template-columns:1fr 1fr"><div><div class="sec">TACTISCH · ${PAD_NAMES[S.padMap.tac] || 'L1'} / Q</div>${Object.entries(TACS).map(([k, d]) => ecard(k, d, 'tac')).join('')}</div>
      <div><div class="sec">DODELIJK · ${PAD_NAMES[S.padMap.leth] || 'R1'} / G</div>${Object.entries(LETHS).map(([k, d]) => ecard(k, d, 'leth')).join('')}</div></div>`;
  } else if (T === 'p') {
    const perks = chosenPerks();
    h = `<div class="colz" style="grid-template-columns:repeat(3,1fr)">${PERK_SLOTS.map((nm, i) => `<div><div class="sec">PERK ${i + 1} · ${nm.toUpperCase()}</div>` +
      Object.entries(PERKS).filter(([, p]) => p.slot === i).map(([id, p]) => { const ok = perkUnlocked(id);
        return `<div class="btn mc ${perks[i] === id ? 'sel' : ''} ${ok ? '' : 'lock'}" data-perk="${id}"><b><span class="ico">${p.icon}</span>${p.name}</b>${ok ? '' : `<span class="lv">LEVEL ${p.lvl}</span>`}</div>`; }).join('') + '</div>').join('')}</div>`;
  } else {
    const ks = chosenStreaks();
    h = `<div class="sec">KILLSTREAKS · kies er 3 (${ks.length}/3)</div><div class="g4">${STREAKS.map(k => `<div class="btn mc ${ks.includes(k.key) ? 'sel' : ''}" data-ks="${k.key}"><b><span class="ico">${k.icon}</span>${k.name}</b><small>${k.kills} kills</small></div>`).join('')}</div>`;
  }
  $('loadBody').innerHTML = h;
  const re = () => { save(); sfx('swap'); const f = focusables(), el = f[focusI], key = el && (el.dataset.w || el.dataset.perk || el.dataset.ks); renderLoadout(); if (key) { const n = $('loadBody').querySelector(`[data-w="${key}"],[data-perk="${key}"],[data-ks="${key}"]`); if (n) return focusEl(n); } setFocus(); };
  for (const c of $('loadTabs').querySelectorAll('[data-tab]')) c.onclick = () => { loadTab = +c.dataset.tab; sfx('swap'); renderLoadout(true); };
  for (const c of $('loadBody').querySelectorAll('[data-slot]')) c.onclick = () => { S[c.dataset.slot] = c.dataset.w; re(); };
  for (const c of $('loadBody').querySelectorAll('[data-perk]')) c.onclick = () => { const id = c.dataset.perk; if (!perkUnlocked(id)) { sfx('empty'); return; } const p = chosenPerks(); p[PERKS[id].slot] = id; S.perks = p; re(); };
  for (const c of $('loadBody').querySelectorAll('[data-ks]')) c.onclick = () => { let k = chosenStreaks(); const id = c.dataset.ks;
    if (k.includes(id)) { if (k.length <= 1) return; k = k.filter(x => x !== id); } else { k.push(id); if (k.length > 3) k.shift(); } S.streaks = k; re(); };
  if (tabSwitch) { const sel = $('loadBody').querySelector('.sel') || $('loadBody').querySelector('.btn'); if (sel) focusEl(sel); else setFocus(); }
  else { const f = focusables(); if (f[focusI]) loadInfo(f[focusI]); }
}
function chosenStreaks() { const k = (G.settings.streaks || ['scan', 'mortar', 'napalm']).filter(x => STREAKS.some(s => s.key === x)); return k.length ? k.slice(0, 3) : STREAKS.slice(0, 3).map(s => s.key); }
// ---------------- wapen aanpassen ----------------
let gsKey = 'm4', gsSlot = null;
function gsCur() { const S = G.settings; S.att = S.att || {}; const c = S.att[gsKey] = S.att[gsKey] || {}; if (c.grip && !c.under) { c.under = c.grip; } delete c.grip; return c; }
function gsStatsHTML(hypo) {
  const k = gsKey, B = WEAPONS[k], cur = chosenAtt(k), base = wstat(wstats(k, cur)), now = wstat(wstats(k, hypo || cur));
  return base.map(([n, v], i) => { const v2 = now[i][1], a = clamp(Math.min(v, v2), 0.03, 1), b = clamp(Math.max(v, v2), 0.03, 1);
    return `<div class="st"><span>${n}</span><div class="bw"><i style="width:${Math.round(a * 100)}%;background:var(--blue)"></i>${Math.abs(v2 - v) > 0.004 ? `<i class="${v2 > v ? 'up' : 'dn'}" style="left:${Math.round(a * 100)}%;width:${Math.round((b - a) * 100)}%"></i>` : ''}</div><em>${now[i][2]}</em></div>`; }).join('');
}
function gsFocus(el, mouse) {
  const d = el.dataset;
  if (d.gslot && d.gslot !== gsSlot && !mouse) { gsSlot = d.gslot; gsRenderOpts(); for (const b of $('gsSlotList').children) b.classList.toggle('on', b.dataset.gslot === gsSlot); }
  if (d.opt !== undefined) { const hy = Object.assign({}, chosenAtt(gsKey)); if (d.opt) hy[gsSlot] = d.opt; else delete hy[gsSlot]; $('gsStats').innerHTML = gsStatsHTML(hy);
    const a = d.opt && ATT[gsSlot].list[d.opt]; $('gsMsg').innerHTML = a ? `<b>${a.name}</b> · ${a.desc}${attUnlocked(gsKey, d.opt) ? '' : ` · <b>vrij op wapenlevel ${a.lv}</b>`}` : `Geen ${ATT[gsSlot].name.toLowerCase()}: standaard`; }
  else { $('gsStats').innerHTML = gsStatsHTML(); $('gsMsg').innerHTML = I.mode === 'pad' ? `✕ kiezen · ◀ ▶ tussen plekken en onderdelen · ${PAD_NAMES[2]} onderdeel eraf · L1/R1 vorige/volgende plek` : 'Kies een plek links en een onderdeel rechts. Maximaal 5 onderdelen.'; }
}
function gsRenderSlots() {
  const k = gsKey, cur = chosenAtt(k), sl = slotsFor(k);
  if (!sl.includes(gsSlot)) gsSlot = sl[0];
  $('gsSlotList').innerHTML = sl.map(s => { const id = cur[s]; return `<div class="btn slot ${s === gsSlot ? 'on' : ''} ${id ? 'has' : 'none'}" data-gslot="${s}"><em>${ATT[s].icon} ${ATT[s].name.toUpperCase()}</em><b>${id ? ATT[s].list[id].name : 'Geen'}</b></div>`; }).join('');
  for (const c of $('gsSlotList').querySelectorAll('[data-gslot]')) c.onclick = () => { gsSlot = c.dataset.gslot; for (const b of $('gsSlotList').children) b.classList.toggle('on', b === c); gsRenderOpts(); const sel = $('gsOpts').querySelector('.sel') || $('gsOpts').querySelector('.btn'); if (sel && I.mode === 'pad') focusEl(sel); };
  $('gsCount').textContent = `${Object.keys(cur).length}/5 ONDERDELEN`;
}
function gsRenderOpts() {
  const k = gsKey, cur = chosenAtt(k), sl = gsSlot; if (!sl) { $('gsOpts').innerHTML = ''; return; }
  $('gsOpts').innerHTML = `<div class="sec">${ATT[sl].name.toUpperCase()}</div><div class="btn opt2 ${!cur[sl] ? 'sel' : ''}" data-opt=""><b>Geen</b><small>Standaard</small></div>` +
    attOptions(k, sl).map(id => { const a = ATT[sl].list[id], ok = attUnlocked(k, id);
      return `<div class="btn opt2 ${cur[sl] === id ? 'sel' : ''} ${ok ? '' : 'lock'}" data-opt="${id}"><b>${a.name}${a.own ? `<span class="own">${WEAPONS[k].name.toUpperCase()}</span>` : ''}</b><small>${a.desc}</small>${ok ? '' : `<span class="lv">WAPENLEVEL ${a.lv}</span>`}</div>`; }).join('');
  for (const c of $('gsOpts').querySelectorAll('[data-opt]')) c.onclick = () => gsPick(c.dataset.opt);
}
function gsPick(id) {
  const k = gsKey, sl = gsSlot, cur = gsCur(), now = chosenAtt(k);
  if (id && !attUnlocked(k, id)) { sfx('empty'); $('gsMsg').innerHTML = `<b>Nog op slot</b> · vrij op wapenlevel ${ATT[sl].list[id].lv}`; return; }
  if (id && !now[sl] && Object.keys(now).length >= MAX_ATT) { sfx('empty'); $('gsMsg').innerHTML = '<b>Maximaal 5 onderdelen.</b> Haal eerst ergens iets af (kies "Geen" of druk op ' + PAD_NAMES[2] + ').'; return; }
  // opgeslagen keuzes die niet meer gelden opruimen, zodat het tellen klopt
  for (const s of Object.keys(cur)) if (now[s] !== cur[s]) delete cur[s];
  if (id) cur[sl] = id; else delete cur[sl];
  save(); sfx('swap'); gsRefresh(true);
}
function gsRemove(el) { if (!el) return; const s = el.dataset.gslot || (el.dataset.opt !== undefined ? gsSlot : null); if (!s) return; const cur = gsCur(); if (cur[s]) { delete cur[s]; save(); sfx('swap'); gsSlot = s; gsRefresh(true); } }
function gsCycleSlot(d) { const sl = slotsFor(gsKey); if (!sl.length) return; gsSlot = sl[(sl.indexOf(gsSlot) + d + sl.length) % sl.length]; sfx('ui'); gsRenderSlots(); gsRenderOpts(); const b = $('gsSlotList').querySelector('.slot.on'); if (b) focusEl(b); }
function gsRefresh(keepFocus) {
  const f = focusables(), el = f[focusI], wasOpt = el && el.dataset.opt !== undefined, wasSlot = el && el.dataset.gslot;
  gsRenderSlots(); gsRenderOpts(); $('gsStats').innerHTML = gsStatsHTML(); gsPreviewSet(gsKey, chosenAtt(gsKey));
  if (keepFocus) { const n = wasOpt ? $('gsOpts').querySelector('.sel') : wasSlot ? $('gsSlotList').querySelector(`[data-gslot="${wasSlot}"]`) : null; if (n) return focusEl(n); }
  setFocus();
}
function renderGunsmith() {
  const S = G.settings, k = gsKey, B = WEAPONS[k], l = weaponLevel(k), x = wxp(k);
  $('gsTitle').textContent = `${B.name} AANPASSEN`;
  const prog = l >= WMAX ? 1 : (x - wxpFor(l)) / (wxpFor(l + 1) - wxpFor(l));
  $('gsLvl').innerHTML = `${KLASSE_NAAM[KLASSE[k]] || B.cls} · WAPENLEVEL ${l}${l >= WMAX ? ' (max)' : ` · ${x - wxpFor(l)} / ${wxpFor(l + 1) - wxpFor(l)} XP tot level ${l + 1}`}${S.unlockAll ? ' · alles vrijgespeeld' : ''}<div class="bar"><i style="width:${Math.round(prog * 100)}%"></i></div>`;
  gsSlot = null; gsRefresh(false);
  const first = $('gsSlotList').querySelector('.btn'); if (first) focusEl(first);
}
// 3D-voorbeeld van het wapen met de gekozen onderdelen
const gsPrev = { scene: null, cam: null, pivot: null, gun: null, t: 0, ck: '' };
function gsPreviewSet(k, att) {
  if (!gsPrev.scene) {
    const sc = gsPrev.scene = new THREE.Scene(); sc.environment = env; sc.environmentIntensity = 1.5;
    sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x30343c, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 3.2); dl.position.set(2, 3, 4); sc.add(dl); const rl = new THREE.DirectionalLight(0x6fb8ff, 1.2); rl.position.set(-3, 1, -2); sc.add(rl);
    gsPrev.cam = new THREE.PerspectiveCamera(28, 2, 0.01, 20); gsPrev.pivot = new THREE.Group(); sc.add(gsPrev.pivot);
  }
  const ck = k + '|' + Object.entries(att || {}).map(e => e.join(':')).join(','); if (ck === gsPrev.ck) return; gsPrev.ck = ck;
  if (gsPrev.gun) { gsPrev.pivot.remove(gsPrev.gun); gsPrev.gun.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }
  const g = buildGun(k, true, att); const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  g.position.sub(c); gsPrev.gun = g; gsPrev.pivot.add(g); gsPrev.sz = sz;
}
function renderGsPreview(dt) {
  const el = $('gsView'), r = el.getBoundingClientRect(); if (!gsPrev.gun || r.width < 20) return false;
  gsPrev.t += dt; gsPrev.pivot.rotation.set(0.12 + Math.sin(gsPrev.t * 0.4) * 0.05, Math.PI / 2 + Math.sin(gsPrev.t * 0.35) * 0.55, 0);
  const H = window.innerHeight, cam2 = gsPrev.cam; cam2.aspect = r.width / r.height; cam2.updateProjectionMatrix();
  { const vf = cam2.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam2.aspect), sz = gsPrev.sz, d = Math.max(sz.y * 0.5 / Math.tan(vf), sz.z * 0.5 / Math.tan(hf)) * 1.18 + sz.x; cam2.position.set(0, d * 0.06, d); cam2.lookAt(0, 0, 0); }
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  renderer.setClearColor(0x0b1119, 1); renderer.clear();
  renderer.setViewport(r.left, H - r.bottom, r.width, r.height); renderer.setScissor(r.left, H - r.bottom, r.width, r.height); renderer.setScissorTest(true);
  renderer.setClearColor(0x16202c, 1); renderer.clear(); renderer.render(gsPrev.scene, cam2);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, window.innerWidth, window.innerHeight); renderer.setClearColor(cc, ca);
  return true;
}
const OPTS = [
  ['sens', 'Muisgevoeligheid', 'range', 0.2, 3, 0.1], ['padSens', 'Controller-gevoeligheid', 'range', 0.3, 2.5, 0.1], ['touchSens', 'Touch-gevoeligheid', 'range', 0.3, 2.5, 0.1],
  ['adsSens', 'Richten: ijzer / red dot / holo', 'range', 0.3, 1.6, 0.05], ['adsAcog', 'Richten: 2x / 3x vizier', 'range', 0.3, 1.6, 0.05], ['adsScope', 'Richten: sluipschutterskijker', 'range', 0.3, 1.6, 0.05], ['fov', 'Gezichtsveld (FOV)', 'range', 65, 105, 1],
  ['assist', 'Richthulp (controller/touch)', 'bool'], ['invertY', 'Y-as omkeren', 'bool'], ['sound', 'Geluid', 'bool'],
  ['gfx', 'Graphics', 'list', ['laag', 'normaal', 'hoog']], ['diff', 'Moeilijkheid bots', 'list', ['easy', 'normal', 'hard']],
  ['events', 'Kaart-events (alarm, storm, stroomstoring, kraan)', 'bool'], ['unlockAll', 'Alles vrijgespeeld (om te testen)', 'bool'],
  ['testStreaks', 'Killstreaks testen (elke kill = alle gekozen streaks)', 'bool'],
];
const LBL = { easy: 'Makkelijk', normal: 'Normaal', hard: 'Moeilijk', laag: 'Laag', normaal: 'Normaal', hoog: 'Hoog' };
function adjust(k, d) {
  const o = OPTS.find(x => x[0] === k), S = G.settings;
  if (o[2] === 'range') S[k] = +clamp(+(S[k] + d * o[5]).toFixed(2), o[3], o[4]).toFixed(2);
  else if (o[2] === 'bool') S[k] = !S[k];
  else { const l = o[3]; S[k] = l[(l.indexOf(S[k]) + d + l.length) % l.length]; }
  save(); sfx('ui');
  if (k === 'sound') setVolume(); if (k === 'gfx') applyGfx(); if (k === 'fov') { cam.fov = S.fov; cam.updateProjectionMatrix(); }
}
function renderSettings() {
  const S = G.settings, val = o => o[2] === 'range' ? (o[5] < 1 ? S[o[0]].toFixed(o[5] < 0.1 ? 2 : 1) : S[o[0]]) : o[2] === 'bool' ? (S[o[0]] ? 'Aan' : 'Uit') : LBL[S[o[0]]] || S[o[0]];
  $('optList').innerHTML = OPTS.map(o => `<div class="btn opt" data-k="${o[0]}"><span>${o[1]}</span><span class="ctl"><i data-d="-1">◀</i><b>${val(o)}</b><i data-d="1">▶</i></span></div>`).join('');
  for (const el of $('optList').querySelectorAll('.opt')) el.onclick = e => { const d = e.target.dataset.d ? +e.target.dataset.d : 1; adjust(el.dataset.k, d); const f = focusI; renderSettings(); focusI = f; setFocus(); };
}
function renderPadMap() {
  const S = G.settings, M = S.padMap;
  const pre = Object.keys(PAD_PRESETS).find(k => PAD_ACTIONS.every(([a]) => PAD_PRESETS[k][a] === M[a]));
  $('padPresets').innerHTML = [['standaard', 'Standaard'], ['tactisch', 'Tactisch (bukken op R3)']].map(([k, n]) => `<div class="btn ${pre === k ? 'sel' : ''}" data-pre="${k}">${n}</div>`).join('');
  $('padList').innerHTML = PAD_ACTIONS.map(([a, n]) => `<div class="btn opt ${I.capture && padWait === a ? 'wait' : ''}" data-pa="${a}"><span>${n}</span><span class="ctl"><b>${I.capture && padWait === a ? 'Druk op een knop…' : PAD_NAMES[M[a]]}</b></span></div>`).join('');
  for (const el of $('padPresets').querySelectorAll('[data-pre]')) el.onclick = () => { S.padMap = Object.assign({}, PAD_PRESETS[el.dataset.pre]); save(); sfx('swap'); const f = focusI; renderPadMap(); focusI = f; setFocus(); };
  for (const el of $('padList').querySelectorAll('[data-pa]')) el.onclick = () => {
    padWait = el.dataset.pa;
    I.capture = i => { if (i >= 0) { const a = padWait, old = M[a]; for (const [o] of PAD_ACTIONS) if (o !== a && M[o] === i) M[o] = old; M[a] = i; save(); sfx('swap'); } padWait = null; const f = focusI; renderPadMap(); focusI = f; setFocus(); };
    const f = focusI; renderPadMap(); focusI = f; setFocus();
  };
}
let padWait = null;
function updatePadBadge() {
  const b = $('padBadge');
  if (I.padConnected) { b.innerHTML = `🎮 <b>${I.padName}</b> verbonden`; b.className = 'on'; }
  else b.innerHTML = isTouch ? '🎮 Koppel je PlayStation-controller via Bluetooth en druk op een knop' : '🎮 Controller? Sluit aan en druk op een knop · Muis + toetsenbord werkt ook';
}

// ---------------- hoofdlus ----------------
let menuT = 0;
let frameNo = 0;
function frame() {
  requestAnimationFrame(frame);
  clock.update(); const rawDt = clock.getDelta(), dt = Math.min(0.05, rawDt); adaptQuality(rawDt);
  if (!renderer.shadowMap.autoUpdate && (++frameNo % 3 === 0)) renderer.shadowMap.needsUpdate = true;
  pollInput(dt);
  document.body.classList.toggle('pad', I.mode === 'pad'); document.body.classList.toggle('touch', isTouch && I.mode !== 'pad');
  if (I.pause) { if (G.state === 'play') pause(); else if (G.state === 'paused' && panel === 'pause') resume(); }
  if (G.hold && G.state === 'play') { player.updateCam && player.viewmodel(0); updateHUD(); updateAbilityHUD(); }
  else if (G.state === 'play') {
    G.time += dt;
    for (const a of G.actors) if (a.kit) updateKit(a, dt);
    player.update(dt);
    for (const b of G.bots) b.update(dt);
    updateAbilities(dt); updateGlow(); updateEvents(dt);
    updateMatch(dt);
    if (G.state === 'play') { updateHUD(); updateAbilityHUD(); }
  } else if (G.state === 'menu' || G.state === 'end' || G.state === 'loading') {
    // langzame camerarit over de kaart als achtergrond
    menuT += dt * 0.05; { const b = W.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, rx = (b.x1 - b.x0) * 0.4, rz = (b.z1 - b.z0) * 0.4; cam.position.set(cx + Math.cos(menuT) * rx, 13, cz + Math.sin(menuT) * rz); cam.rotation.set(0, 0, 0); cam.lookAt(cx, 1.5, cz); }
    cam.fov = 60; cam.updateProjectionMatrix();
    for (const b of G.bots) if (b.dead) b.update(dt);
  }
  if (W.reactorGlow) W.reactorGlow.rotation && (W.reactorGlow.rotation.y += dt * 0.6);
  updateFx(G.state === 'paused' ? 0 : dt);
  if (panel === 'gunsmith' && renderGsPreview(dt)) return;
  renderer.clear(); renderer.render(scene, cam);
  if ((G.state === 'play' || G.state === 'paused') && player.alive && !G.ctrl) { renderer.clearDepth(); renderer.render(player.vmScene, player.vmCam); }
}
window.addEventListener('error', e => { const d = $('err'); if (d) { d.textContent = 'Fout: ' + e.message; d.style.display = 'block'; } });
// Foutmelding op het laadscherm tonen in plaats van eeuwig te blijven hangen
let bootDone = false;
function showBootError(msg) {
  if (bootDone) return;
  const t = $('ltxt'); t.style.color = '#ff8a7a'; t.style.letterSpacing = '0'; t.style.maxWidth = '86vw'; t.style.textAlign = 'center';
  t.textContent = 'Er ging iets mis: ' + msg + ' (' + (t.dataset.step || '') + ')';
  if (!$('lretry')) { const b = document.createElement('button'); b.id = 'lretry'; b.textContent = 'Opnieuw proberen'; b.style.cssText = 'padding:12px 22px;font:600 15px system-ui;border-radius:10px;border:0;background:#3fa9ff;color:#fff'; b.onclick = () => location.reload(); $('loading').appendChild(b); }
}
window.addEventListener('error', e => showBootError(e.message || String(e.error)));
window.addEventListener('unhandledrejection', e => showBootError((e.reason && (e.reason.message || e.reason)) + ''));
setTimeout(() => { if (!bootDone) showBootError('laden duurt te lang'); }, 45000);
boot().then(() => { bootDone = true; }, e => showBootError((e && e.message) || String(e)));
// hulp voor testen in de console
import * as PM from './player.js';
import * as AB from './abilities.js';
window.__bf = { G, actions, I, PM, THREE, AB, charPortrait, makeSoldier, CLIPS, nav: (d, x) => menuNav(d, x), focused: () => { const f = focusables()[focusI]; return f ? f.textContent.trim().slice(0, 40) : null; }, get panel() { return panel; }, get renderer() { return renderer; }, get scene() { return scene; } };
window.__bf.sim = (n, dt = 1 / 30) => { for (let i = 0; i < n && G.state === 'play'; i++) { G.time += dt; for (const a of G.actors) if (a.kit) updateKit(a, dt); player.update(dt); for (const b of G.bots) b.update(dt); updateAbilities(dt); updateEvents(dt); updateMatch(dt); updateFx(dt); } };
