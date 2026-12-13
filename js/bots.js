// AI-soldaten met eigen speelstijl: zien, horen, onthouden, dekking zoeken, uitrusting gebruiken en samenwerken.
import * as THREE from 'three';
import { G, V3, clamp, lerp, damp, rand, pick, angDiff, SHIELD } from './util.js';
import { WEAPONS } from './guns.js';
import { makeSoldier, setSoldierWeapon, CLIPS } from './models.js';
import { fireBullet, makeNoise, applyDamage } from './combat.js';
import { shot, sfx } from './audio.js';
import { muzzleFlash } from './fx.js';
import { makeKit, mods, useTac, useLeth, useAbility, useStreak, activeC4 } from './abilities.js';

const D = Math.PI / 180;
export const DIFF = {
  easy: { react: [0.65, 1.05], err: 8.5, settle: 1.05, turn: 3, spread: 2.7, burst: [2, 5], fov: 100 },
  normal: { react: [0.42, 0.75], err: 6, settle: 0.75, turn: 4.2, spread: 1.8, burst: [3, 7], fov: 120 },
  hard: { react: [0.26, 0.46], err: 3.8, settle: 0.5, turn: 6, spread: 1.3, burst: [4, 9], fov: 140 },
};
// speelstijlen: elk een eigen personage, uitrusting en gedrag
// perks per speelstijl
const BOT_PERKS = { rusher: ['taai', 'licht', 'stil'], camper: ['explo', 'vast', 'bewust'], sniper: ['masker', 'vast', 'spook'], flanker: ['taai', 'licht', 'stil'],
  tactician: ['explo', 'snel', 'spotter'], medic: ['taai', 'snel', 'bewust'], hunter: ['aaseter', 'licht', 'spotter'], anchor: ['explo', 'hardline', 'bewust'],
  sneak: ['taai', 'licht', 'spook'], allround: ['taai', 'snel', 'spotter'] };
const BASE = { chase: 0.5, flank: 0.3, hold: 0, follow: 0, crouch: 0.25, strafe: 1, retreat: 0.3, hear: 36, tacUse: 0.4, lethUse: 0.4, aim: 1, push: false, coverReload: false, sprint: false };
export const STYLES = {
  rusher: { name: 'Bestormer', desc: 'rent recht op gevechten af', char: 'ram', w: ['mp5', 'vector', 'm870'], tac: 'stun', leth: 'semtex', chase: 0.95, flank: 0.15, crouch: 0.05, strafe: 1.3, retreat: 0, hear: 42, tacUse: 0.7, lethUse: 0.6, push: true, sprint: true },
  camper: { name: 'Kampeerder', desc: 'ligt op de loer achter zijn muur', char: 'beton', w: ['m4', 'ak', 'rpk'], tac: 'smoke', leth: 'c4', chase: 0.1, flank: 0, hold: 1, holdPref: 'cover', holdTime: [25, 45], crouch: 0.85, strafe: 0.1, retreat: 0.35, hear: 26, tacUse: 0.3, lethUse: 0.5, coverReload: true, aim: 0.85 },
  sniper: { name: 'Uitkijk', desc: 'houdt lange lijnen vanaf hoge plekken', char: 'havik', w: ['sks', 'sks', 'l96'], tac: 'smoke', leth: 'knife', chase: 0.15, hold: 1, holdPref: 'high', holdTime: [20, 35], crouch: 0.5, strafe: 0.3, retreat: 0.4, hear: 30, aim: 0.7, coverReload: true },
  flanker: { name: 'Flankeerder', desc: 'loopt om via tunnel en loopbruggen', char: 'flits', w: ['mp5', 'vector', 'm4'], tac: 'flash', leth: 'frag', chase: 0.8, flank: 0.9, crouch: 0.1, retreat: 0.25, hear: 38, tacUse: 0.5, lethUse: 0.5, sprint: true },
  tactician: { name: 'Tacticus', desc: 'gooit eerst granaten, dan pas naar binnen', char: 'atlas', w: ['m4', 'ak'], tac: 'flash', leth: 'frag', chase: 0.6, flank: 0.4, crouch: 0.3, strafe: 0.8, retreat: 0.4, hear: 35, tacUse: 1, lethUse: 0.9, coverReload: true },
  medic: { name: 'Hospik', desc: 'blijft bij teamgenoten en geneest ze', char: 'atlas', w: ['mp5', 'm4'], tac: 'medic', leth: 'thermite', chase: 0.4, follow: 1, crouch: 0.2, strafe: 0.8, retreat: 0.45, hear: 32, tacUse: 0.8, coverReload: true },
  hunter: { name: 'Jager', desc: 'volgt elk geluid tot hij je vindt', char: 'lynx', w: ['m4', 'mp5'], tac: 'stim', leth: 'knife', chase: 1, flank: 0.3, crouch: 0.15, retreat: 0.2, hear: 55, tacUse: 0.6, lethUse: 0.7, sprint: true },
  anchor: { name: 'Verdediger', desc: 'houdt het midden vast', char: 'beton', w: ['rpk', 'ak'], tac: 'smoke', leth: 'c4', chase: 0.25, hold: 1, holdPref: 'mid', holdTime: [15, 25], crouch: 0.4, strafe: 0.6, retreat: 0.4, hear: 30, coverReload: true },
  sneak: { name: 'Sluiper', desc: 'piekt, schiet en verdwijnt weer', char: 'lynx', w: ['m4', 'mp5', 'sks'], quiet: true, tac: 'stim', leth: 'semtex', chase: 0.5, flank: 0.6, crouch: 0.5, strafe: 0.7, retreat: 0.6, hear: 35, coverReload: true },
  allround: { name: 'Allrounder', desc: 'doet van alles een beetje', char: 'havik', w: ['m4', 'ak', 'mp5', 'vector', 'm870'], tac: 'stun', leth: 'frag', chase: 0.6, flank: 0.35, retreat: 0.3, hear: 38, tacUse: 0.5, lethUse: 0.5 },
};
for (const k in STYLES) STYLES[k] = Object.assign({ key: k }, BASE, STYLES[k]);

