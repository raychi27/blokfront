// Invoer: toetsenbord+muis, PlayStation/Xbox-controller (Gamepad API) en aanraakscherm, samengevoegd tot één staat.
import { G, $, clamp } from './util.js';

export const I = {
  mode: 'kbm', move: { x: 0, y: 0 }, lookX: 0, lookY: 0, fire: false, ads: false, sprint: false,
  jump: false, crouch: false, crouchHeld: false, reload: false, swap: false, pause: false, slot: -1, tac: false, leth: false, ult: false, streak: false, melee: false, tacHeld: false, lethHeld: false,
  padName: '', padConnected: false, locked: false, lockFail: false,
};
const keys = {}; let mdx = 0, mdy = 0, mouseFire = false, mouseAds = false, wheel = 0;
const edge = { jump: false, crouch: false, reload: false, swap: false, pause: false, slot: -1, tac: false, leth: false, ult: false, streak: false, melee: false };
let sprintToggle = false, padPrev = [], padLook = { x: 0, y: 0 };
const touch = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, fire: false, ads: false, sprint: false, use: false, tac: false, leth: false };
export const isTouch = matchMedia('(pointer:coarse)').matches && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

export function initInput(canvas, onMenuNav) {
  window.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input')) return;
    if (G.state === 'play' && ['Space', 'KeyC', 'ControlLeft', 'Tab', 'KeyQ', 'KeyG', 'KeyZ', 'KeyX', 'KeyV'].includes(e.code)) e.preventDefault();
    if (!keys[e.code] && !e.repeat) {
      I.mode = 'kbm';
      if (e.code === 'Space') edge.jump = true; if (e.code === 'KeyC' || e.code === 'ControlLeft') edge.crouch = true;
      if (e.code === 'KeyR') edge.reload = true; if (e.code === 'KeyQ') edge.tac = true; if (e.code === 'KeyG') edge.leth = true; if (e.code === 'KeyZ') edge.ult = true; if (e.code === 'KeyX') edge.streak = true; if (e.code === 'KeyE') edge.swap = true; if (e.code === 'KeyV') edge.melee = true;
      if (e.code === 'Digit1') edge.slot = 0; if (e.code === 'Digit2') edge.slot = 1;
      if (e.code === 'Escape' || e.code === 'KeyP') edge.pause = true;
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseFire = mouseAds = false; });
  document.addEventListener('mousemove', e => { if (I.locked || (I.lockFail && G.state === 'play' && !isTouch)) { mdx += e.movementX; mdy += e.movementY; } });
  canvas.addEventListener('mousedown', e => {
    if (G.state !== 'play' || isTouch) return; I.mode = 'kbm';
    if (!I.locked && !I.lockFail) { lock(canvas); return; }
    if (e.button === 0) mouseFire = true; if (e.button === 2) mouseAds = true;
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouseFire = false; if (e.button === 2) mouseAds = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { if (G.state === 'play') { e.preventDefault(); edge.swap = true; } }, { passive: false });
  document.addEventListener('pointerlockchange', () => { I.locked = document.pointerLockElement === canvas; if (!I.locked && G.state === 'play' && I.mode === 'kbm' && !isTouch) edge.pause = true; });
  document.addEventListener('pointerlockerror', () => { I.lockFail = true; });
  window.addEventListener('gamepadconnected', e => { I.padConnected = true; I.padName = prettyPad(e.gamepad.id); I.mode = 'pad'; G.onPad && G.onPad(true); });
  window.addEventListener('gamepaddisconnected', () => { I.padConnected = !!firstPad(); if (!I.padConnected) G.onPad && G.onPad(false); });
  menuNav = onMenuNav;
  setupTouch();
}
export function lock(canvas) {
  if (isTouch || I.lockFail || I.mode === 'pad') return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { I.lockFail = true; }); } catch (e) { I.lockFail = true; }
}
export function unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
function prettyPad(id) { if (/054c|DualSense|Wireless Controller|PLAYSTATION|DUALSHOCK/i.test(id)) return 'PlayStation-controller'; if (/xbox|045e/i.test(id)) return 'Xbox-controller'; return 'Controller'; }
function firstPad() { const ps = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of ps) if (p && p.connected) return p; return null; }

