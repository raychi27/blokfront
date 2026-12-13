// Kogels: straal tegen de wereld en tegen trefzones (hoofd, romp, benen) van tegenstanders.
import { G, V3, rand } from './util.js';
import { WEAPONS, damageAt } from './guns.js';
import { HITZONES } from './models.js';
import { impact, hitPuff, tracer } from './fx.js';
import { sfx } from './audio.js';

const tmp = new V3(), c = new V3();
function raySphere(o, d, p, r) {
  const ox = o.x - p.x, oy = o.y - p.y, oz = o.z - p.z, b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc;
  if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : -1;
}
// trefbollen van een actor (bots: uit het skelet; speler: uit positie en hoogte)
export function zonesOf(a, out = []) {
  out.length = 0;
  if (a.zones) return a.zones(out);
  if (a.soldier) {
    const B = a.soldier.bones;
    for (const [bn, r, z, off] of HITZONES) { const p = B[bn].getWorldPosition(new V3()); p.y += off; out.push([p, r, z]); }
  } else {
    const y = a.pos.y, h = a.height;
    out.push([new V3(a.pos.x, y + h - 0.12, a.pos.z), 0.14, 'head'], [new V3(a.pos.x, y + h * 0.72, a.pos.z), 0.24, 'body'],
      [new V3(a.pos.x, y + h * 0.5, a.pos.z), 0.22, 'body'], [new V3(a.pos.x, y + h * 0.25, a.pos.z), 0.18, 'leg']);
  }
  return out;
}
const zbuf = [];
export function traceShot(shooter, o, d, max = 220) {
  const wh = G.world.ray(o, d, max);
  let best = wh ? wh.t : max, hitA = null, zone = null;
  for (const a of G.actors) {
    if (a === shooter || !a.alive || a.team === shooter.team) continue;
    c.set(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z);
    const t = tmp.subVectors(c, o).dot(d); if (t < 0 || t > best + 1) continue;
    tmp.copy(o).addScaledVector(d, t); if (tmp.distanceTo(c) > (a.hitR || 1.25)) continue;
    for (const [p, r, z] of zonesOf(a, zbuf)) { const tt = raySphere(o, d, p, r); if (tt > 0 && tt < best) { best = tt; hitA = a; zone = z; } }
  }
  return { t: best, actor: hitA, zone, world: hitA ? null : wh, point: o.clone().addScaledVector(d, best) };
}

// uitgang van een straal door een doos (voor doorschieten)
function boxExit(b, o, d) {
  let t = 1e9;
  for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(dd) < 1e-9) continue; const t1 = Math.max((lo - oo) / dd, (hi - oo) / dd); if (t1 < t) t = t1; }
  return t;
}
export function fireBullet(shooter, o, d, wkey, from, showTracer = true, Wst = null) {
  const W = Wst || WEAPONS[wkey], max = W.maxRange || 220;
  let start = o, travelled = 0, mul = 1, pens = 0, h, end;
  for (let guard = 0; guard < 6; guard++) {
    h = traceShot(shooter, start, d, max - travelled); end = h.point;
    if (h.actor) {
      const zm = h.zone === 'head' ? W.head : h.zone === 'leg' ? (W.legMult || 0.9) : 1;
      applyDamage(h.actor, damageAt(W, travelled + h.t) * zm * mul * (shooter._m ? shooter._m.dmg : 1), shooter, h.zone, d, wkey);
      hitPuff(h.point); if (pens && shooter === G.player) G.onWallbang && G.onWallbang();
      break;
    }
    if (!h.world) break;
    const b = h.world.box;
    impact(h.world.point, h.world.normal, b.surf, !b.glass);
    if (Math.random() < 0.3) sfx(b.surf === 'metal' ? 'metal' : 'impact', h.world.point);
    if (b.wallRef) { G.hitWall && G.hitWall(b.wallRef, damageAt(W, travelled + h.t) * mul * (W.pellets ? 1.5 : 1), shooter); break; }
    if (b.glass) { G.breakGlass && G.breakGlass(b, d); mul *= 0.92; travelled += h.t + 0.02; start = h.point.clone().addScaledVector(d, 0.02); continue; }
    if (b.barrel) { G.hitBarrel && G.hitBarrel(b.barrel, damageAt(W, travelled + h.t) * mul, shooter); break; }
    if (b.pen && pens < 2 && !W.rocket) {
      const th = boxExit(b, h.point, d); if (th > 0.5) break;
      const ex = h.point.clone().addScaledVector(d, th + 0.01);
      impact(ex, d.clone(), b.surf, true);
      mul *= Math.min(0.95, b.pen * (W.pen || 1)); pens++; travelled += h.t + th; start = ex; continue;
    }
    break;
  }
  const final = { ...h, point: end, t: end.distanceTo(o) };
  if (showTracer && from) tracer(from, end, 320 + rand(0, 80), shooter === G.player ? 0.8 : 1.1);
  // kogel die vlak langs de speler vliegt
  const P = G.player;
  if (P && shooter !== P && P.alive && h.actor !== P) {
    c.set(P.pos.x, P.pos.y + P.height - 0.15, P.pos.z);
    const t = tmp.subVectors(c, o).dot(d);
    if (t > 2 && t < final.t) { tmp.copy(o).addScaledVector(d, t); if (tmp.distanceTo(c) < 1.6) sfx('whiz'); }
  }
  return final;
}

export function applyDamage(target, dmg, attacker, zone, dir, wkey) {
  if (!target.alive || G.state === 'end') return;
  if (attacker === G.player && target !== G.player && G.rep && !target.isDrone) { G.rep.dmg += Math.min(dmg, target.hp + (target.shield || 0)); if (WEAPONS[wkey] && wkey !== 'turret' && wkey !== 'heli' && wkey !== 'drone') { G.rep.hits++; if (zone === 'head') G.rep.heads++; } }
  // schild vangt eerst de schade op (laadt niet vanzelf op), daarna gaat het van je HP af
  if (target.shield > 0) { const a = Math.min(target.shield, dmg); target.shield -= a; dmg -= a; target.shieldHitT = G.time; if (target.shield <= 0 && target.onShieldBreak) target.onShieldBreak(); }
  target.hp -= dmg; target.lastHit = G.time; target.lastAttacker = attacker;
  // Havik: geraakte vijanden gloeien 2 s op
  if (attacker && attacker.kit && attacker.kit.char === 'havik' && attacker !== target) { target.pingUntil = G.time + 2; if (attacker.remember && target.pos) attacker.remember(target, true, 1); }
  target.onHurt && target.onHurt(dmg, attacker, dir, zone);
  const kill = target.hp <= 0;
  if (attacker === G.player) G.onHitMarker && G.onHitMarker(zone === 'head', kill);
  if (kill) { target.hp = 0; target.alive = false; G.onKill && G.onKill(attacker, target, wkey, zone === 'head'); }
}

// geluid dat bots kunnen horen (schoten, voetstappen)
export function makeNoise(actor, radius) { for (const b of G.bots) if (b.alive && b.team !== actor.team && b.pos.distanceTo(actor.pos) < radius) b.hear && b.hear(actor); }
