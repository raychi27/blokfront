// Voortgang: spelerslevel (account-XP), wapenlevels (wapen-XP), perks en wat er vrijgespeeld is.
import { G } from './util.js';
import { WEAPONS, ATT, SLOTS, slotsFor, attOptions, attUnlockLevel, attDef, wlevel, wxpFor, WMAX, MAX_ATT } from './guns.js';

// ---------------- perks: 3 plekken, per plek kies je er één ----------------
export const PERKS = {
  taai: { slot: 0, lvl: 1, name: 'Taai', icon: '♥', desc: 'Je HP begint al na 2,5 s te herstellen (normaal 4 s).' },
  aaseter: { slot: 0, lvl: 2, name: 'Aaseter', icon: '▤', desc: 'Vijanden laten munitie vallen: kogels voor beide wapens en soms een granaat.' },
  explo: { slot: 0, lvl: 5, name: 'Explosiebestendig', icon: '✹', desc: '50% minder schade van granaten, C4, raketten en killstreaks.' },
  masker: { slot: 0, lvl: 8, name: 'Tactisch masker', icon: '◐', desc: 'Flits- en schokgranaten werken veel korter op jou.' },
  snel: { slot: 1, lvl: 1, name: 'Snelle handen', icon: '⟲', desc: '30% sneller herladen en sneller van wapen wisselen.' },
  licht: { slot: 1, lvl: 3, name: 'Lichtvoetig', icon: '»', desc: 'Sneller sprinten en direct schieten na een sprint.' },
  vast: { slot: 1, lvl: 6, name: 'Vaste hand', icon: '⌖', desc: '30% minder spreiding zonder richten, nauwelijks wegspringen als je geraakt wordt.' },
  hardline: { slot: 1, lvl: 9, name: 'Streakjager', icon: '★', desc: 'Killstreaks kosten 1 kill minder.' },
  spotter: { slot: 2, lvl: 1, name: 'Spotter', icon: '◉', desc: 'Vijanden die schieten blijven 4 s op je minimap staan.' },
  spook: { slot: 2, lvl: 4, name: 'Spook', icon: '☖', desc: 'Onzichtbaar voor de vijandelijke Scanner, drone en helikopter.' },
  stil: { slot: 2, lvl: 7, name: 'Stille stap', icon: '∿', desc: 'Je voetstappen maken geen geluid: bots horen alleen je schoten.' },
  bewust: { slot: 2, lvl: 10, name: 'Gevechtsbewustzijn', icon: '⚠', desc: 'Een pijl aan de rand van je scherm als een vijand je ziet.' },
};
export const PERK_SLOTS = ['Overleven', 'Wapen & beweging', 'Informatie & sluipen'];
export const DEFAULT_PERKS = ['taai', 'snel', 'spotter'];
export const hasPerk = (a, id) => !!(a && a.perks && a.perks.includes(id));

// ---------------- spelerslevel ----------------
export const PMAX = 30;
export const pxpFor = n => 400 * (n - 1) + 60 * (n - 1) * (n - 1);
export function plevel(xp) { let n = 1; while (n < PMAX && xp >= pxpFor(n + 1)) n++; return n; }
export const myLevel = () => plevel(G.settings.xp || 0);
export function levelProgress(xp, lvl, fn, max) { if (lvl >= max) return 1; const a = fn(lvl), b = fn(lvl + 1); return (xp - a) / (b - a); }

// ---------------- vrijgespeeld? ----------------
export const all = () => !!G.settings.unlockAll;
export const wxp = k => (G.settings.wxp && G.settings.wxp[k]) || 0;
export const weaponLevel = k => wlevel(wxp(k));
export const attUnlocked = (k, id) => all() || weaponLevel(k) >= attUnlockLevel(id);
export const perkUnlocked = id => all() || myLevel() >= PERKS[id].lvl;
// gekozen attachments van een wapen, alleen wat vrijgespeeld is, past en maximaal 5
export function chosenAtt(k) {
  const a = Object.assign({}, (G.settings.att && G.settings.att[k]) || {}), out = {};
  if (a.grip && !a.under) a.under = a.grip; // oude opslag: 'grip' heet nu 'under'
  let n = 0;
  for (const s of slotsFor(k)) if (a[s] && attOptions(k, s).includes(a[s]) && attUnlocked(k, a[s]) && n < MAX_ATT) { out[s] = a[s]; n++; }
  return out;
}
export function chosenPerks() {
  const p = (G.settings.perks || DEFAULT_PERKS).slice(0, 3);
  return [0, 1, 2].map(i => (p[i] && PERKS[p[i]] && PERKS[p[i]].slot === i && perkUnlocked(p[i])) ? p[i] : DEFAULT_PERKS[i]);
}

// ---------------- XP geven ----------------
// tijdens een potje: wapen-XP per kill; geeft een melding als er iets vrijkomt
export function addWeaponXP(k, n, notify) {
  if (!WEAPONS[k] || WEAPONS[k].noAtt && k !== 'rpg') return;
  const S = G.settings; S.wxp = S.wxp || {}; const before = wlevel(S.wxp[k] || 0);
  S.wxp[k] = (S.wxp[k] || 0) + n; const after = wlevel(S.wxp[k]);
  if (after > before && notify) {
    const got = slotsFor(k).flatMap(s => attOptions(k, s)).filter(id => attUnlockLevel(id) > before && attUnlockLevel(id) <= after);
    const names = got.map(id => attDef(id).name);
    notify(`${WEAPONS[k].name} LEVEL ${after}`, names.length ? names.join(', ') + ' vrijgespeeld' : '');
  }
}
export function addPlayerXP(n) {
  const S = G.settings, before = plevel(S.xp || 0); S.xp = (S.xp || 0) + n; const after = plevel(S.xp);
  const perks = Object.entries(PERKS).filter(([, p]) => p.lvl > before && p.lvl <= after).map(([, p]) => p.name);
  return { before, after, perks };
}
export { WMAX, wxpFor };