const LO = ['Idle_Loop', 'Jog_Fwd_Loop', 'Jog_Bwd_Loop', 'Jog_Left_Loop', 'Jog_Right_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop'];
const UP = ['Pistol_Aim_Up', 'Pistol_Aim_Neutral', 'Pistol_Aim_Down'];
const R = 0.34;

export class Bot {
  constructor(team, name, styleKey) {
    const st = this.st = STYLES[styleKey];
    Object.assign(this, { isPlayer: false, name, team, pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, hp: 100, alive: false, height: 1.75,
      kills: 0, deaths: 0, score: 0, lastHit: -9, streak: 0 });
    this.weaponKey = pick(st.w); this.mag = WEAPONS[this.weaponKey].mag;
    this.perks = BOT_PERKS[styleKey] || ['taai', 'snel', 'spotter'];
    this.S = this.soldier = makeSoldier(team, this.weaponKey, st.char); G.scene.add(this.S.root); this.S.root.visible = false;
    makeKit(this, st.char, st.tac, st.leth);
    const m = this.S.mixer, A = this.act = {};
    for (const c of LO) { const a = m.clipAction(CLIPS[c + '_lo']); a.play(); a.setEffectiveWeight(0); A[c] = a; }
    for (const c of UP) { const a = m.clipAction(CLIPS[c + '_up']); a.play(); a.setEffectiveWeight(0); A[c] = a; }
    A.sprintUp = m.clipAction(CLIPS.Sprint_Loop_up); A.sprintUp.play(); A.sprintUp.setEffectiveWeight(0);
    A.reload = m.clipAction(CLIPS.Pistol_Reload_up); A.reload.setLoop(THREE.LoopOnce); A.reload.clampWhenFinished = true;
    A.hit = m.clipAction(CLIPS.Hit_Chest_up); A.hit.setLoop(THREE.LoopOnce);
    A.death = [m.clipAction(CLIPS.Death01), m.clipAction(CLIPS.Death02)]; for (const d of A.death) { d.setLoop(THREE.LoopOnce); d.clampWhenFinished = true; }
    this.mem = new Map(); this.target = null; this.path = null; this.pi = 0; this.goal = null; this.think = rand(0, 0.2); this.sense = rand(0, 0.15);
    this.strafe = 0; this.strafeT = 0; this.crouch = false; this.burst = 0; this.nextShot = 0; this.reloadT = -1; this.aimErr = new THREE.Vector2();
    this.seenT = 0; this.stuckT = 0; this.lastPos = new V3(); this.lookYaw = 0; this.sprint = false; this.alert = 0; this.mode = null; this.phase = rand(0, 6);
  }
  get D() { return DIFF[G.settings.diff] || DIFF.normal; }
  spawn(s) {
    this.pos.set(s.x, s.y, s.z); this.vel.set(0, 0, 0); this.yaw = this.lookYaw = s.yaw; this.pitch = 0; this.hp = 100; this.shield = SHIELD; this.alive = true; this.mag = WEAPONS[this.weaponKey].mag;
    this.reloadT = -1; this.trav = null; this.target = null; this.mem.clear(); this.path = null; this.goal = null; this.crouch = false; this.alert = 0; this.lastHit = -9;
    this.mode = null; this.hold = null; this.commit = null; this.pushUntil = 0;
    this.nextShot = 0; this.meleeCd = 0; this.reactAt = 0; this.lastShot = -9; this.burst = 0; this.seen = false; this.turnTo = null;
    const S = this.S; S.root.visible = true; S.root.position.copy(this.pos); S.root.rotation.y = this.yaw + Math.PI;
    for (const d of this.act.death) { d.stop(); } this.act.reload.stop();
    this.dead = false;
  }
  setWeapon(k) { this.weaponKey = k; setSoldierWeapon(this.S, k); this.mag = WEAPONS[k].mag; }
  eye(out = new V3()) { return out.set(this.pos.x, this.pos.y + (this.crouch ? 1.12 : 1.6), this.pos.z); }
  onHurt(dmg, attacker) {
    if (attacker && attacker.pos && attacker !== this) { this.remember(attacker, true); this.alert = 3; if (!this.target) this.turnTo = attacker; }
    const h = this.act.hit; h.reset(); h.setEffectiveWeight(0.6); h.play();
    this.think = Math.min(this.think, 0.05);
  }
  hear(actor) {
    if (actor.pos.distanceTo(this.pos) > this.st.hear) return;
    if (!this.mem.has(actor) || !this.mem.get(actor).vis) this.remember(actor, false, 0.6);
    this.alert = Math.max(this.alert, 1.5); if (!this.target) this.turnTo = actor;
  }
  remember(a, vis, conf = 1) { const m = this.mem.get(a) || { a }; m.pos = a.pos.clone(); m.t = G.time; m.vis = vis; m.conf = conf; this.mem.set(a, m); }
  freshest(maxAge) { let n = null; for (const [a, m] of this.mem) if (a.alive && G.time - m.t < maxAge && (!n || m.t > n.t)) n = m; return n; }
  die(killer) {
    this.alive = false; this.dead = true; this.deathT = G.time;
    const A = this.act; for (const k of [...LO, ...UP]) A[k].setEffectiveWeight(0); A.sprintUp.setEffectiveWeight(0); A.reload.stop(); A.hit.stop();
    const d = pick(A.death); d.reset(); d.setEffectiveWeight(1); d.play();
    this.S.setGlow(false);
  }

