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
export const G = {
  time: 0, actors: [], bots: [], player: null, world: null, scene: null, cam: null,
  settings: null, state: 'loading', match: null, timers: [], smokes: [],
};

const KEY = 'blokfront3';
export function loadSave() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  return Object.assign({
    sens: 1, padSens: 1, touchSens: 1, adsSens: 0.85, fov: 85, gfx: 'normaal', sound: true, assist: true,
    invertY: false, primary: 'm4', secondary: 'pistol', diff: 'normal', xp: 0, best: 0, char: 'flits', tac: 'flash', leth: 'frag',
  }, s);
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(G.settings)); } catch (e) {} }