let menuNav = null, navCd = 0;
const DZ = 0.14;
function stick(x, y, curve) { const m = Math.hypot(x, y); if (m < DZ) return [0, 0]; const k = Math.min(1, (m - DZ) / (1 - DZ)), s = Math.pow(k, curve) / m; return [x * s, y * s]; }

// elke frame aanroepen
export function pollInput(dt) {
  const S = G.settings;
  I.tac = edge.tac; I.leth = edge.leth; I.ult = edge.ult; I.streak = edge.streak; I.melee = edge.melee; edge.tac = edge.leth = edge.ult = edge.streak = edge.melee = false;
  I.jump = edge.jump; I.crouch = edge.crouch; I.reload = edge.reload; I.swap = edge.swap; I.pause = edge.pause; I.slot = edge.slot;
  edge.jump = edge.crouch = edge.reload = edge.swap = edge.pause = false; edge.slot = -1;
  // --- muis/toetsenbord ---
  let mx = 0, my = 0;
  if (keys.KeyW) my += 1; if (keys.KeyS) my -= 1; if (keys.KeyA) mx -= 1; if (keys.KeyD) mx += 1;
  const sens = 0.0022 * S.sens;
  let lx = mdx * sens, ly = mdy * sens; mdx = mdy = 0;
  let fire = mouseFire, ads = mouseAds, sprint = !!(keys.ShiftLeft || keys.ShiftRight), crouchHeld = !!(keys.KeyC || keys.ControlLeft), tacHeld = !!keys.KeyQ, lethHeld = !!keys.KeyG;
  // --- controller ---
  const p = firstPad();
  if (p) {
    if (!I.padConnected) { I.padConnected = true; I.padName = prettyPad(p.id); G.onPad && G.onPad(true); }
    const b = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.35));
    const pressed = i => b(i) && !padPrev[i];
    const ax = p.axes;
    const [sx, sy] = stick(ax[0] || 0, ax[1] || 0, 1);
    const [rx, ry] = stick(ax[2] || 0, ax[3] || 0, 1.9);
    let any = Math.hypot(sx, sy) > 0 || Math.hypot(rx, ry) > 0; for (let i = 0; i < 16; i++) if (b(i)) any = true;
    if (any) I.mode = 'pad';
    if (G.state === 'play') {
      if (Math.abs(sx) + Math.abs(sy) > 0) { mx = sx; my = -sy; }
      const ps = S.padSens, yawRate = 3.6 * ps, pitchRate = 2.5 * ps;
      // vloeiende versnelling van de rechterstick (zoals op console)
      const tgtX = rx * yawRate, tgtY = ry * pitchRate * (S.invertY ? -1 : 1);
      padLook.x += (tgtX - padLook.x) * Math.min(1, dt * (Math.abs(tgtX) > Math.abs(padLook.x) ? 9 : 22));
      padLook.y += (tgtY - padLook.y) * Math.min(1, dt * (Math.abs(tgtY) > Math.abs(padLook.y) ? 9 : 22));
      if (Math.abs(rx) > 0.95) padLook.x *= 1 + dt * 0.8;
      lx += padLook.x * dt; ly += padLook.y * dt;
      const K = S.padMap;
      if (b(K.fire)) fire = true; if (b(K.ads)) ads = true;
      if (pressed(K.jump)) I.jump = true; if (pressed(K.crouch)) I.crouch = true;
      if (pressed(K.reload)) I.reload = true; if (pressed(K.swap)) I.swap = true; if (pressed(9)) I.pause = true;
      if (pressed(K.sprint)) sprintToggle = !sprintToggle;
      if (pressed(K.tac)) I.tac = true; if (pressed(K.leth)) I.leth = true; if (pressed(K.ult)) I.ult = true; if (pressed(K.streak)) I.streak = true; if (pressed(K.melee)) I.melee = true;
      if (b(K.tac)) tacHeld = true; if (b(K.leth)) lethHeld = true; if (b(K.crouch)) crouchHeld = true;
      if (my < 0.3) sprintToggle = false;
      if (sprintToggle) sprint = true;
    } else if (I.capture) {
      // knop toewijzen in het instellingenmenu: de eerstvolgende knop telt
      for (let i = 0; i < 16; i++) if (i !== 9 && i !== 8 && pressed(i)) { const cb = I.capture; I.capture = null; cb(i); break; }
      if (pressed(9)) { const cb = I.capture; I.capture = null; cb(-1); }
    } else {
      // menu-navigatie met D-pad / stick
      navCd -= dt;
      let dir = null;
      if (b(12) || sy < -0.6) dir = 'up'; else if (b(13) || sy > 0.6) dir = 'down'; else if (b(14) || sx < -0.6) dir = 'left'; else if (b(15) || sx > 0.6) dir = 'right';
      if (dir && navCd <= 0) { navCd = navCd < -0.5 ? 0.32 : 0.16; menuNav && menuNav(dir); } if (!dir) navCd = -1;
      if (pressed(0)) menuNav && menuNav('ok'); if (pressed(1)) menuNav && menuNav('back'); if (pressed(9)) I.pause = true;
      if (pressed(4) || pressed(6)) menuNav && menuNav('tabL'); if (pressed(5) || pressed(7)) menuNav && menuNav('tabR'); if (pressed(2)) menuNav && menuNav('alt');
      if (Math.abs(rx) + Math.abs(ry) > 0) menuNav && menuNav('scroll', ry * dt * 900);
    }
    padPrev = p.buttons.map((x, i) => b(i));
    I.pad = p;
  } else I.pad = null;
  // --- aanraakscherm ---
  if (G.state !== 'play') touchReset();
  if (isTouch) {
    if (touch.move.x || touch.move.y) { mx = touch.move.x; my = touch.move.y; }
    lx += touch.look.x * 0.0042 * S.touchSens; ly += touch.look.y * 0.0042 * S.touchSens; touch.look.x = touch.look.y = 0;
    if (touch.fire) fire = true; if (touch.ads) ads = true; if (touch.crouch) crouchHeld = true; if (touch.sprint) sprint = true; if (touch.tac) tacHeld = true; if (touch.leth) lethHeld = true;
    if (touch.move.y > 0.88 && Math.hypot(touch.move.x, touch.move.y) > 0.92) sprint = true;
  }
  const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
  I.move.x = mx; I.move.y = my; I.lookX = lx; I.lookY = ly * (I.mode === 'kbm' && S.invertY ? -1 : 1);
  I.fire = fire; I.ads = ads; I.sprint = sprint; I.crouchHeld = crouchHeld; I.tacHeld = tacHeld; I.lethHeld = lethHeld;
  // vasthouden om de bom te plaatsen/onschadelijk te maken: F, herlaadknop of de touch-herlaadknop
  I.use = !!(keys.KeyF || keys.KeyR) || !!(p && G.state === 'play' && p.buttons[S.padMap.reload] && p.buttons[S.padMap.reload].pressed) || touch.use;
}
export function rumble(strong, weak, ms) {
  const p = I.pad; if (!p || !p.vibrationActuator) return;
  try { p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch (e) {}
}

// ------------- aanraakbesturing -------------
let touchReset = () => {};
function setupTouch() {
  const tc = $('tc'); if (!tc) return;
  const zoneL = $('tzL'), zoneR = $('tzR'), joy = $('joy'), knob = $('knob');
  let jId = null, jx = 0, jy = 0, lId = null, lx = 0, ly = 0;
  const R = 56;
  touchReset = () => { if (jId !== null || touch.move.x || touch.move.y) { jId = null; touch.move.x = touch.move.y = 0; knob.style.transform = ''; joy.classList.remove('on', 'sprint'); } lId = null; touch.fire = false; touch.tac = touch.leth = false; };
  zoneL.addEventListener('pointerdown', e => { e.preventDefault(); jId = e.pointerId; zoneL.setPointerCapture(e.pointerId); const r = tc.getBoundingClientRect(); jx = e.clientX; jy = e.clientY; joy.style.left = (e.clientX - r.left) + 'px'; joy.style.top = (e.clientY - r.top) + 'px'; joy.classList.add('on'); I.mode = 'touch'; });
  zoneL.addEventListener('pointermove', e => { if (e.pointerId !== jId) return; let dx = e.clientX - jx, dy = e.clientY - jy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; if (l > R * 1.6) { jx = e.clientX - dx * 1.0; jy = e.clientY - dy * 1.0; } } touch.move.x = dx / R; touch.move.y = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; joy.classList.toggle('sprint', touch.move.y > 0.88 && Math.hypot(touch.move.x, touch.move.y) > 0.92); });
  const endJ = e => { if (e.pointerId !== jId) return; jId = null; touch.move.x = touch.move.y = 0; knob.style.transform = ''; joy.classList.remove('on', 'sprint'); };
  zoneL.addEventListener('pointerup', endJ); zoneL.addEventListener('pointercancel', endJ); zoneL.addEventListener('lostpointercapture', endJ);
  zoneR.addEventListener('pointerdown', e => { e.preventDefault(); lId = e.pointerId; zoneR.setPointerCapture(e.pointerId); lx = e.clientX; ly = e.clientY; I.mode = 'touch'; });
  zoneR.addEventListener('pointermove', e => { if (e.pointerId !== lId) return; touch.look.x += e.clientX - lx; touch.look.y += e.clientY - ly; lx = e.clientX; ly = e.clientY; });
  const endL = e => { if (e.pointerId === lId) lId = null; }; zoneR.addEventListener('pointerup', endL); zoneR.addEventListener('pointercancel', endL); zoneR.addEventListener('lostpointercapture', endL);
  // knoppen; de vuurknop kan ook slepen om te richten
  const btn = (id, down, up, drag) => {
    const el = $(id); let pid = null, px = 0, py = 0;
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; el.setPointerCapture(e.pointerId); px = e.clientX; py = e.clientY; el.classList.add('down'); I.mode = 'touch'; down(); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== pid || !drag) return; touch.look.x += e.clientX - px; touch.look.y += e.clientY - py; px = e.clientX; py = e.clientY; });
    const end = e => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('down'); up && up(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  };
  btn('tFire', () => { touch.fire = true; }, () => { touch.fire = false; }, true);
  btn('tFire2', () => { touch.fire = true; }, () => { touch.fire = false; }, true);
  btn('tAds', () => { touch.ads = !touch.ads; $('tAds').classList.toggle('act', touch.ads); });
  btn('tJump', () => { edge.jump = true; }, null, true);
  btn('tCrouch', () => { edge.crouch = true; touch.crouch = true; }, () => { touch.crouch = false; }, true);
  btn('tReload', () => { edge.reload = true; touch.use = true; }, () => { touch.use = false; });
  btn('tSwap', () => { edge.swap = true; });
  btn('tPause', () => { edge.pause = true; });
  btn('tTac', () => { edge.tac = true; touch.tac = true; }, () => { touch.tac = false; }, true);
  btn('tLeth', () => { edge.leth = true; touch.leth = true; }, () => { touch.leth = false; }, true);
  btn('tMelee', () => { edge.melee = true; });
  btn('tUlt', () => { edge.ult = true; });
  btn('tStreak', () => { edge.streak = true; });
}
export function resetTouchAds() { touch.ads = false; const a = $('tAds'); if (a) a.classList.remove('act'); }
