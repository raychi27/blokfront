// Kaart-events: één keer per wedstrijd verandert er iets op de map.
// Nexus: reactoralarm (hal op slot, via de tunnel), Sneeuwbasis: sneeuwstorm,
// Kantoor: stroomstoring met onweer, Haven: de kraan zet een container neer.
import * as THREE from 'three';
import { G, V3, rand, lerp, clamp } from './util.js';
import { sfx } from './audio.js';
import { applyDamage } from './combat.js';
import { TEXS, puff } from './fx.js';

let R = null; // { scene, sun, hemi }
let ev = null, extra = [], added = [];
export function initEvents(refs) { R = refs; }

const NAMES = {
  nexus: ['REACTORALARM', 'De reactorhal gaat op slot — neem de tunnel of de loopbrug'],
  sneeuw: ['SNEEUWSTORM', 'Zicht bijna nul — vijanden zien jou ook slecht'],
  kantoor: ['STROOMSTORING', 'Het licht valt uit en er komt onweer'],
  haven: ['KRAAN IN BEWEGING', 'Een container wordt neergezet — niet eronder gaan staan!'],
  station: ['TREINVERKEER', 'Er razen treinen door het station — blijf van het spoor!'],
  medina: ['DE TUNNEL LOOPT ONDER', 'Water stroomt de kelder in — je hebt 15 seconden om eruit te komen!'],
};
export function eventName() { return ev && ev.on ? NAMES[ev.key][0] : ''; }

// begin van de wedstrijd: plan het event
export function setupEvents() {
  clearEvents();
  const W = G.world; if (!W || !NAMES[W.mapKey] || G.settings.events === false) return;
  ev = { key: W.mapKey, at: rand(95, 150), dur: 60, on: false, done: false, t: 0 };
}
export function updateEvents(dt) {
  if (!ev || ev.done || G.state !== 'play') return;
  if (!ev.on) { if (G.time >= ev.at) start(); return; }
  ev.t += dt; const k = ev.t, left = ev.dur - ev.t;
  const f = FX[ev.key]; f.update && f.update(dt, k, left);
  if (left <= 0) { ev.on = false; ev.done = true; f.end && f.end(); G.onEvent && G.onEvent(NAMES[ev.key][0] + ' VOORBIJ', ''); }
}
function start() {
  ev.on = true; ev.t = 0; const f = FX[ev.key]; f.start && f.start();
  G.onEvent && G.onEvent(NAMES[ev.key][0], NAMES[ev.key][1]);
}
export function clearEvents() {
  if (ev && ev.on) { const f = FX[ev.key]; f.end && f.end(true); }
  for (const o of extra) o.parent && o.parent.remove(o); extra = [];
  for (const b of added) { b.solid = false; b.shoot = false; b.floor = false; } added = [];
  if (G.world && G.world.nav) for (const n of G.world.nav) n.danger = 0;
  ev = null; G.visRange = 70;
}

// navigatie: knooppunten in een rechthoek (on)begaanbaar maken
function blockNav(x0, z0, x1, z1, y0, y1, on) {
  for (const n of G.world.nav) if (n.x > x0 && n.x < x1 && n.z > z0 && n.z < z1 && n.y >= y0 && n.y <= y1) n.danger = on ? 800 : 0;
  for (const b of G.bots) b.path = null;
}
const lerpCol = (a, b, k) => a.clone().lerp(b, k);
function addBox(b) { added.push(b); return G.world.add(b); }

