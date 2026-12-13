import * as THREE from 'three';
export const V3 = THREE.Vector3;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
export const $ = id => document.getElementById(id);

// gedeelde spelstatus: modules hangen hier hun onderdelen aan
export const SHIELD = 50;
export const G = {
  time: 0, actors: [], bots: [], player: null, world: null, scene: null, cam: null,
  settings: null, state: 'loading', match: null, timers: [], smokes: [],
};

// controller-indelingen (standaard gamepad-nummering, PlayStation-namen)
export const PAD_NAMES = ['✕', '◯', '▢', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'];
export const PAD_ACTIONS = [['fire', 'Schieten'], ['ads', 'Richten'], ['jump', 'Springen'], ['crouch', 'Bukken / sliden'], ['reload', 'Herladen'], ['swap', 'Wapen wisselen'],
  ['sprint', 'Sprinten'], ['tac', 'Tactisch'], ['leth', 'Dodelijk'], ['ult', 'Ultimate'], ['streak', 'Killstreak']];
export const PAD_PRESETS = {
  standaard: { fire: 7, ads: 6, jump: 0, crouch: 1, reload: 2, swap: 3, sprint: 10, tac: 4, leth: 5, ult: 12, streak: 15 },
  tactisch: { fire: 7, ads: 6, jump: 0, crouch: 11, reload: 2, swap: 3, sprint: 10, tac: 4, leth: 5, ult: 1, streak: 15 },
};
const KEY = 'blokfront3';
export function loadSave() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  return Object.assign({
    sens: 1, padSens: 1, touchSens: 1, adsSens: 0.85, fov: 85, gfx: 'normaal', sound: true, assist: true,
    invertY: false, primary: 'm4', secondary: 'pistol', diff: 'normal', xp: 0, best: 0, char: 'flits', tac: 'flash', leth: 'frag', mode: 'tdm', map: 'nexus',
  }, s, { padMap: Object.assign({}, PAD_PRESETS.standaard, s.padMap || {}) });
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(G.settings)); } catch (e) {} }