  update(dt) {
    const S = this.S;
    if (!this.alive) {
      if (this.dead) { S.mixer.update(dt); if (G.time - this.deathT > 3.2) S.root.visible = false; }
      return;
    }
    const Dd = this.D, md = mods(this);
    const blind = this.flashUntil > G.time;
    this.sense -= dt; if (this.sense <= 0) { this.sense = 0.12; if (blind) { this.target = null; this.seen = false; } else this.perceive(Dd); }
    this.think -= dt; if (this.think <= 0) { this.think = rand(0.28, 0.45); this.decide(); }
    this.alert = Math.max(0, this.alert - dt);
    if (G.time - this.lastHit > (this.perks && this.perks.includes('taai') ? 2.5 : 4) && this.hp < 100) this.hp = Math.min(100, this.hp + 40 * dt);
    // --- richten ---
    const tg = this.target, eye = this.eye();
    let wantYaw = this.lookYaw, wantPitch = 0;
    if (tg) {
      const aimP = this.aimPoint(tg), d = aimP.sub(eye);
      wantYaw = Math.atan2(-d.x, -d.z); wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      // fout die langzaam wegzakt (eerste schoten zitten er naast)
      this.aimErr.multiplyScalar(Math.exp(-dt / (Dd.settle * this.st.aim)));
      if (tg.isPlayer && (Math.hypot(tg.vel.x, tg.vel.z) > 5 || tg.slideT > 0)) this.aimErr.x += rand(-1, 1) * dt * 0.06;
      wantYaw += this.aimErr.x; wantPitch += this.aimErr.y;
    } else if (this.turnTo && this.turnTo.pos) { const d = this.turnTo.pos.clone().sub(this.pos); wantYaw = Math.atan2(-d.x, -d.z); if (Math.abs(angDiff(this.yaw, wantYaw)) < 0.1) this.turnTo = null; }
    if (blind) wantYaw = this.yaw + Math.sin(G.time * 3 + this.phase) * 0.6;
    const turn = Dd.turn * (tg ? 1 : 0.7) * md.look * dt;
    this.yaw += clamp(angDiff(this.yaw, wantYaw), -turn, turn); this.pitch += clamp(wantPitch - this.pitch, -turn, turn);
    // --- vuren ---
    if (this.reloadT >= 0) { this.reloadT -= dt; if (this.reloadT < 0) this.mag = WEAPONS[this.weaponKey].mag; }
    // vlak bij een vijand: mesaanval in plaats van schieten
    if (tg && !tg.isDrone && this.seen && G.time > this.reactAt && G.time > (this.meleeCd || 0) && Math.hypot(tg.pos.x - this.pos.x, tg.pos.z - this.pos.z) < 1.5 && Math.abs(tg.pos.y - this.pos.y) < 1) {
      this.meleeCd = G.time + 1.1; this.nextShot = G.time + 0.5; sfx('throw', this.pos);
      applyDamage(tg, 90, this, 'body', tg.pos.clone().sub(this.pos).normalize(), 'melee');
    }
    else if (this.reloadT >= 0) {}
    else if (tg && this.seen && G.time > this.reactAt && this.mag > 0) {
      const err = Math.abs(angDiff(this.yaw, wantYaw)) + Math.abs(wantPitch - this.pitch);
      if (err < 0.08 && G.time >= this.nextShot) this.fire(tg, Dd, md);
    }
    if (this.mag <= 0 && this.reloadT < 0) this.startReload(md);
    this.move(dt, Dd, md);
    this.animate(dt);
  }
  aimPoint(t) {
    if (t.isDrone) return t.pos.clone().add(new V3(0, 0.25, 0));
    const y = t.pos.y + (t.height || 1.75) * (this.headAim ? 0.9 : 0.7);
    return new V3(t.pos.x, y, t.pos.z);
  }
  perceive(Dd) {
    const eye = this.eye(), fwdYaw = this.yaw; let best = null, bs = 1e9, bSmoke = false;
    // scanner van het eigen team: iedereen ongeveer bekend
    if (G.scan && G.scan[this.team] > G.time && Math.random() < 0.15) for (const a of G.actors) if (a.alive && a.team !== this.team && !a.isDrone && !(a.perks && a.perks.includes('spook'))) { const m = this.mem.get(a); if (!m || G.time - m.t > 1.5) this.remember(a, false, 0.55); }
    for (const a of G.actors) {
      if (!a.alive || a.team === this.team) continue;
      const head = a.isDrone ? a.pos.clone().add(new V3(0, 0.25, 0)) : new V3(a.pos.x, a.pos.y + a.height - 0.2, a.pos.z), d = head.clone().sub(eye), dist = d.length();
      if (dist > (G.visRange || 70)) continue;
      const ang = Math.abs(angDiff(fwdYaw, Math.atan2(-d.x, -d.z)));
      const fov = (this.alert > 0 ? 200 : Dd.fov) * D / 2;
      const close = dist < (a.kit && a.kit.char === 'lynx' ? 1.4 : 3.5);
      let vis = false;
      if (ang < fov || close) { vis = G.world.los(eye, head) || (!a.isDrone && G.world.los(eye, new V3(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z))); }
      if (vis) {
        const notice = dist < (a.prone ? 12 : 25) || Math.random() < (a.prone ? 0.18 : a.crouched ? 0.35 : 0.7) || (this.mem.get(a) && this.mem.get(a).vis);
        if (notice) { this.remember(a, true); const s = dist * (a === this.target ? 0.6 : 1) * (a.isDrone ? 1.6 : 1); if (s < bs) { bs = s; best = a; bSmoke = false; } }
      } else {
        const m = this.mem.get(a); if (m) m.vis = false;
        // in de rook: alleen als de bot net weet dat je daar zit (gezien of gehoord), dan schiet hij er slecht gericht in
        if (m && G.time - m.t < 2.5 && (ang < fov || close) && G.world.losRaw && G.world.losRaw(eye, head)) { const s = dist * 1.4 + 6; if (s < bs) { bs = s; best = a; bSmoke = true; } }
      }
    }
    this.smokeTgt = !!best && bSmoke;
    if (best !== this.target) {
      if (best) { this.reactAt = G.time + rand(...Dd.react) * (this.alert > 0 ? 0.6 : 1) * (this.hold && this.hold.arrived ? 0.75 : 1); const e = Dd.err * D * this.st.aim; this.aimErr.set(rand(-e, e), rand(-e * 0.6, e * 0.4)); this.burst = 0; this.headAim = Math.random() < 0.2; }
      this.target = best;
    }
    this.seen = !!best; if (best) { this.seenT = G.time; this.turnTo = null; }
  }
  setPath(p) { this.goal = p.clone(); this.path = G.world.path(this.pos, p); this.pi = 1; }
  // dichtstbijzijnde plek zonder zichtlijn naar de dreiging
  findCover(threat) {
    const W = G.world, L = W.losRaw || W.los, te = new V3(threat.pos.x, threat.pos.y + 1.5, threat.pos.z); let best = null, bs = 1e9, n = 0;
    for (const nd of W.nav) {
      const dx = nd.x - this.pos.x, dz = nd.z - this.pos.z, d2 = dx * dx + dz * dz; if (d2 > 100 || d2 < 2 || Math.abs(nd.y - this.pos.y) > 1.5) continue;
      if (n++ > 60) break;
      const p = new V3(nd.x, nd.y + 1.4, nd.z); if (L(p, te)) continue;
      const s = Math.sqrt(d2) - Math.min(8, p.distanceTo(te)) * 0.4; if (s < bs) { bs = s; best = new V3(nd.x, nd.y, nd.z); }
    }
    return best;
  }
  enemyCenter() { const c = new V3(); let n = 0; for (const a of G.actors) if (a.alive && a.team !== this.team && !a.isDrone) { c.add(a.pos); n++; } return n ? c.divideScalar(n) : new V3(this.team ? -24 : 24, 0, 0); }
  decide() {
    const st = this.st, W = G.world, k = this.kit, t = G.time;
    if (this.flashUntil > t) { this.path = null; return; }
    const tg = this.target;
    // vaardigheid van het personage
    if (k.ab.n > 0 && !this.trav && !(this.stunUntil > t)) this.useAb(tg);
    // killstreaks direct inzetten
    if (k.streaks.length) { const m = this.freshest(10), pt = m ? m.pos.clone() : this.enemyCenter(); useStreak(this, pt); }
    // genezen
    if (k.tac.n > 0 && k.tac.key === 'stim' && this.hp < 50 && t - this.lastHit < 3) useTac(this);
    if (k.tac.n > 0 && k.tac.key === 'medic') {
      for (const a of G.actors) if (a.alive && !a.isDrone && a.team === this.team && a.hp < 60 && a.pos.distanceTo(this.pos) < 10 && Math.random() < st.tacUse) { useTac(this, a.pos.clone().lerp(this.pos, 0.4)); break; }
    }
    // terugtrekken naar dekking bij weinig leven (of herladen onder vuur)
    const threat = tg || (this.lastAttacker && this.lastAttacker.alive && t - this.lastHit < 3 && this.lastAttacker.pos ? this.lastAttacker : null);
    const lowHp = st.retreat && this.hp < st.retreat * 100;
    const reloadExposed = st.coverReload && this.reloadT >= 0 && tg;
    if ((lowHp || reloadExposed) && threat && this.mode !== 'retreat') {
      const c = this.findCover(threat);
      if (c) { this.mode = 'retreat'; this.retreatT = t; this.setPath(c); this.sprint = true;
        if (k.tac.key === 'smoke' && k.tac.n > 0 && Math.random() < 0.7) useTac(this, this.pos.clone().lerp(threat.pos, 0.3));
        return; }
    }
    if (this.mode === 'retreat') { if ((this.hp > 85 && this.reloadT < 0) || t - this.retreatT > 8) { this.mode = null; this.commit = null; } else { if (!tg) this.crouch = true; return; } }
    // vuurgevecht
    if (tg) {
      this.mode = 'fight'; this.goal = null; this.path = null; this.sprint = false; if (this.hold) this.hold.until += 0.4;
      const d = tg.pos.distanceTo(this.pos);
      if (!tg.isDrone) {
        if (k.leth.n > 0 && Math.random() < st.lethUse * 0.12) {
          if (k.leth.key === 'knife' && d < 16) useLeth(this, this.aimPoint(tg));
          else if (k.leth.key !== 'knife' && k.leth.key !== 'c4' && d > 7 && d < 24) useLeth(this, tg.pos.clone().add(new V3(0, 0.3, 0)));
        }
        if (k.tac.n > 0 && (k.tac.key === 'flash' || k.tac.key === 'stun') && d > 6 && d < 20 && Math.random() < st.tacUse * 0.06) useTac(this, tg.pos);
      }
      if (Math.random() < 0.25) this.crouch = Math.random() < st.crouch && d > 8;
      return;
    }
    if (this.mode === 'fight') this.mode = null;
    this.crouch = false;
    if (this.mag < WEAPONS[this.weaponKey].mag * 0.45 && this.reloadT < 0) this.startReload(mods(this));
    const known = this.freshest(st.chase > 0.6 ? 9 : 6);
    // granaten op een bekende positie voordat je naar binnen gaat
    if (known && !known.a.isDrone) {
      const d = known.pos.distanceTo(this.pos);
      if (d > 6 && d < 24 && k.tac.n > 0 && (k.tac.key === 'flash' || k.tac.key === 'stun') && Math.random() < st.tacUse * 0.35) { useTac(this, known.pos); this.pushUntil = t + 3; this.commit = { a: known.a, chase: true, t }; }
      else if (d > 7 && d < 26 && k.leth.n > 0 && (k.leth.key === 'frag' || k.leth.key === 'semtex' || k.leth.key === 'thermite') && Math.random() < st.lethUse * 0.25) useLeth(this, known.pos);
    }
    // keuze: najagen of niet (besluit blijft een paar seconden staan)
    if (known && (!this.commit || this.commit.a !== known.a || t - this.commit.t > 6)) this.commit = { a: known.a, chase: Math.random() < st.chase || this.pushUntil > t, t };
    const chase = known && this.commit && this.commit.chase;
    // doel van de spelmodus (zone, bom, bom-plek)
    const og = G.match && G.match.def && G.match.def.botGoal ? G.match.def.botGoal(this) : null;
    if (og && (!chase || og.urgent)) {
      this.mode = 'obj'; this.hold = null; const d = Math.hypot(og.pos.x - this.pos.x, og.pos.z - this.pos.z) + Math.abs(og.pos.y - this.pos.y);
      if (d > og.r) { if (!this.goal || this.goal.distanceTo(og.pos) > Math.max(1, og.r) || !this.path) this.setPath(og.pos); this.sprint = d > 14; }
      else { this.path = null; this.goal = null; this.crouch = !!og.crouch; const c = this.enemyCenter().sub(this.pos); this.lookYaw = Math.atan2(-c.x, -c.z) + Math.sin(t * 0.5 + this.phase) * 0.7; }
      return;
    }
    // Hospik: bij een teamgenoot blijven
    if (st.follow && !chase) { if (this.followAlly()) return; }
    // Kampeerder/Uitkijk/Verdediger: vaste plek innemen
    if (st.hold && !chase) { this.holdSpot(); return; }
    this.hold = null;
    if (chase) {
      this.mode = 'chase';
      let dest = known.pos;
      if (Math.random() < st.flank) {
        const near = W.hotspots.filter(h => h.distanceTo(known.pos) < 18 && h.distanceTo(this.pos) > 4 && h.distanceTo(known.pos) > 5);
        const other = near.filter(h => Math.abs(h.y - known.pos.y) > 1);
        if (other.length && Math.random() < 0.7) dest = pick(other); else if (near.length) dest = pick(near);
      }
      if (!this.goal || !this.path || this.goal.distanceTo(dest) > 3 && (this.mode !== 'chase' || this.pos.distanceTo(this.goal) < 3 || Math.random() < 0.2)) this.setPath(dest);
      this.sprint = st.sprint || this.pos.distanceTo(dest) > 15;
      return;
    }
    // rondlopen: bestormers zoeken het gevecht, de rest verkent
    this.mode = 'roam';
    if (!this.goal || !this.path || this.pos.distanceTo(this.goal) < 2.5) {
      let dest;
      if (st.push) { const c = this.enemyCenter(); dest = W.hotspots.slice().sort((a, b) => a.distanceTo(c) - b.distanceTo(c))[Math.floor(rand(0, 3))]; }
      else dest = pick(W.hotspots);
      this.setPath(dest); this.sprint = st.sprint ? true : this.pos.distanceTo(dest) > 16;
    }
  }
  useAb(tg) {
    const k = this.kit, t = G.time, W = G.world, p = this.pos, c = k.char;
    const to = e => new V3(e.pos.x - p.x, 0, e.pos.z - p.z), hd = e => Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    const free = (dir, d) => { const q = p.clone().addScaledVector(dir, d); return W.walkable(p, q) && W.clearAt(q.x, q.y + 0.5, q.y + 1.6, q.z, 0.3); };
    if (c === 'lynx') {
      // onder vuur: opzij dashen; achter een vijand aan: dichterbij dashen
      if (tg && t - this.lastHit < 0.6 && Math.random() < 0.7) { const d = to(tg).normalize(), side = new V3(-d.z, 0, d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        if (free(side, 5.5)) useAbility(this, { dir: side }); else if (free(side.negate(), 5.5)) useAbility(this, { dir: side }); }
      else if (!tg && this.mode === 'chase' && this.path && this.path[this.pi] && Math.random() < 0.25) { const n = this.path[this.pi], d = new V3(n.x - p.x, 0, n.z - p.z); if (d.lengthSq() > 0.01 && free(d.normalize(), 5.5)) useAbility(this, { dir: d }); }
    } else if (c === 'ram') {
      if (tg && !tg.isDrone && hd(tg) < 9 && hd(tg) > 2 && Math.abs(tg.pos.y - p.y) < 0.6 && W.walkable(p, tg.pos) && Math.random() < 0.6) useAbility(this, { dir: to(tg) });
    } else if (c === 'flits') {
      const ceil = W.ceilingAt(p.x, p.z, 0.3, p.y + 2) > p.y + 5;
      if (ceil && tg && this.hp < 55 && t - this.lastHit < 1 && Math.random() < 0.6) { const d = to(tg).normalize().negate(); useAbility(this, { dir: d }); }
      else if (ceil && !tg && this.mode === 'chase') { const m = this.freshest(6); if (m && m.pos.y - p.y > 2 && hd(m) < 7) useAbility(this, { dir: to(m) }); }
    } else if (c === 'havik') {
      if (!tg && (!this.freshest(3) || this.mode === 'chase' || (this.hold && this.hold.arrived)) && Math.random() < 0.3) useAbility(this);
    } else if (c === 'atlas') {
      const low = this.hp < 70 || k.leth.n === 0 || k.tac.n === 0 || G.actors.some(a => a.alive && a !== this && !a.isDrone && a.team === this.team && a.hp < 60 && a.pos.distanceTo(p) < 6);
      const team = G.actors.filter(a => a.alive && a !== this && !a.isDrone && a.team === this.team && a.pos.distanceTo(p) < 8).length;
      if (!tg && t - this.lastHit > 1.5 && (low || (team >= 1 && Math.random() < 0.12))) useAbility(this);
    } else if (c === 'beton') {
      const h = this.hold;
      if (tg && !tg.isDrone && hd(tg) > 7 && (t - this.lastHit < 1.5 || (h && h.arrived)) && Math.random() < 0.7) { if (useAbility(this, { dir: to(tg) })) { this.crouch = true; this.wallT = t; } }
      else if (!tg && h && h.arrived && !h.wall) { h.wall = true; useAbility(this, { dir: new V3(-Math.sin(h.yaw), 0, -Math.cos(h.yaw)) }); }
    }
  }
  followAlly() {
    let best = null, bd = 1e9;
    for (const a of G.actors) if (a.alive && a !== this && !a.isDrone && a.team === this.team && !(a.st && a.st.follow)) { const d = a.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = a; } }
    if (!best) return false;
    this.mode = 'follow'; this.buddy = best;
    const back = new V3(Math.sin(best.yaw), 0, Math.cos(best.yaw)).multiplyScalar(3);
    const p = best.pos.clone().add(back);
    if (bd > 4.5) { if (!this.goal || this.goal.distanceTo(p) > 2.5 || !this.path) this.setPath(p); this.sprint = bd > 12; }
    else { this.path = null; this.goal = null; this.lookYaw = best.yaw + Math.sin(G.time * 0.6 + this.phase) * 0.5; }
    return true;
  }
  holdSpot() {
    const st = this.st, W = G.world, t = G.time;
    if (!this.hold || t > this.hold.until) {
      let c = W.hotspots.slice();
      if (st.holdPref === 'high') c = c.filter(h => h.y > 2);
      else if (st.holdPref === 'mid') c = c.filter(h => { const t = W.prog(h); return t > 0.3 && t < 0.7 && h.y > -1; });
      else c = c.filter(h => { const t = W.prog(h); return this.team === 0 ? t > 0.1 && t < 0.6 : t > 0.4 && t < 0.9; });
      // niet op dezelfde plek als een teamgenoot
      c = c.filter(h => !G.bots.some(b => b !== this && b.team === this.team && b.hold && b.hold.spot.distanceTo(h) < 4));
      if (!c.length) c = W.hotspots.slice();
      const spot = pick(c).clone().add(new V3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5)));
      const n = W.nearestNode(spot); if (n) spot.set(n.x, n.y, n.z);
      this.hold = { spot, until: t + rand(...st.holdTime) + this.pos.distanceTo(spot) / 4, arrived: false, c4: false };
      this.setPath(spot); this.sprint = this.pos.distanceTo(spot) > 12;
    }
    this.mode = 'hold';
    const h = this.hold;
    if (!h.arrived && this.pos.distanceTo(h.spot) < 1.4) {
      h.arrived = true; this.path = null; this.goal = null;
      const c = this.enemyCenter(); const d = c.sub(this.pos); h.yaw = Math.atan2(-d.x, -d.z);
      const m = this.freshest(20); if (m) { const dd = m.pos.clone().sub(this.pos); h.yaw = Math.atan2(-dd.x, -dd.z); }
      // C4 bij de ingang leggen
      if (this.kit.leth.key === 'c4' && this.kit.leth.n > 0 && !activeC4(this)) { const p = this.pos.clone().add(new V3(-Math.sin(h.yaw) * 4, 0.2, -Math.cos(h.yaw) * 4)); useLeth(this, p); }
    }
    if (h.arrived) { this.crouch = Math.random() < st.crouch ? true : this.crouch; this.lookYaw = h.yaw + Math.sin(t * 0.45 + this.phase) * 0.55; }
  }
  startTrav(n, m) { const l = n.links && n.links.get(m); if (!l) return false; this.trav = { pts: l.pts, i: 0, speed: l.speed, kind: l.kind }; if (l.kind === 'zip') sfx('zip', this.pos); return true; }
  // ladder op/af of over een zipline
  travel(dt) {
    const T = this.trav, p = this.pos, q = T.pts[T.i], d = q.clone().sub(p), L = d.length(), step = T.speed * dt;
    if (L <= step) { p.copy(q); T.i++; if (T.i >= T.pts.length) { this.trav = null; this.pi++; if (this.path && this.pi >= this.path.length) { this.path = null; this.think = 0; } } }
    else p.addScaledVector(d, step / L);
    if (L > 0.05 && Math.hypot(d.x, d.z) > 0.3) this.lookYaw = Math.atan2(-d.x, -d.z);
    this.vel.set(0, 0, 0); this.vy = 0; this.height = 1.75; this.crouched = this.crouch = false; this.stuckT = 0; this.lastPos.copy(p);
  }
  move(dt, Dd, md) {
    if (this.trav) { this.travel(dt); return; }
    const W = G.world, p = this.pos, st = this.st; let wx = 0, wz = 0, speed = 0;
    const blind = this.flashUntil > G.time;
    if (blind) { const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); wx = rx * Math.sin(G.time * 2 + this.phase); wz = rz * Math.sin(G.time * 2 + this.phase); speed = 1.2; }
    else if (this.target && this.mode !== 'retreat') {
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(0.5, 1.4); this.strafe = this.crouch || st.strafe < 0.3 ? 0 : pick([-1, -1, 0, 1, 1]); }
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const nx = p.x + rx * this.strafe * 0.6, nz = p.z + rz * this.strafe * 0.6, g = W.groundAt(nx, nz, 0.2, p.y + 0.45);
      if (Math.abs(g - p.y) > 0.5 || !W.clearAt(nx, p.y + 0.5, p.y + 1.6, nz, 0.3)) this.strafe *= -1;
      wx = rx * this.strafe; wz = rz * this.strafe; speed = this.crouch ? 0 : 2.6 * st.strafe;
      const dist = this.target.pos.distanceTo(p);
      const wr = (WEAPONS[this.weaponKey].range || [20, 40])[1] * 0.85;
      if ((st.push && dist > 6) || (dist > Math.min(30, wr) && !this.crouch && (!st.hold || dist > wr * 1.4))) { const d = this.target.pos.clone().sub(p).setY(0).normalize(); wx += d.x * 0.9; wz += d.z * 0.9; speed = st.push ? 4.4 : 3.2; this.crouch = false; }
      this.lookYaw = this.yaw;
    } else if (this.path && this.pi < this.path.length) {
      if (this.pi > 0) { const pv = this.path[this.pi - 1], nx = this.path[this.pi]; if (pv.links && pv.links.has(nx) && Math.hypot(pv.x - p.x, pv.z - p.z) < 1.6 && Math.abs(pv.y - p.y) < 1) { this.startTrav(pv, nx); return; } }
      while (this.pi + 1 < this.path.length && Math.random() < 0.3 && W.walkable(p, this.path[this.pi + 1]) && Math.abs(this.path[this.pi + 1].y - p.y) < 0.3) this.pi++;
      const n = this.path[this.pi], dx = n.x - p.x, dz = n.z - p.z, L = Math.hypot(dx, dz);
      if (L < 0.45 && Math.abs(n.y - p.y) < 1.2) this.pi++;
      else { wx = dx / L; wz = dz / L; speed = this.sprint ? 6.2 : 4.3; }
      // vooruit kijken, of richten op waar de vijand vermoedelijk zit (hoeken checken)
      const known = this.mode === 'chase' && this.freshest(6);
      if (known && known.pos.distanceTo(p) < 22) { const d = known.pos.clone().sub(p); this.lookYaw = Math.atan2(-d.x, -d.z); speed = Math.min(speed, 3.6); }
      else if (speed) this.lookYaw = Math.atan2(-wx, -wz);
      if (this.pi >= this.path.length) { this.path = null; this.think = 0; }
      this.stuckT += dt; if (this.stuckT > 1) { if (this.lastPos.distanceTo(p) < 0.5) { this.path = null; this.goal = null; this.hold = null; this.think = 0; } this.lastPos.copy(p); this.stuckT = 0; }
    }
    if (this.reloadT >= 0) speed *= 0.8;
    if (this.crouch && speed > 2.4) speed = 2.4;
    speed *= md.speed;
    const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; }
    if (this.dashT > 0) { this.dashT -= dt; const v = this.dashT > 0 ? 30 : 6; this.vel.x = this.dashDir.x * v; this.vel.z = this.dashDir.z * v; }
    else if (this.chargeT > 0) { this.chargeT -= dt; this.vel.x = this.chargeDir.x * 13; this.vel.z = this.chargeDir.z * 13; }
    else if (this.vy > 0 || (this.boostT && G.time - this.boostT < 1.5 && this.vy !== 0)) { this.vel.x = damp(this.vel.x, wx * speed, 1.5, dt); this.vel.z = damp(this.vel.z, wz * speed, 1.5, dt); }
    else { this.vel.x = damp(this.vel.x, wx * speed, 10, dt); this.vel.z = damp(this.vel.z, wz * speed, 10, dt); }
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    W.collide(p, R, p.y, 1.75, this.vy ? 0.15 : 0.45);
    const g = W.groundAt(p.x, p.z, R * 0.6, p.y + 0.46);
    if (g > p.y - 0.6 && g > -40 && !(this.vy > 0)) { if (this.vy < -2 && this.boostT) { this.boostT = 0; this.path = null; this.goal = null; this.think = 0; } p.y = damp(p.y, g, 25, dt); this.vy = 0; }
    else { this.vy = (this.vy || 0) - 16 * dt; p.y += this.vy * dt; if (this.vy > 0) { const c = W.ceilingAt(p.x, p.z, R * 0.8, p.y + 0.5); if (p.y + 1.75 > c) { p.y = c - 1.75; this.vy = 0; } } if (p.y < g) p.y = g; }
    if (p.y < -15) { this.alive = false; G.onKill(null, this, null, false); }
    this.height = this.crouch ? 1.2 : 1.75; this.crouched = this.crouch;
    const hs = Math.hypot(this.vel.x, this.vel.z); this.stepD = (this.stepD || 0) + hs * dt;
    if (this.stepD > 2.1 && hs > 3) { this.stepD = 0; const d = p.distanceTo(G.cam.position), lynx = this.kit && this.kit.char === 'lynx'; if (d < (lynx ? 3.5 : this.perks && this.perks.includes('stil') ? 5 : 18)) sfx(lynx ? 'stepQ' : 'step', p); if (hs > 5 && !lynx) makeNoise(this, 12); }
  }
  startReload(md) { this.reloadT = WEAPONS[this.weaponKey].reload * 1.1 / (md ? md.reload : 1); const a = this.act.reload; a.reset(); a.setEffectiveWeight(1); a.timeScale = CLIPS.Pistol_Reload.duration / this.reloadT; a.play(); }
  fire(tg, Dd, md) {
    const Wp = WEAPONS[this.weaponKey];
    this.mag--; this.burst++;
    const maxB = Wp.auto ? Math.round(rand(...Dd.burst)) : 1;
    if (this.burst >= maxB) { this.burst = 0; this.nextShot = Math.max(G.time + rand(0.22, 0.6) + (Wp.auto ? 0 : 0.15), G.time + Wp.rate * 1.1); } else this.nextShot = G.time + Wp.rate * 1.05 / md.rate;
    const eye = this.eye(); const cp = Math.cos(this.pitch);
    const f = new V3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const moving = Math.hypot(this.vel.x, this.vel.z) > 1;
    const spr = (Wp.spread[1] + 0.6 + (moving ? 0.6 : 0) + this.burst * 0.18) * Dd.spread * this.st.aim * (tg.isPlayer && tg.crouched ? 1.15 : 1) * (this.stunUntil > G.time ? 2.5 : 1) * (this.smokeTgt ? 2.2 : 1) * (tg.prone ? 1.2 : 1) * D;
    const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = new V3().crossVectors(right, f);
    const sd = sp => { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Math.tan(sp); return f.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize(); };
    const dir = sd(spr);
    this.pitch += Wp.rec[0] * D * 0.35; this.yaw += (Wp.recBias + rand(-1, 1)) * Wp.rec[1] * D * 0.3;
    const muz = this.S.gun ? this.S.gun.userData.muzzleO.getWorldPosition(new V3()) : eye;
    if (Wp.pellets) { for (let i = 0; i < Wp.pellets; i++) fireBullet(this, eye, i ? sd(Math.max(spr, Wp.spread[1] * D)) : dir, this.weaponKey, muz, i < 2); }
    else fireBullet(this, eye, dir, this.weaponKey, muz, Math.random() < 0.6);
    this.quiet = !!this.st.quiet; muzzleFlash(muz, this.quiet ? 0.25 : 0.55); shot(Wp.snd, this.pos, this.quiet);
    makeNoise(this, this.quiet ? 15 : 40);
    this.lastShot = G.time;
  }
  animate(dt) {
    const S = this.S, A = this.act;
    S.root.position.copy(this.pos);
    S.root.rotation.y = this.yaw + Math.PI;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const fwd = -(this.vel.x * s + this.vel.z * c), side = this.vel.x * c - this.vel.z * s, sp = Math.hypot(fwd, side);
    const w = {}; for (const k of LO) w[k] = 0;
    if (this.crouch) { if (sp > 0.5) w.Crouch_Fwd_Loop = 1; else w.Crouch_Idle_Loop = 1; }
    else if (sp < 0.4) w.Idle_Loop = 1;
    else if (sp > 5.2 && fwd > 4) w.Sprint_Loop = 1;
    else { const t = Math.abs(fwd) + Math.abs(side); w[fwd >= 0 ? 'Jog_Fwd_Loop' : 'Jog_Bwd_Loop'] = Math.abs(fwd) / t; w[side >= 0 ? 'Jog_Right_Loop' : 'Jog_Left_Loop'] = Math.abs(side) / t;
      const blend = clamp(sp / 1.5, 0, 1); for (const k in w) w[k] *= blend; w.Idle_Loop = 1 - blend; }
    const ts = clamp(sp / 4.3, 0.5, 1.5);
    for (const k of LO) { const a = A[k]; a.weight = damp(a.weight || 0, w[k], 10, dt); a.setEffectiveWeight(a.weight); a.timeScale = k.startsWith('Jog') || k === 'Crouch_Fwd_Loop' ? ts : 1; }
    const sprinting = w.Sprint_Loop > 0.5 && !this.target, pr = clamp(this.pitch / 0.6, -1, 1);
    const reloading = this.reloadT >= 0;
    const aw = reloading ? 0 : sprinting ? 0 : 1;
    const ups = { Pistol_Aim_Up: Math.max(0, pr) * aw, Pistol_Aim_Neutral: (1 - Math.abs(pr)) * aw, Pistol_Aim_Down: Math.max(0, -pr) * aw };
    for (const k of UP) { const a = A[k]; a.weight = damp(a.weight || 0, ups[k], 12, dt); a.setEffectiveWeight(a.weight); }
    A.sprintUp.weight = damp(A.sprintUp.weight || 0, sprinting ? 1 : 0, 8, dt); A.sprintUp.setEffectiveWeight(A.sprintUp.weight);
    if (!reloading && A.reload.isRunning()) A.reload.stop();
    S.mixer.update(dt);
  }
}

export const BOT_NAMES = ['Rook', 'Vonk', 'Valk', 'Kobalt', 'Nova', 'Raaf', 'Spook', 'Tijger', 'Wolf', 'Echo', 'Storm', 'Ijzer', 'Mamba', 'Orkaan', 'Schaduw', 'Lynx'];
