// De speler: bewegen (sprinten, sliden, klimmen), first-person armen met wapen, terugslag, herladen, richthulp.
import * as THREE from 'three';
import { G, V3, clamp, lerp, damp, rand, angDiff, SHIELD } from './util.js';
import { I, rumble, resetTouchAds } from './input.js';
import { WEAPONS } from './guns.js';
import { buildGun } from './guns.js';
import { Arms, GRIP } from './models.js';
import { fireBullet, makeNoise } from './combat.js';
import { shot, sfx } from './audio.js';
import { flashSprite, shell, flashLight } from './fx.js';
import { mods, useTac, useLeth, useUlt, useStreak } from './abilities.js';

const D = Math.PI / 180;
const STAND = 1.75, CROUCH = 1.2, SLIDE = 1.0, R = 0.34;
const SPEED = { walk: 4.6, sprint: 7.0, ads: 2.7, crouch: 2.5 };
export const HIP = { m4: [0.135, -0.168, -0.47], ak: [0.135, -0.162, -0.47], mp5: [0.125, -0.155, -0.43], pistol: [0.11, -0.13, -0.42] };
export const HIPR = [0.0, 0.07, -0.04];
export const VMF = [58, 46];
export const ADSZ = { m4: -0.33, ak: -0.33, mp5: -0.31, pistol: -0.4 };
const MAGGRAB = { m4: [0, -0.12, 0.02], ak: [0, -0.1, -0.02], mp5: [0, -0.09, 0.0], pistol: [0, -0.07, 0.015] };
const smooth = x => x * x * (3 - 2 * x);
const seg = (u, a, b) => smooth(clamp((u - a) / (b - a), 0, 1));
function spring(s, dt, k = 230, c = 23) { const n = Math.ceil(dt / 0.008); const h = dt / n; for (let i = 0; i < n; i++) { s.v += (-k * s.x - c * s.v) * h; s.x += s.v * h; } }
const sp = () => ({ x: 0, v: 0 });

