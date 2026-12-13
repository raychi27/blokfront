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
export const PAD_ACTIONS = [['fire', 'Schieten'], ['ads', 'Richten'], ['jump', 'Springen'], ['crouch', 'Bukken / sliden / liggen'], ['reload', 'Herladen'], ['swap', 'Wapen wisselen'],
  ['sprint', 'Sprinten'], ['melee', 'Mes / takedown'], ['tac', 'Tactisch'], ['leth', 'Dodelijk'], ['ult', 'Vaardigheid'], ['streak', 'Killstreak']];
export const PAD_PRESETS = {
  standaard: { fire: 7, ads: 6, jump: 0, crouch: 1, reload: 2, swap: 3, sprint: 10, melee: 11, tac: 4, leth: 5, ult: 12, streak: 15 },
  tactisch: { fire: 7, ads: 6, jump: 0, crouch: 11, reload: 2, swap: 3, sprint: 10, melee: 1, tac: 4, leth: 5, ult: 12, streak: 15 },
};
const KEY = 'blokfront3';
export const DEFAULTS = {
  sens: 1, padSens: 1, touchSens: 1, adsSens: 0.85, adsAcog: 0.85, adsScope: 0.85, fov: 85, gfx: 'normaal', sound: true, assist: true,
  invertY: false, primary: 'm4', secondary: 'pistol', diff: 'normal', xp: 0, best: 0, char: 'flits', tac: 'flash', leth: 'frag', mode: 'tdm', map: 'nexus', events: true,
};
function merge(s) {
  const pm = Object.assign({}, s.padMap || {});
  if (s.padMap && pm.melee === undefined) { // oudere indeling: mes toevoegen; ultimate van ◯ naar D-pad ↑
    if (pm.ult === 1) { pm.ult = 12; pm.melee = 1; }
    else { const used = new Set(Object.values(pm)); pm.melee = [11, 1, 13, 14].find(i => !used.has(i)) ?? 11; }
  }
  return Object.assign({}, DEFAULTS, s, { padMap: Object.assign({}, PAD_PRESETS.standaard, pm) });
}
export function loadSave() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  return merge(s);
}
// Opslag: localStorage, en in een claude.ai-artefact (waar localStorage vaak niet blijft) ook de persoonlijke opslag van het artefact.
let cloud = null, cloudT = 0;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(G.settings)); } catch (e) {}
  if (cloud) { clearTimeout(cloudT); cloudT = setTimeout(() => { cloud.set({ v: JSON.stringify(G.settings), t: Date.now() }).catch(() => {}); }, 1200); }
}
export async function cloudInit(onLoad) {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const ref = db.doc(`data/users/${id}/save`), snap = await ref.get();
    let push = false;
    if (snap.exists) { const d = snap.data(); let s = {}; try { s = JSON.parse(d.v) || {}; } catch (e) {}
      // de opgeslagen stand met de meeste XP wint
      if ((s.xp || 0) >= (G.settings.xp || 0)) { Object.assign(G.settings, merge(s)); try { localStorage.setItem(KEY, JSON.stringify(G.settings)); } catch (e) {} onLoad && onLoad(); }
      else push = true;
      cloud = ref;
    } else if (!(snap.metadata && snap.metadata.fromCache)) { cloud = ref; push = true; }
    if (push) save();
  } catch (e) { console.warn('cloud save', e); }
}