const FX = {
  // ---------------- Nexus: reactoralarm ----------------
  nexus: {
    start() {
      const W = G.world, mat = new THREE.MeshStandardMaterial({ color: '#3a1d1d', roughness: 0.5, metalness: 0.7, emissive: '#ff2a1a', emissiveIntensity: 0.25 });
      // deuren van de hal (begane grond): [x, z, breedte, langs x?]
      const doors = [[-5, -8, 2.2, 1], [5, -8, 2.2, 1], [0, 8, 3, 1], [-6, 8, 2.2, 1], [6, 8, 2.2, 1], [-10, 0, 3, 0], [10, 0, 3, 0]];
      ev.doors = doors.map(([x, z, w, ax]) => {
        const hw = w / 2 + 0.05, b = addBox({ x0: ax ? x - hw : x - 0.18, x1: ax ? x + hw : x + 0.18, z0: ax ? z - 0.18 : z - hw, z1: ax ? z + 0.18 : z + hw, y0: 0, y1: 3.05, solid: true, shoot: true, floor: false, surf: 'metal' });
        const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 3.05, b.z1 - b.z0), mat); m.position.set((b.x0 + b.x1) / 2, 4.6, (b.z0 + b.z1) / 2); m.castShadow = true; R.scene.add(m); extra.push(m);
        for (let i = -1; i <= 1; i += 2) { const s = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.3 : 0.4, 0.12, ax ? 0.4 : 0.3), new THREE.MeshBasicMaterial({ color: '#ffcc00' })); m.add(s); s.position.set(ax ? i * (w / 4) : 0, -0.6, ax ? 0 : i * (w / 4)); }
        return { b, m };
      });
      for (const { b } of ev.doors) blockNav(b.x0 - 0.7, b.z0 - 0.7, b.x1 + 0.7, b.z1 + 0.7, -1, 1, true);
      ev.light = new THREE.PointLight('#ff2a1a', 0, 26, 1.4); ev.light.position.set(0, 6, 0); R.scene.add(ev.light); extra.push(ev.light);
      if (W.reactorGlow) { ev.glowCol = W.reactorGlow.material.emissive.clone(); }
      ev.next = 0;
    },
    update(dt, k, left) {
      const W = G.world, pulse = 0.5 + 0.5 * Math.sin(G.time * 6);
      for (const d of ev.doors) d.m.position.y = lerp(d.m.position.y, left < 2 ? 4.6 : 1.525, Math.min(1, dt * 3));
      if (left < 2 && !ev.opened) { ev.opened = true; for (const d of ev.doors) { d.b.solid = false; d.b.shoot = false; } sfx('alarm'); }
      ev.light.intensity = 25 * pulse;
      if (W.reactorGlow) W.reactorGlow.material.emissive.setRGB(1, 0.15 + 0.2 * pulse, 0.1);
      if (G.time > ev.next) { ev.next = G.time + 1.6; sfx('alarm'); }
    },
    end(hard) {
      const W = G.world; if (ev.doors) for (const d of ev.doors) { d.b.solid = false; d.b.shoot = false; d.m.visible = false; }
      if (!hard && ev.doors) for (const { b } of ev.doors) blockNav(b.x0 - 0.7, b.z0 - 0.7, b.x1 + 0.7, b.z1 + 0.7, -1, 1, false);
      if (W.reactorGlow && ev.glowCol) W.reactorGlow.material.emissive.copy(ev.glowCol);
    },
  },
  // ---------------- Sneeuwbasis: sneeuwstorm ----------------
  sneeuw: {
    start() {
      const f = R.scene.fog; ev.fog = [f.near, f.far, f.color.clone()];
      const N = 2600, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = rand(-30, 30); pos[i * 3 + 1] = rand(-2, 22); pos[i * 3 + 2] = rand(-30, 30); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      ev.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0, depthWrite: false, fog: false })); ev.snow.frustumCulled = false; R.scene.add(ev.snow); extra.push(ev.snow);
      ev.next = 0;
    },
    update(dt, k, left) {
      const f = R.scene.fog, a = clamp(Math.min(k / 5, left / 5), 0, 1);
      f.near = lerp(ev.fog[0], 4, a); f.far = lerp(ev.fog[1], 34, a); f.color.copy(lerpCol(ev.fog[2], new THREE.Color('#e9eef4'), a));
      G.visRange = lerp(70, 24, a);
      ev.snow.material.opacity = 0.85 * a; ev.snow.position.copy(G.cam.position);
      const p = ev.snow.geometry.attributes.position, arr = p.array;
      for (let i = 0; i < arr.length; i += 3) { arr[i] += dt * 9; arr[i + 1] -= dt * 6; arr[i + 2] += dt * 3; if (arr[i + 1] < -6) { arr[i + 1] = 20; } if (arr[i] > 30) arr[i] -= 60; if (arr[i + 2] > 30) arr[i + 2] -= 60; }
      p.needsUpdate = true;
      if (G.time > ev.next) { ev.next = G.time + rand(2.5, 4.5); sfx('wind'); }
    },
    end() { const f = R.scene.fog; if (ev.fog) { f.near = ev.fog[0]; f.far = ev.fog[1]; f.color.copy(ev.fog[2]); } G.visRange = 70; },
  },
  // ---------------- Kantoor: stroomstoring + onweer ----------------
  kantoor: {
    start() {
      const W = G.world, f = R.scene.fog;
      ev.base = { sun: R.sun.intensity, hemi: R.hemi.intensity, env: R.scene.environmentIntensity, fog: [f.near, f.far, f.color.clone()], white: W.mats.white.emissiveIntensity, warm: W.mats.warm.emissiveIntensity };
      const U = G.skyM && G.skyM.uniforms; if (U) ev.sky = [U.top.value.clone(), U.mid.value.clone(), U.hor.value.clone()];
      ev.next = G.time + 3; ev.flash = 0; sfx('power');
    },
    update(dt, k, left) {
      const W = G.world, B = ev.base, f = R.scene.fog, a = clamp(Math.min(k / 2, left / 3), 0, 1);
      if (G.time > ev.next) { ev.next = G.time + rand(5, 9); ev.flash = 0.35; setTimeout(() => sfx('thunder'), rand(300, 1200)); }
      ev.flash = Math.max(0, ev.flash - dt); const fl = ev.flash > 0.25 || (ev.flash > 0.08 && ev.flash < 0.14) ? 1 : 0;
      R.sun.intensity = lerp(B.sun, B.sun * 0.12, a) + fl * 3; R.hemi.intensity = lerp(B.hemi, B.hemi * 0.26, a) + fl * 1.5; R.scene.environmentIntensity = lerp(B.env, B.env * 0.18, a) + fl * 0.3;
      f.near = lerp(B.fog[0], 18, a); f.far = lerp(B.fog[1], 95, a); f.color.copy(lerpCol(B.fog[2], new THREE.Color('#2c3038'), a));
      W.mats.white.emissiveIntensity = lerp(B.white, 0.05, a); W.mats.warm.emissiveIntensity = lerp(B.warm, 0.05, a);
      G.visRange = lerp(70, 36, a);
      const U = G.skyM && G.skyM.uniforms; if (U && ev.sky) { const st = ['#1a1d24', '#2a2f39', '#3b404a']; ['top', 'mid', 'hor'].forEach((n, i) => U[n].value.copy(ev.sky[i]).lerp(new THREE.Color(st[i]), a * (1 - fl * 0.5))); }
    },
    end() { const W = G.world, B = ev.base; if (!B) return; R.sun.intensity = B.sun; R.hemi.intensity = B.hemi; R.scene.environmentIntensity = B.env; const f = R.scene.fog; f.near = B.fog[0]; f.far = B.fog[1]; f.color.copy(B.fog[2]); W.mats.white.emissiveIntensity = B.white; W.mats.warm.emissiveIntensity = B.warm; G.visRange = 70; const U = G.skyM && G.skyM.uniforms; if (U && ev.sky) ['top', 'mid', 'hor'].forEach((n, i) => U[n].value.copy(ev.sky[i])); },
  },
  // ---------------- Haven: kraan zet een container neer ----------------
  haven: {
    start() {
      const W = G.world, g = new THREE.Group();
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 6), W.mats.contY); c.position.y = 1.3; c.castShadow = true; g.add(c);
      for (const s of [-1, 1]) { const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 4), W.mats.trim); cab.position.set(0, 3.1, s * 2.4); cab.userData.cable = true; g.add(cab); }
      g.position.set(22, 12.5, 25); R.scene.add(g); extra.push(g); ev.box = g;
      ev.land = new V3(22, 0, 9.5); ev.phase = 0; ev.warned = false; sfx('horn');
    },
    update(dt, k) {
      const g = ev.box, L = ev.land;
      if (ev.phase === 0) { g.position.z = Math.max(L.z, g.position.z - dt * 1.6); if (g.position.z <= L.z) { ev.phase = 1; } }
      else if (ev.phase === 1) {
        if (!ev.warned) { ev.warned = true; ev.ring = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6.2), new THREE.MeshBasicMaterial({ color: '#ff3020', transparent: true, opacity: 0.5, depthWrite: false })); ev.ring.rotation.x = -Math.PI / 2; ev.ring.position.set(L.x, 0.06, L.z); R.scene.add(ev.ring); extra.push(ev.ring); ev.dropAt = G.time + 7; sfx('horn'); }
        ev.ring.material.opacity = 0.3 + 0.3 * Math.abs(Math.sin(G.time * 8));
        if (G.time > ev.dropAt) { g.position.y = Math.max(0, g.position.y - dt * 14); if (g.position.y <= 0) { ev.phase = 2; land(); } }
      }
      for (const o of g.children) if (o.userData.cable) { const h = 15 - g.position.y - 2.6; o.scale.y = Math.max(0.1, h); o.position.y = 2.6 + h / 2; }
    },
    end() {},
  },
};
// ligt een punt boven/in een van de overstromende rechthoeken?
const inRects = (rects, p) => rects.some(r => p.x > r[0] - 0.2 && p.x < r[2] + 0.2 && p.z > r[1] - 0.2 && p.z < r[3] + 0.2);
FX.medina = {
  start() {
    const W = G.world, F = W.flood; if (!F) return;
    const mat = new THREE.MeshStandardMaterial({ color: '#2b7b96', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide });
    ev.water = F.rects.map(r => { const m = new THREE.Mesh(new THREE.BoxGeometry(r[2] - r[0], 1, r[3] - r[1]), mat); m.position.set((r[0] + r[2]) / 2, F.y, (r[1] + r[3]) / 2); m.scale.y = 0.01; m.renderOrder = 2; R.scene.add(m); extra.push(m); return m; });
    // waterval door de trapgaten (sier)
    ev.falls = [];
    for (const r of F.falls || []) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r[3], 3.2), new THREE.MeshBasicMaterial({ color: '#9fd8ea', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })); m.position.set(r[0], -1.6, r[1]); m.rotation.y = r[2]; R.scene.add(m); extra.push(m); ev.falls.push(m); }
    for (const r of F.rects) blockNav(r[0] - 0.6, r[1] - 0.6, r[2] + 0.6, r[3] + 0.6, -5, -0.9, true);
    ev.hs = W.hotspots; W.hotspots = W.hotspots.filter(h => !(h.y < -1 && inRects(F.rects, h)));
    for (const b of G.bots) { if (b.hold && b.hold.spot.y < -1) b.hold = null; b.goal = null; b.path = null; }
    ev.next = 0; ev.tick = 0; ev.under = false; ev.fog = null; ev.said = 15; sfx('alarm');
  },
  update(dt, k, left) {
    const W = G.world, F = W.flood; if (!F || !ev.water) return;
    const rise = clamp(k / 15, 0, 1), fall = clamp((left - 1) / 7, 0, 1);
    const lv = F.y + (F.top - F.y) * Math.pow(rise, 1.4) * fall; ev.level = lv;
    for (const m of ev.water) { const h = Math.max(0.01, lv - F.y); m.scale.y = h; m.position.y = F.y + h / 2; }
    for (const m of ev.falls) { m.visible = k < 16; m.material.opacity = 0.35 + 0.2 * Math.sin(G.time * 20 + m.position.x); }
    // aftellen en alarm zolang je nog weg kunt
    if (k < 15 && G.time > ev.next) { ev.next = G.time + 1.5; sfx('alarm'); }
    const s = Math.ceil(15 - k); if (k < 15 && s <= 10 && s < ev.said && (s === 10 || s <= 5) && G.player && inRects(F.rects, G.player.pos) && G.player.pos.y < -0.9) { ev.said = s; G.onEvent && G.onEvent('ERUIT! ' + s, 'De tunnel loopt vol water'); }
    // na 15 s: wie nog onder water is, verdrinkt
    ev.tick -= dt;
    if (k >= 15 && left > 3 && ev.tick <= 0) { ev.tick = 0.5;
      for (const a of G.actors) if (a.alive && !a.isDrone && !a.isDummy && a.pos.y + 1.1 < lv && inRects(F.rects, a.pos)) applyDamage(a, 26, { team: -1, neutral: true, name: 'Water' }, 'body', new V3(0, -1, 0), 'drown'); }
    // onder water kijken: blauw en wazig
    const c = G.cam.position, under = c.y < lv - 0.02 && inRects(F.rects, c), f = R.scene.fog;
    if (under && !ev.under) { ev.under = true; ev.fog = [f.near, f.far, f.color.clone()]; f.near = 0.2; f.far = 9; f.color.set('#1e5f74'); }
    else if (!under && ev.under) { ev.under = false; if (ev.fog) { f.near = ev.fog[0]; f.far = ev.fog[1]; f.color.copy(ev.fog[2]); } }
  },
  end(hard) {
    const W = G.world, F = W.flood; if (ev.hs) W.hotspots = ev.hs;
    if (ev.under && ev.fog) { const f = R.scene.fog; f.near = ev.fog[0]; f.far = ev.fog[1]; f.color.copy(ev.fog[2]); ev.under = false; }
    if (!hard && F) for (const r of F.rects) blockNav(r[0] - 0.6, r[1] - 0.6, r[2] + 0.6, r[3] + 0.6, -5, -0.9, false);
  },
};
FX.station = {
  start() {
    const W = G.world, T = W.train; if (!T) return;
    // trein: twee rijtuigen
    const body = new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: 0.35, metalness: 0.6 }), band = new THREE.MeshStandardMaterial({ color: '#c8322a', roughness: 0.5 }),
      win = new THREE.MeshStandardMaterial({ color: '#1b232d', roughness: 0.1, metalness: 0.5 }), lampM = new THREE.MeshBasicMaterial({ color: '#fff6d0' });
    const g = new THREE.Group(), L = 17;
    for (let i = 0; i < 2; i++) { const zc = -i * (L + 0.8) - L / 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.1, L), body); b.position.set(0, 1.85, zc); b.castShadow = true; g.add(b);
      const st = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.35, L), band); st.position.set(0, 1.0, zc); g.add(st);
      const w = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.8, L - 2), win); w.position.set(0, 2.3, zc); g.add(w);
      const r = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, L - 0.6), win); r.position.set(0, 3.5, zc); g.add(r); }
    for (const s of [-0.9, 0.9]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.05), lampM); l.position.set(s, 1.2, 0.02); g.add(l); }
    g.visible = false; R.scene.add(g); extra.push(g); ev.trainG = g; ev.trainLen = 2 * L + 0.8;
    // waarschuwingslampen langs beide sporen
    ev.warnM = new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0 });
    ev.warn = T.tracks.map(cx => { const m = new THREE.Group(); for (const sx of [-1.85, 1.85]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 40), ev.warnM); s.position.set(cx + sx, T.y + 0.35, 0); m.add(s); } R.scene.add(m); extra.push(m); m.visible = false; return m; });
    blockNav(-4.2, -27, 4.2, 27, -6, -4.2, true);
    ev.hs = W.hotspots; W.hotspots = W.hotspots.filter(h => !(h.y < -4.2 && Math.abs(h.x) < 4.2));
    for (const b of G.bots) { if (b.hold && b.hold.spot.y < -4.2) b.hold = null; b.goal = null; b.path = null; }
    ev.pass = null; ev.nextTrain = G.time + 5; ev.track = Math.random() < 0.5 ? 0 : 1; ev.hornAt = 0;
  },
  update(dt, k, left) {
    const W = G.world, T = W.train; if (!T || !ev.trainG) return;
    const g = ev.trainG, P = G.player;
    // volgende trein aankondigen (4 s knipperen + toeter)
    if (!ev.pass && left > 6) {
      const tt = ev.nextTrain - G.time, w = ev.warn[ev.track];
      w.visible = tt < 4.5; ev.warnM.opacity = tt < 4.5 ? (Math.sin(G.time * 14) > 0 ? 0.95 : 0.15) : 0;
      if (tt < 4.5 && G.time > ev.hornAt) { ev.hornAt = G.time + 2; sfx('horn'); if (P && P.alive && P.pos.y < -4 && Math.abs(P.pos.x) < 4.2) G.onEvent && G.onEvent('TREIN!', 'Van het spoor af!'); }
      if (tt <= 0) { const dir = Math.random() < 0.5 ? 1 : -1; ev.pass = { cx: T.tracks[ev.track], dir, z: -dir * T.z }; g.position.set(ev.pass.cx, T.y, ev.pass.z); g.rotation.y = dir > 0 ? 0 : Math.PI; g.visible = true; w.visible = false; sfx('wind'); }
    }
    if (ev.pass) {
      const p = ev.pass; p.z += p.dir * 34 * dt; g.position.z = p.z;
      // de trein loopt van kop (p.z) naar staart (p.z - dir*len)
      const zA = Math.min(p.z, p.z - p.dir * ev.trainLen), zB = Math.max(p.z, p.z - p.dir * ev.trainLen);
      for (const a of G.actors) if (a.alive && !a.isDummy && Math.abs(a.pos.x - p.cx) < 1.75 && a.pos.y < T.y + 3.2 && a.pos.z > zA - 0.4 && a.pos.z < zB + 0.4) applyDamage(a, 999, { team: -1, neutral: true, name: 'Trein' }, 'body', new V3(0, 0, p.dir), 'train');
      if (P && P.alive) { const d = Math.abs(P.pos.x - p.cx) + Math.max(0, zA - P.pos.z, P.pos.z - zB); if (d < 9) P.shake = Math.max(P.shake || 0, 0.25 * (1 - d / 9)); }
      if (Math.abs(p.z) > T.z + ev.trainLen) { ev.pass = null; g.visible = false; ev.track = 1 - ev.track; ev.nextTrain = G.time + rand(7, 10); }
    }
  },
  end(hard) {
    const W = G.world; if (ev.hs) W.hotspots = ev.hs;
    if (!hard) blockNav(-4.2, -27, 4.2, 27, -6, -4.2, false);
  },
};
function land() {
  const W = G.world, L = ev.land, b = addBox({ x0: L.x - 1.2, x1: L.x + 1.2, z0: L.z - 3, z1: L.z + 3, y0: 0, y1: 2.6, solid: true, shoot: true, floor: true, surf: 'metal' });
  ev.ring.visible = false; sfx('boom', L.clone()); puff(L.clone().add(new V3(0, 0.3, 0)), '#b9b0a0', 3, 1.4, 0.5);
  for (const a of G.actors) if (a.alive && !a.isDrone && a.pos.x > b.x0 - 0.3 && a.pos.x < b.x1 + 0.3 && a.pos.z > b.z0 - 0.3 && a.pos.z < b.z1 + 0.3 && a.pos.y < 2.6) applyDamage(a, 999, { team: -1, neutral: true, name: 'Kraan' }, 'body', new V3(0, -1, 0), 'crane');
  blockNav(b.x0 - 0.4, b.z0 - 0.4, b.x1 + 0.4, b.z1 + 0.4, -1, 1, true);
  for (const o of ev.box.children) if (o.userData.cable) o.visible = false;
  if (G.player) { const d = G.player.pos.distanceTo(L); if (d < 25) G.player.shake = Math.max(G.player.shake || 0, 0.6 * (1 - d / 25)); }
}