export class Player {
  constructor(team) {
    Object.assign(this, { isPlayer: true, name: 'Jij', team, pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, hp: 100, alive: false, height: STAND,
      kills: 0, deaths: 0, score: 0, lastHit: -9, streak: 0 });
    this.eyeY = 1.62; this.onGround = true; this.crouched = false; this.slideT = 0; this.slideDir = new V3();
    this.mantle = null; this.sprinting = false; this.sprintOut = 0; this.adsK = 0; this.ads = false; this.throwT = -1; this.prevFire = false; this.snapT = 0;
    this.slots = []; this.cur = 0; this.reloadT = -1; this.swapT = -1; this.swapTo = -1; this.nextShot = 0; this.prevFire = false; this.bloom = 0;
    this.recPend = new THREE.Vector2(); this.recRet = new THREE.Vector2(); this.lastShot = -9; this.shots = 0;
    this.kz = sp(); this.kr = sp(); this.ky = sp(); this.sx = sp(); this.sy = sp(); this.land = sp(); this.bob = 0; this.bobAmp = 0; this.stepD = 0;
    this.snapT = 0; this.snapTarget = null; this.hurtDir = []; this.flinch = 0; this.camRoll = 0;
    // viewmodel: aparte scène en camera, na de wereld getekend zodat het wapen nooit in muren steekt
    this.vmScene = new THREE.Scene();
    this.vmCam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.vmScene.add(this.vmCam);
    this.vmScene.add(this.hemi = new THREE.HemisphereLight('#c8d4ee', '#3a2c28', 0.8)); this.vmScene.environmentIntensity = 0.5;
    const key = this.keyL = new THREE.DirectionalLight('#ffe2c4', 1.7); key.position.set(0.6, 1, 0.4); this.vmScene.add(key);
    const rim = new THREE.DirectionalLight('#7fd8ff', 0.9); rim.position.set(-1, 0.3, -1); this.vmScene.add(rim);
    this.arms = new Arms(team);
    this.vmCam.add(this.arms.root); this.arms.root.position.set(0, -1.74, 0.16); this.arms.root.scale.setScalar(1.15); this.arms.root.rotation.y = Math.PI;
    this.armsBase = this.arms.root.position.clone();
    this.gunHolder = new THREE.Group(); this.vmCam.add(this.gunHolder);
    this.guns = {}; this.flash = flashSprite(); this.flash.visible = false;
    this.flashT = 0;
  }
  setLoadout(primary, secondary) {
    this.slots = [primary, secondary].filter(Boolean).map(k => ({ key: k, mag: WEAPONS[k].mag, reserve: WEAPONS[k].mag * 4 }));
    for (const s of this.slots) if (!this.guns[s.key]) { const g = buildGun(s.key); g.visible = false; this.gunHolder.add(g); this.guns[s.key] = g; }
    this.cur = 0; this.equip();
  }
  get slot() { return this.slots[this.cur]; }
  get W() { return WEAPONS[this.slot.key]; }
  get gun() { return this.guns[this.slot.key]; }
  equip() {
    for (const k in this.guns) this.guns[k].visible = false;
    const g = this.gun; g.visible = true; g.userData.muzzleO.add(this.flash); this.resetMag();
  }
  resetMag() { const u = this.gun.userData; u.mag.position.copy(u.magRest); u.mag.rotation.copy(u.magRot); u.mag.visible = true; if (u.slide) u.slide.position.z = -0.06; }
  spawn(s) {
    this.pos.set(s.x, s.y, s.z); this.vel.set(0, 0, 0); this.yaw = s.yaw; this.pitch = 0; this.hp = 100; this.shield = SHIELD; this.alive = true; this.height = STAND; this.crouched = false; this.slideT = 0;
    this.mantle = null; this.reloadT = -1; this.swapT = -1; this.adsK = 0; this.recPend.set(0, 0); this.recRet.set(0, 0); this.bloom = 0; this.lastHit = -9; this.streak = 0;
    for (const sl of this.slots) { sl.mag = WEAPONS[sl.key].mag; sl.reserve = WEAPONS[sl.key].mag * 4; }
    this.cur = 0; this.equip(); this.swapT = 0; this.swapTo = -1; this.spawnT = G.time; this.throwT = -1; this.sprinting = false; this.sprintOut = 0; this.prevFire = false; this.snapT = 0; this.ads = false; this.eyeY = 1.62; this.camY = this.pos.y + 1.62;
    resetTouchAds();
  }
  forward(out = new V3()) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }
  onHurt(dmg, attacker, dir) {
    this.flinch = Math.min(1, dmg / 40); rumble(0.6, 0.3, 160); sfx('hurt');
    if (attacker) G.onPlayerHurt && G.onPlayerHurt(attacker.pos);
    this.pitch += rand(0.004, 0.012); this.yaw += rand(-0.01, 0.01);
  }

  updateCam() {}
  // ---------------- per frame ----------------
  update(dt) {
    if (!this.alive) { this.updateDead(dt); return; }
    const W = this.W, w = G.world, md = this.md = mods(this);
    if (I.tac && this.canAct()) useTac(this); if (I.leth && this.canAct()) useLeth(this); if (I.ult) useUlt(this); if (I.streak) useStreak(this);
    // --- richten met hulp ---
    let lx = I.lookX, ly = I.lookY;
    const adsTarget = this.wantAds();
    const sens = lerp(1, G.settings.adsSens * (I.mode === 'kbm' ? 1 : 0.9), this.adsK) * (1 - 0.35 * this.adsK * (this.slot.key === 'm4' || this.slot.key === 'ak' ? 0.4 : 0));
    lx *= sens * md.look; ly *= sens * md.look;
    const assist = G.settings.assist && I.mode !== 'kbm';
    let tgt = null;
    if (assist || this.snapT > 0) tgt = this.assistTarget();
    if (assist && tgt) {
      lx *= tgt.slow; ly *= tgt.slow;
      // zachte magnetische correctie als speler of doel beweegt
      const moving = Math.hypot(I.move.x, I.move.y) > 0.2 || tgt.a.vel.lengthSq() > 1;
      if (moving) { const k = Math.min(1, dt * (this.adsK > 0.5 ? 5 : 2.4)) * tgt.pull; this.yaw += tgt.dyaw * k; this.pitch += tgt.dpitch * k * 0.6; }
    }
    if (adsTarget && !this.ads && assist && tgt && tgt.ang < 9 * D) { this.snapT = 0.16; this.snapTarget = tgt.a; }
    this.ads = adsTarget;
    if (this.snapT > 0) { this.snapT -= dt; if (tgt && tgt.a === this.snapTarget) { const k = Math.min(1, dt * 16); this.yaw += tgt.dyaw * k; this.pitch += tgt.dpitch * k; } }
    this.yaw -= lx; this.pitch = clamp(this.pitch - ly, -1.45, 1.45);
    // --- terugslag naar het zicht (verdeeld over een paar frames) ---
    const tk = Math.min(1, dt * 28), tx = this.recPend.x * tk, ty = this.recPend.y * tk;
    this.pitch += tx; this.yaw += ty; this.recPend.x -= tx; this.recPend.y -= ty;
    if (G.time - this.lastShot > W.rate * 1.6 + 0.05) { const r = Math.min(1, dt * 7); this.pitch -= this.recRet.x * r; this.yaw -= this.recRet.y * r; this.recRet.multiplyScalar(1 - r); }
    this.bloom = Math.max(0, this.bloom - dt * (this.ads ? 9 : 5));

    // --- bewegen ---
    if (I.crouch) this.toggleCrouch();
    const mv = I.move, moveMag = Math.hypot(mv.x, mv.y);
    const wantSprint = I.sprint && mv.y > 0.5 && !this.ads && this.reloadT < 0 && !this.crouched && this.onGround;
    if (wantSprint && !this.sprinting && !(I.fire && G.time - this.lastShot < 0.25)) this.sprinting = true;
    if (this.sprinting && (!I.sprint || mv.y < 0.4 || this.ads || this.crouched)) { this.sprinting = false; this.sprintOut = 0.16; }
    if (this.sprinting && I.fire) { this.sprinting = false; this.sprintOut = 0.14; }
    this.sprintOut = Math.max(0, this.sprintOut - dt);
    let speed = this.sprinting ? SPEED.sprint : this.crouched ? SPEED.crouch : SPEED.walk;
    speed = lerp(speed, Math.min(speed, SPEED.ads), this.adsK) * W.move * md.speed;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let wx = (fx * mv.y + rx * mv.x) * speed, wz = (fz * mv.y + rz * mv.x) * speed;
    if (this.slideT > 0) {
      this.slideT -= dt; const s = 3 + 7.5 * smooth(clamp(this.slideT / 0.8, 0, 1)); wx = this.slideDir.x * s; wz = this.slideDir.z * s;
      if (this.slideT <= 0) { this.height = CROUCH; }
    }
    const acc = this.onGround ? (this.slideT > 0 ? 30 : 13) : 2.5;
    this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt);
    if (I.jump) {
      if (this.onGround && !this.mantle) {
        if (this.crouched && this.slideT <= 0) this.toggleCrouch();
        else { if (this.slideT > 0) { this.slideT = 0; this.crouched = false; this.height = STAND; } this.vel.y = 5.4; this.onGround = false; sfx('step'); }
      }
      this.tryMantle();
    }
    if (!this.onGround && mv.y > 0.5 && this.vel.y < 1.5) this.tryMantle();
    if (this.mantle) {
      const m = this.mantle; m.t += dt / m.dur; const k = smooth(Math.min(1, m.t));
      this.pos.x = lerp(m.from.x, m.to.x, k); this.pos.z = lerp(m.from.z, m.to.z, k); this.pos.y = lerp(m.from.y, m.to.y, Math.min(1, k * 1.6));
      if (m.t >= 1) { this.mantle = null; this.onGround = true; this.vel.set(0, 0, 0); }
    } else this.physics(dt);
    // hoogte (bukken/sliden) met plafondcontrole
    const th = this.slideT > 0 ? SLIDE : this.crouched ? CROUCH : STAND;
    if (th > this.height && w.ceilingAt(this.pos.x, this.pos.z, R * 0.9, this.pos.y + 0.3) < this.pos.y + th) { this.crouched = true; }
    else this.height = damp(this.height, th, 14, dt);
    this.eyeY = this.height - 0.13;
    // voetstappen
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && this.slideT <= 0) { this.stepD += hs * dt; const st = this.sprinting ? 2.4 : 1.9; if (this.stepD > st) { this.stepD = 0; if (!this.crouched) { sfx('step'); makeNoise(this, this.sprinting ? 16 : 9); } } }

    // --- wapen ---
    this.weapon(dt);
    // --- camera ---
    this.camY = this.camY === undefined ? this.pos.y + this.eyeY : damp(this.camY, this.pos.y + this.eyeY, 20, dt);
    if (this.camY < this.pos.y + this.eyeY - 0.45) this.camY = this.pos.y + this.eyeY - 0.45;
    const cam = G.cam; cam.position.set(this.pos.x, this.camY, this.pos.z);
    this.flinch = Math.max(0, this.flinch - dt * 3);
    this.camRoll = damp(this.camRoll, (this.slideT > 0 ? 0.07 : 0) - mv.x * 0.012 * (this.sprinting ? 2 : 1), 8, dt);
    const bobCam = Math.sin(this.bob * 2) * 0.006 * this.bobAmp * (1 - this.adsK * 0.8);
    this.shake = Math.max(0, (this.shake || 0) - dt * 1.4); const sh = this.shake * this.shake * 0.08, stun = this.stunUntil > G.time ? 0.03 : 0;
    cam.rotation.set(this.pitch + bobCam + this.land.x * 0.5 + rand(-sh, sh) + Math.sin(G.time * 2.1) * stun, this.yaw + rand(-sh, sh) + Math.sin(G.time * 1.3) * stun * 1.5, this.camRoll + Math.sin(G.time * 40) * this.flinch * 0.01 + Math.sin(G.time * 1.7) * stun, 'YXZ');
    const fovBase = G.settings.fov, zoom = this.slot.key === 'pistol' ? 1.12 : 1.22;
    cam.fov = damp(cam.fov, lerp(fovBase, fovBase / zoom, this.adsK) + (this.sprinting ? 4 : 0) + (this.slideT > 0 ? 6 : 0), 14, dt); cam.updateProjectionMatrix();
    this.vmCam.fov = lerp(VMF[0], VMF[1], this.adsK); this.vmCam.aspect = cam.aspect; this.vmCam.updateProjectionMatrix();
    this.viewmodel(dt);
    // gezondheid herstelt na 4 s zonder schade
    if (G.time - this.lastHit > 4 && this.hp < 100) this.hp = Math.min(100, this.hp + 45 * dt);
  }
  canAct() { return this.swapT < 0 && (this.throwT === undefined || this.throwT < 0) && !this.mantle; }
  throwAnim() { this.throwT = 0; this.reloadT = -1; this.resetMag(); this.sprinting = false; }
  wantAds() { return I.ads && !(this.throwT >= 0) && this.reloadT < 0 && !this.mantle && this.swapT < 0 && this.slideT <= 0.2; }
  toggleCrouch() {
    if (this.slideT > 0) { this.slideT = 0; this.crouched = true; return; }
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (!this.crouched && this.sprinting && hs > 5.5 && this.onGround) {
      this.slideT = 0.8; this.slideDir.set(this.vel.x, 0, this.vel.z).normalize(); this.sprinting = false; this.crouched = true; sfx('slide'); return;
    }
    if (this.crouched) { if (G.world.ceilingAt(this.pos.x, this.pos.z, R * 0.9, this.pos.y + 0.3) < this.pos.y + STAND) return; this.crouched = false; }
    else this.crouched = true;
  }
  tryMantle() {
    if (this.mantle || this.slideT > 0) return; const w = G.world;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const d of [0.55, 0.75]) {
      const px = this.pos.x + fx * d, pz = this.pos.z + fz * d;
      const top = w.groundAt(px, pz, 0.18, this.pos.y + 1.45);
      if (top > this.pos.y + 0.55 && top <= this.pos.y + 1.45 && w.clearAt(px, top + 0.05, top + 1.25, pz, 0.3) && w.clearAt(this.pos.x, this.pos.y + 0.5, top + 1.2, this.pos.z, 0.25)) {
        this.mantle = { t: 0, dur: 0.24 + (top - this.pos.y) * 0.14, from: this.pos.clone(), to: new V3(px + fx * 0.1, top, pz + fz * 0.1) };
        this.crouched = (top + 1.8 > w.ceilingAt(px, pz, 0.3, top + 0.1)); this.vel.set(0, 0, 0); sfx('land'); this.kr.v -= 1.5; return;
      }
    }
  }
  physics(dt) {
    const w = G.world, p = this.pos;
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    w.collide(p, R, p.y, this.height, this.onGround ? 0.45 : 0.15);
    const b = w.bounds; p.x = clamp(p.x, b.x0, b.x1); p.z = clamp(p.z, b.z0, b.z1);
    const g = w.groundAt(p.x, p.z, R * 0.7, p.y + 0.46);
    if (this.onGround) {
      if (g >= p.y - 0.5 && g > -40) { p.y = g; this.vel.y = 0; }
      else { this.onGround = false; this.vel.y = 0; }
    }
    if (!this.onGround) {
      this.vel.y -= 16 * dt; p.y += this.vel.y * dt;
      const c = w.ceilingAt(p.x, p.z, R * 0.8, p.y + 0.5); if (this.vel.y > 0 && p.y + this.height > c) { p.y = c - this.height; this.vel.y = 0; }
      const g2 = w.groundAt(p.x, p.z, R * 0.7, p.y + 0.3);
      if (p.y <= g2 && this.vel.y <= 0) { const fall = -this.vel.y; p.y = g2; this.onGround = true; this.vel.y = 0; if (fall > 3) { sfx('land'); this.land.v -= fall * 0.012; this.kz.v += fall * 0.04; } }
    }
    if (p.y < -20) { p.y = 0; G.onKill && (this.alive = false, G.onKill(null, this, null, false)); }
  }

  // ---------------- schieten, herladen, wisselen ----------------
  weapon(dt) {
    const S = this.slot, W = this.W;
    if ((I.swap || (I.slot >= 0 && I.slot !== this.cur)) && this.swapT < 0 && this.slots.length > 1) { this.swapTo = I.slot >= 0 ? I.slot : 1 - this.cur; this.swapT = 0; this.reloadT = -1; this.resetMag(); sfx('swap'); }
    if (this.swapT >= 0) {
      const prev = this.swapT; this.swapT += dt / 0.55;
      if (prev < 0.45 && this.swapT >= 0.45 && this.swapTo >= 0) { this.cur = this.swapTo; this.swapTo = -1; this.equip(); }
      if (this.swapT >= 1) this.swapT = -1;
    }
    if (I.reload && !this.noReload && this.reloadT < 0 && S.mag < W.mag && S.reserve > 0 && this.swapT < 0) this.startReload();
    if (this.reloadT >= 0) this.reloading(dt);
    // vuren
    if (this.throwT >= 0) { this.throwT += dt / 0.5; if (this.throwT >= 1) this.throwT = -1; }
    const can = this.reloadT < 0 && this.swapT < 0 && this.throwT < 0 && !this.mantle && !this.sprinting && this.sprintOut <= 0 && G.time - (this.spawnT || 0) > 0.3;
    const pressed = I.fire && !this.prevFire;
    if (I.fire && can && G.time >= this.nextShot) {
      let go = W.auto || pressed;
      if (!W.auto && !pressed && I.mode !== 'kbm' && G.time >= this.nextShot + 0.06) go = true; // vasthouden op touch/controller = snel enkelvuur
      if (go) {
        if (S.mag > 0) this.fire(); else if (pressed) { sfx('empty'); this.nextShot = G.time + 0.25; if (S.reserve > 0) this.startReload(); }
      }
    }
    if (!I.fire) this.shots = 0;
    this.prevFire = I.fire;
    if (S.mag === 0 && S.reserve > 0 && this.reloadT < 0 && this.swapT < 0 && G.time - this.lastShot > 0.25) this.startReload();
    this.adsK = clamp(this.adsK + (this.ads ? 1 : -1) * dt * this.md.ads / W.adsTime, 0, 1);
  }
  fire() {
    const S = this.slot, W = this.W, ads = this.adsK > 0.6;
    S.mag--; this.nextShot = G.time + W.rate / this.md.rate; this.lastShot = G.time; this.shots++;
    const moving = Math.hypot(this.vel.x, this.vel.z) > 1, air = !this.onGround;
    let spr = lerp(W.spread[0], W.spread[1], this.adsK) * (moving ? 1.35 : 1) * (air ? 2.2 : 1) * (this.crouched ? 0.82 : 1) + this.bloom;
    if (this.shots === 1 && ads) spr *= 0.3;
    this.bloom = Math.min(W.spread[0], this.bloom + W.spread[0] * (ads ? 0.04 : 0.18));
    const cam = G.cam, f = this.forward();
    const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = new V3().crossVectors(right, f);
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Math.tan(spr * D);
    const dir = f.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    const from = cam.position.clone().addScaledVector(f, 0.9).addScaledVector(right, 0.12 * (1 - this.adsK)).addScaledVector(up, -0.1);
    fireBullet(this, cam.position.clone(), dir, S.key, from, this.shots % 2 === 1);
    // terugslag: zicht klimt, wapen schopt naar achter
    const k = (ads ? 0.78 : 1) * (this.crouched ? 0.85 : 1);
    const up0 = W.rec[0] * D * k * rand(0.85, 1.1) * (this.shots <= 3 ? 1.15 : 1);
    const side = (W.recBias + rand(-1, 1)) * W.rec[1] * D * k;
    this.recPend.x += up0; this.recPend.y += side; this.recRet.x += up0 * 0.4; this.recRet.y += side * 0.4;
    const kk = ads ? 0.55 : 1;
    this.kz.v += W.kick * 22 * kk; this.kr.v += W.kick * 34 * kk; this.ky.v += rand(-1, 1) * W.kick * 12;
    if (this.gun.userData.slide) this.slideKick = 1;
    this.flash.visible = true; this.flash.scale.setScalar(rand(0.09, 0.13) * (W.pistol ? 0.8 : 1)); this.flash.material.rotation = rand(0, 6); this.flashT = 0.04;
    flashLight(this.pos.clone().setY(this.camY).addScaledVector(f, 1.2), 2.5, 7);
    if (W.shell) { const u = this.gun.userData, ep = this.gun.localToWorld(new V3(...u.eject)); shell(this.vmScene, ep, new V3(rand(1.2, 2), rand(1, 1.8), rand(0.2, 0.8))); }
    shot(W.snd, null); rumble(W.pistol ? 0.2 : 0.35, 0.5, 70);
    makeNoise(this, 45);
  }
  startReload() { this.reloadT = 0; this.reloadEmpty = this.slot.mag === 0; this.reloadDur = (this.reloadEmpty ? this.W.reloadEmpty : this.W.reload) / (this.md ? this.md.reload : 1); this.rs = {}; this.sprinting = false; }
  reloading(dt) {
    const prev = this.reloadT; this.reloadT += dt / this.reloadDur; const u = this.reloadT, at = x => prev < x && u >= x;
    if (at(0.13)) sfx('magout'); if (at(0.64)) sfx('magin');
    if (at(0.68)) { const S = this.slot, need = this.W.mag - S.mag, take = Math.min(need, S.reserve); S.mag += take; S.reserve -= take; }
    if (this.reloadEmpty && at(0.82)) { sfx('bolt'); this.kz.v += 0.4; }
    if (u >= 1) { this.reloadT = -1; this.resetMag(); }
  }

  // hulp bij richten (controller/touch): vertraging, magnetisme, snap bij inzoomen
  assistTarget() {
    const cam = G.cam, f = this.forward(), eye = cam.position; let best = null;
    for (const a of G.actors) {
      if (!a.alive || a.team === this.team) continue;
      const c = new V3(a.pos.x, a.pos.y + a.height * 0.7, a.pos.z), d = c.clone().sub(eye), dist = d.length(); if (dist > 60) continue;
      d.divideScalar(dist); const ang = Math.acos(clamp(d.dot(f), -1, 1)), lim = Math.max(6 * D, Math.atan(1.1 / dist) * 2.2);
      if (ang > Math.max(lim, 9 * D)) continue;
      if (!a._losT || G.time - a._losT > 0.12) { a._losT = G.time; a._los = G.world.los(eye, c); }
      if (!a._los) continue;
      if (!best || ang < best.ang) {
        const tyaw = Math.atan2(-d.x, -d.z), tp = Math.asin(clamp(d.y, -1, 1));
        best = { a, ang, dist, dyaw: angDiff(this.yaw, tyaw), dpitch: tp - this.pitch, slow: ang < lim ? lerp(0.45, 0.62, ang / lim) : 1, pull: ang < lim ? 1 : 0 };
      }
    }
    return best;
  }

  // ---------------- wapen + armen in beeld ----------------
  viewmodel(dt) {
    const g = this.gun, u = g.userData, key = this.slot.key, W = this.W, a = this.adsK, sa = smooth(a);
    spring(this.kz, dt, 260, 26); spring(this.kr, dt, 200, 20); spring(this.ky, dt, 200, 22); spring(this.land, dt, 150, 16);
    // zwaai door rondkijken
    this.sx.v += -I.lookX * 0.9 / Math.max(dt, 0.008) * 0.004; this.sy.v += I.lookY * 0.9 / Math.max(dt, 0.008) * 0.004;
    spring(this.sx, dt, 120, 15); spring(this.sy, dt, 120, 15); this.sx.x = clamp(this.sx.x, -0.06, 0.06); this.sy.x = clamp(this.sy.x, -0.06, 0.06);
    // loopbeweging
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.bobAmp = damp(this.bobAmp, this.onGround && this.slideT <= 0 ? Math.min(1.4, hs / 4.6) : 0, 8, dt);
    this.bob += dt * hs * (this.sprinting ? 1.45 : 1.75);
    const ba = this.bobAmp * (1 - sa * 0.85), sprintK = this.sprintK = damp(this.sprintK || 0, this.sprinting ? 1 : 0, 10, dt);
    const hip = HIP[key];
    const p = new V3(lerp(hip[0], 0, sa), lerp(hip[1], -u.sightY, sa), lerp(hip[2], ADSZ[key], sa));
    const e = new THREE.Euler(HIPR[0] * (1 - sa), HIPR[1] * (1 - sa), HIPR[2] * (1 - sa), 'YXZ');
    p.x += Math.sin(this.bob) * 0.011 * ba + this.sx.x * (1 - sa * 0.7) * 0.6; p.y += -Math.abs(Math.cos(this.bob)) * 0.012 * ba + this.sy.x * (1 - sa * 0.7) * 0.5 + this.land.x;
    e.y += this.sx.x * 1.6 * (1 - sa * 0.6); e.x += -this.sy.x * 1.2 * (1 - sa * 0.6); e.z += Math.sin(this.bob) * 0.02 * ba;
    // ademen
    const br = Math.sin(G.time * 1.6) * (1 - sa * 0.8); p.y += br * 0.0025; e.x += br * 0.004;
    // terugslag
    p.z += this.kz.x; e.x += this.kr.x; e.y += this.ky.x * 0.5; p.y += this.kr.x * 0.03;
    // sprinten: wapen schuin voor het lichaam
    if (W.pistol) { p.x += -0.02 * sprintK; p.y += -0.06 * sprintK; e.x += 0.55 * sprintK; e.z += 0.2 * sprintK; }
    else { p.x += -0.04 * sprintK; p.y += -0.035 * sprintK; p.z += 0.05 * sprintK; e.y += 0.85 * sprintK; e.x += -0.28 * sprintK; e.z += 0.45 * sprintK; }
    // sliden: wapen kantelen
    if (this.slideT > 0) e.z += 0.25;
    // wisselen
    if (this.swapT >= 0) { const s = this.swapT < 0.45 ? smooth(this.swapT / 0.45) : 1 - smooth((this.swapT - 0.45) / 0.55); p.y -= 0.3 * s; e.x -= 0.9 * s; e.z += 0.3 * s; }
    let throwHand = null;
    if (this.throwT >= 0) { const t = this.throwT, s = Math.sin(Math.min(1, t * 1.25) * Math.PI); p.y -= 0.09 * s; p.x += 0.04 * s; e.z -= 0.5 * s; e.x -= 0.25 * s;
      const k = t < 0.3 ? seg(t, 0, 0.3) : 1 - seg(t, 0.55, 1); throwHand = new V3(...u.support).lerp(new V3(-0.24, -0.5, 0.1), k); }
    if (this.mantle) { const m = Math.sin(clamp(this.mantle.t, 0, 1) * Math.PI); p.y -= 0.12 * m; e.x -= 0.5 * m; e.z += 0.4 * m; }
    // herladen
    let left = null; const mag = u.mag;
    if (this.reloadT >= 0) left = this.reloadPose(p, e, u, key);
    else if (u.slide) { this.slideKick = Math.max(0, (this.slideKick || 0) - dt * 22); u.slide.position.z = -0.06 + this.slideKick * 0.035; }
    g.position.copy(p); g.rotation.copy(e);
    this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false;
    // armen volgen het lichaam iets mee
    this.arms.root.position.set(this.armsBase.x + p.x * 0.15, this.armsBase.y + (p.y - hip[1]) * 0.25, this.armsBase.z + this.kz.x * 0.5);
    this.vmCam.updateMatrixWorld(true);
    let lo = null;
    if (throwHand && !left) left = { p: throwHand, palmUp: false };
    if (left) {
      const gq = g.getWorldQuaternion(new THREE.Quaternion());
      const rifle = !W.pistol;
      const q = gq.clone().multiply(rifle || left.palmUp ? this.arms.qLrifle : this.arms.qL);
      lo = { pos: g.localToWorld(left.p.clone()).add((rifle || left.palmUp ? this.arms.offLrifle : this.arms.offL).clone().applyQuaternion(gq)), quat: q };
    }
    this.arms.pose(g, GRIP[key], u.support, !W.pistol, lo);
  }
  // keyframes voor magazijn wisselen; geeft het doel van de linkerhand terug (wapen-coördinaten)
  reloadPose(p, e, u, key) {
    const t = this.reloadT, mag = u.mag, rest = u.magRest, grab = new V3(...MAGGRAB[key]), sup = new V3(...u.support), pistol = this.W.pistol;
    const tilt = seg(t, 0, 0.14) - seg(t, 0.86, 1);
    if (pistol) { e.x += 0.35 * tilt; e.z += -0.25 * tilt; e.y += 0.15 * tilt; p.y += 0.02 * tilt; p.x -= 0.03 * tilt; }
    else { e.z += -0.42 * tilt; e.x += 0.16 * tilt; e.y += 0.12 * tilt; p.x -= 0.05 * tilt; p.y += 0.05 * tilt; p.z += 0.04 * tilt; }
    // insert bump
    const bump = Math.max(0, 1 - Math.abs(t - 0.66) / 0.04); p.y += bump * 0.012; e.x += bump * 0.04;
    const away = new V3(-0.18, -0.5, 0.15), below = rest.clone().add(new V3(-0.02, -0.12, 0.03));
    const magAt = q => q.clone().sub(grab); // magazijnpositie bij handpositie
    let hand, palmUp = false;
    mag.visible = true;
    if (t < 0.1) { hand = sup.clone().lerp(rest.clone().add(grab), seg(t, 0, 0.1)); mag.position.copy(rest); }
    else if (t < 0.3) {
      const k = seg(t, 0.12, 0.3); const mp = rest.clone().add(new V3(0, -0.25 * k, 0.05 * k));
      if (pistol) { mag.position.copy(rest).add(new V3(0, -0.4 * k, 0)); hand = rest.clone().add(grab).lerp(away, seg(t, 0.1, 0.3)); }
      else { mag.position.copy(mp); hand = mp.clone().add(grab); mag.rotation.x = u.magRot.x + 0.4 * k; }
      if (pistol && k > 0.6) mag.visible = false;
    } else if (t < 0.46) { const k = seg(t, 0.3, 0.46); hand = (pistol ? away.clone() : rest.clone().add(new V3(0, -0.25, 0.05)).add(grab)).lerp(away, k); mag.visible = false; }
    else if (t < 0.6) { const k = seg(t, 0.46, 0.6); hand = away.clone().lerp(below.clone().add(grab), k); mag.position.copy(magAt(hand)); mag.rotation.copy(u.magRot); mag.rotation.x += 0.25 * (1 - k); }
    else if (t < 0.66) { const k = seg(t, 0.6, 0.66); mag.position.copy(below.clone().lerp(rest, k)); mag.rotation.copy(u.magRot); hand = mag.position.clone().add(grab); }
    else {
      mag.position.copy(rest); mag.rotation.copy(u.magRot);
      const magHand = rest.clone().add(grab);
      if (this.reloadEmpty) {
        const ch = new V3(...u.charge).add(new V3(0, 0.01, 0.03)); palmUp = !pistol;
        if (t < 0.77) hand = magHand.lerp(ch, seg(t, 0.68, 0.77));
        else if (t < 0.84) { hand = ch.clone().add(new V3(0, 0, 0.07 * seg(t, 0.78, 0.82))); if (u.slide) u.slide.position.z = -0.06 + 0.04 * seg(t, 0.78, 0.82) * (1 - seg(t, 0.82, 0.84)); }
        else hand = ch.clone().add(new V3(0, 0, 0.07)).lerp(sup, seg(t, 0.84, 1));
      } else hand = magHand.lerp(sup, seg(t, 0.7, 0.92));
    }
    return { p: hand, palmUp };
  }

  // ---------------- dood: kijk naar je moordenaar ----------------
  die(killer) {
    this.alive = false; this.streak = 0; this.killer = killer; this.deathT = G.time; this.deathPos = G.cam.position.clone();
    this.gunHolder.visible = false; this.arms.root.visible = false; rumble(1, 1, 400);
  }
  revive() { this.gunHolder.visible = true; this.arms.root.visible = true; }
  updateDead(dt) {
    const cam = G.cam, k = Math.min(1, (G.time - this.deathT) / 0.7);
    // Search & Destroy: na een paar seconden meekijken met een teamgenoot
    if (G.match && G.match.def && G.match.def.noRespawn && G.time - this.deathT > 2.5) {
      if (!this.spec || !this.spec.alive) this.spec = G.actors.find(a => a.alive && !a.isDrone && a.team === this.team && a !== this);
      const s = this.spec;
      if (s) { const yaw = s.yaw, back = new V3(Math.sin(yaw) * 3.2, 2.2, Math.cos(yaw) * 3.2), want = s.pos.clone().add(back);
        cam.position.lerp(want, Math.min(1, dt * 6)); cam.rotation.set(0, 0, 0); cam.lookAt(s.pos.x, s.pos.y + 1.5, s.pos.z); return; }
    }
    cam.position.set(this.deathPos.x, lerp(this.deathPos.y, this.pos.y + 0.35, smooth(k)), this.deathPos.z);
    cam.rotation.z = lerp(0, 0.35, k);
    if (this.killer && this.killer.pos) {
      const t = new V3(this.killer.pos.x, this.killer.pos.y + 1.4, this.killer.pos.z), m = new THREE.Matrix4().lookAt(cam.position, t, new V3(0, 1, 0));
      const q = new THREE.Quaternion().setFromRotationMatrix(m); cam.quaternion.slerp(q, Math.min(1, dt * 3));
    }
  }
}
