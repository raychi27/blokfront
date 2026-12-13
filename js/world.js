// Wereld: botsingsdozen, raytests, de map "Nexus" (sci-fi onderzoeksbasis met 3 niveaus) en het navigatienetwerk voor bots.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, V3, clamp, rand, pick } from './util.js';

// ---------------- procedurele texturen ----------------
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
function noise(g, s, cols, n, sz, a) { for (let i = 0; i < n; i++) { g.globalAlpha = Math.random() * a; g.fillStyle = cols[i % cols.length]; const r = Math.random() * sz + 0.5; g.fillRect(Math.random() * s, Math.random() * s, r, r); } g.globalAlpha = 1; }
function grime(g, s, col, n, a) { for (let i = 0; i < n; i++) { const x = Math.random() * s, y = Math.random() * s, r = rand(10, 60), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } g.globalAlpha = 1; }

const TEX = {};
function makeTextures() {
  TEX.panel = canvasTex(512, (g, s) => {
    g.fillStyle = '#b9c0c8'; g.fillRect(0, 0, s, s); noise(g, s, ['#a7aeb7', '#cdd3da', '#9aa1aa'], 9000, 2, 0.35); grime(g, s, '#6c727a', 10, 0.25);
    g.strokeStyle = '#7c838c'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4); g.lineWidth = 2; g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
    g.strokeStyle = '#e3e7eb'; g.lineWidth = 1; g.strokeRect(6, 6, s - 12, s - 12);
    g.fillStyle = '#8b929b'; for (const [x, y] of [[20, 20], [s - 20, 20], [20, s - 20], [s - 20, s - 20], [20, s / 2 - 14], [s - 20, s / 2 + 14]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    g.fillStyle = '#8f969f'; g.fillRect(s * 0.62, s * 0.58, s * 0.26, s * 0.08); g.fillStyle = '#f0b429'; g.fillRect(s * 0.1, s * 0.86, s * 0.2, s * 0.05);
  });
  TEX.dark = canvasTex(512, (g, s) => {
    g.fillStyle = '#3a4048'; g.fillRect(0, 0, s, s); noise(g, s, ['#2f343b', '#474e57', '#2a2e34'], 9000, 2, 0.4); grime(g, s, '#1c1f23', 8, 0.35);
    g.strokeStyle = '#23272c'; g.lineWidth = 5; g.strokeRect(2, 2, s - 4, s - 4);
    for (let y = 64; y < s; y += 128) { g.fillStyle = '#2b3036'; g.fillRect(0, y, s, 10); g.fillStyle = '#525a64'; g.fillRect(0, y + 10, s, 2); }
  });
  TEX.floor = canvasTex(512, (g, s) => {
    g.fillStyle = '#4d535b'; g.fillRect(0, 0, s, s); noise(g, s, ['#40454c', '#5c636c', '#373b41'], 12000, 2, 0.4);
    g.strokeStyle = '#2d3136'; g.lineWidth = 3; for (let i = 0; i <= s; i += s / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
    g.fillStyle = '#3b4046'; for (let y = 16; y < s; y += 32) for (let x = 16; x < s; x += 32) { g.save(); g.translate(x, y); g.rotate((x + y) % 64 ? 0.785 : -0.785); g.fillRect(-9, -2, 18, 4); g.restore(); }
    grime(g, s, '#25282c', 12, 0.3);
  });
  TEX.dust = canvasTex(512, (g, s) => {
    g.fillStyle = '#a86e4a'; g.fillRect(0, 0, s, s); noise(g, s, ['#94603f', '#bb8058', '#7d4f34', '#c99068'], 20000, 2.5, 0.5);
    grime(g, s, '#6e452e', 18, 0.3); grime(g, s, '#c89470', 12, 0.25);
  });
  TEX.concrete = canvasTex(512, (g, s) => {
    g.fillStyle = '#8d8a86'; g.fillRect(0, 0, s, s); noise(g, s, ['#7d7a76', '#a09d98', '#6e6b67'], 14000, 2, 0.4); grime(g, s, '#5c5955', 14, 0.3);
    g.strokeStyle = '#6a6763'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
  });
  TEX.crate = canvasTex(256, (g, s) => {
    g.fillStyle = '#2f3740'; g.fillRect(0, 0, s, s); noise(g, s, ['#262d34', '#3b444e'], 3000, 2, 0.4);
    g.fillStyle = '#e2a224'; for (let i = -s; i < s * 2; i += 40) { g.save(); g.beginPath(); g.rect(0, 0, s, 28); g.rect(0, s - 28, s, 28); g.clip(); g.translate(i, 0); g.rotate(0.6); g.fillRect(0, -20, 16, 80); g.restore(); }
    g.strokeStyle = '#1a1f24'; g.lineWidth = 8; g.strokeRect(4, 4, s - 8, s - 8); g.fillStyle = '#4fd1ff'; g.fillRect(s / 2 - 30, s / 2 - 4, 60, 8);
  });
  TEX.cont = (col) => canvasTex(256, (g, s) => {
    g.fillStyle = col; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 16) { g.fillStyle = '#0003'; g.fillRect(x, 0, 5, s); g.fillStyle = '#fff2'; g.fillRect(x + 6, 0, 2, s); }
    noise(g, s, ['#0004', '#fff1'], 1500, 2, 0.4); grime(g, s, '#2a1a10', 6, 0.3);
  });
}

// ---------------- botsingswereld ----------------
export class World {
  constructor() {
    this.boxes = []; this.cell = 4; this.grid = new Map();
    this.geo = new Map(); // materiaal -> geometrieën
    this.mats = {};
    this.dynamic = new THREE.Group();
  }
  key(ix, iz) { return ix * 4096 + iz; }
  add(b) {
    b.id = this.boxes.length; this.boxes.push(b);
    const c = this.cell;
    for (let ix = Math.floor(b.x0 / c); ix <= Math.floor(b.x1 / c); ix++)
      for (let iz = Math.floor(b.z0 / c); iz <= Math.floor(b.z1 / c); iz++) {
        const k = this.key(ix, iz); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(b);
      }
    return b;
  }
  query(x0, z0, x1, z1, out = []) {
    out.length = 0; const c = this.cell, seen = this._seen || (this._seen = new Set()); seen.clear();
    for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
      for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) {
        const a = this.grid.get(this.key(ix, iz)); if (!a) continue;
        for (const b of a) if (!seen.has(b.id)) { seen.add(b.id); out.push(b); }
      }
    return out;
  }
  // doos met mesh (meshes worden per materiaal samengevoegd)
  box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
    const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), z0: Math.min(z0, z1), z1: Math.max(z0, z1),
      solid: o.solid !== false, shoot: o.shoot !== false, floor: !!o.floor, surf: o.surf || 'metal', stair: !!o.stair };
    if (o.col !== false) this.add(b);
    if (mat) this.pushGeo(mat, b, o.uv || 2, o.faces);
    return b;
  }
  pushGeo(mat, b, uvs, faces) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
    const g = new THREE.BoxGeometry(w, h, d); g.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    // wereld-UV's zodat texturen overal even groot zijn
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ay > 0.5) uv.setXY(i, x / uvs, z / uvs); else if (ax > 0.5) uv.setXY(i, z / uvs, y / uvs); else uv.setXY(i, x / uvs, y / uvs);
    }
    let a = this.geo.get(mat); if (!a) this.geo.set(mat, a = []); a.push(g);
  }
  finalize(scene) {
    for (const [mat, list] of this.geo) {
      const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.transparent; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
      list.forEach(g => g.dispose());
    }
    this.geo.clear();
  }

  // -------- fysica-hulpjes --------
  // hoogste vloer onder (x,z) die niet hoger is dan maxY
  groundAt(x, z, r, maxY) {
    let g = -50; const bs = this.query(x - r, z - r, x + r, z + r, this._q1 || (this._q1 = []));
    for (const b of bs) { if (!b.solid || b.y1 > maxY || b.y1 <= g) continue; if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.y1; }
    return g;
  }
  // duwt een staande cilinder (o.x,o.z, voeten y, hoogte h) uit de dozen
  collide(o, r, y, h, step = 0.45) {
    const bs = this.query(o.x - r - 0.1, o.z - r - 0.1, o.x + r + 0.1, o.z + r + 0.1, this._q2 || (this._q2 = []));
    let hit = false;
    for (const b of bs) {
      if (!b.solid || b.y0 >= y + h || b.y1 <= y + step) continue;
      const cx = clamp(o.x, b.x0, b.x1), cz = clamp(o.z, b.z0, b.z1), dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); o.x = cx + dx / d * r; o.z = cz + dz / d * r; }
        else { const l = o.x - b.x0, rr = b.x1 - o.x, t = o.z - b.z0, bt = b.z1 - o.z, m = Math.min(l, rr, t, bt);
          if (m === l) o.x = b.x0 - r; else if (m === rr) o.x = b.x1 + r; else if (m === t) o.z = b.z0 - r; else o.z = b.z1 + r; }
      }
    }
    return hit;
  }
  ceilingAt(x, z, r, y) { let c = 99; const bs = this.query(x - r, z - r, x + r, z + r, this._q3 || (this._q3 = [])); for (const b of bs) if (b.solid && b.y0 >= y && b.y0 < c && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) c = b.y0; return c; }
  clearAt(x, y0, y1, z, r) { const bs = this.query(x - r, z - r, x + r, z + r, this._q4 || (this._q4 = [])); for (const b of bs) if (b.solid && b.y0 < y1 && b.y1 > y0 && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return false; return true; }

  // straal tegen dozen (slab-methode), loopt door de grid-cellen langs de straal
  ray(o, d, max, shootOnly = true) {
    let best = max, bb = null, axis = 0;
    const x1 = o.x + d.x * max, z1 = o.z + d.z * max;
    const steps = Math.ceil(max / this.cell) + 1, seen = this._rs || (this._rs = new Set()); seen.clear();
    for (let s = 0; s <= steps; s++) {
      const k = s / steps, px = o.x + (x1 - o.x) * k, pz = o.z + (z1 - o.z) * k;
      if (bb && k * max > best + this.cell * 1.5) break;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const a = this.grid.get(this.key(Math.floor(px / this.cell) + ox, Math.floor(pz / this.cell) + oz)); if (!a) continue;
        for (const b of a) {
          if (seen.has(b.id)) continue; seen.add(b.id); if (shootOnly && !b.shoot) continue;
          let tmin = 0, tmax = best, ax = -1;
          for (let i = 0; i < 3; i++) {
            const oo = i === 0 ? o.x : i === 1 ? o.y : o.z, dd = i === 0 ? d.x : i === 1 ? d.y : d.z;
            const lo = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, hi = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1;
            if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { tmin = 1e9; break; } continue; }
            let t0 = (lo - oo) / dd, t1 = (hi - oo) / dd; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
            if (t0 > tmin) { tmin = t0; ax = i; } if (t1 < tmax) tmax = t1; if (tmin > tmax) { tmin = 1e9; break; }
          }
          if (tmin < best && tmin >= 0 && tmin < 1e8) { best = tmin; bb = b; axis = ax; }
        }
      }
    }
    if (!bb) return null;
    const n = new V3(); if (axis >= 0) n.setComponent(axis, -Math.sign(axis === 0 ? d.x : axis === 1 ? d.y : d.z));
    return { t: best, box: bb, normal: n, point: new V3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) };
  }
  los(a, b) { const d = new V3().subVectors(b, a), L = d.length(); if (L < 0.01) return true; d.divideScalar(L); return !this.ray(a, d, L - 0.05); }
}

// ---------------- de map: Nexus ----------------
export function buildNexus(scene) {
  makeTextures();
  const W = new World();
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const tx = (t, r) => { const c = t.clone(); c.needsUpdate = true; if (r) c.repeat.set(r, r); return c; };
  const M = {
    panel: std({ map: TEX.panel, roughness: 0.55, metalness: 0.35 }),
    dark: std({ map: TEX.dark, roughness: 0.45, metalness: 0.6 }),
    floor: std({ map: TEX.floor, roughness: 0.6, metalness: 0.5 }),
    dust: std({ map: TEX.dust, roughness: 0.95, metalness: 0 }),
    concrete: std({ map: TEX.concrete, roughness: 0.9, metalness: 0.05 }),
    crate: std({ map: TEX.crate, roughness: 0.5, metalness: 0.4 }),
    trim: std({ color: '#262a30', roughness: 0.35, metalness: 0.8 }),
    yellow: std({ color: '#e0a526', roughness: 0.5, metalness: 0.3 }),
    cyan: std({ color: '#0b2633', emissive: '#3fd6ff', emissiveIntensity: 2.2, roughness: 0.3 }),
    orange: std({ color: '#33150b', emissive: '#ff7a2f', emissiveIntensity: 2.2, roughness: 0.3 }),
    white: std({ color: '#334', emissive: '#e8f1ff', emissiveIntensity: 1.6, roughness: 0.3 }),
    rail: std({ color: '#7b828b', roughness: 0.3, metalness: 0.9 }),
    glass: std({ color: '#7fd6ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18, depthWrite: false }),
    contR: std({ map: TEX.cont('#8a2f22'), roughness: 0.6, metalness: 0.4 }),
    contB: std({ map: TEX.cont('#26527a'), roughness: 0.6, metalness: 0.4 }),
    contG: std({ map: TEX.cont('#4d5a36'), roughness: 0.6, metalness: 0.4 }),
  };
  W.mats = M;
  const box = (x0, y0, z0, x1, y1, z1, mat, o) => W.box(x0, y0, z0, x1, y1, z1, mat, o);
  const floor = (x0, z0, x1, z1, y, mat, o = {}) => box(x0, y - 0.4, z0, x1, y, z1, mat, Object.assign({ floor: true, surf: mat === M.dust ? 'dust' : 'metal' }, o));
  // muur langs x of z met openingen [pos, breedte, onder, boven]
  function wall(ax, az, bx, bz, y0, y1, th, mat, ops = []) {
    const hz = az === bz, L = hz ? bx - ax : bz - az; let cur = 0;
    const seg = (s0, s1, a, b) => { if (s1 - s0 < 0.02 || b - a < 0.02) return; if (hz) box(ax + s0, a, az - th / 2, ax + s1, b, az + th / 2, mat); else box(ax - th / 2, a, az + s0, ax + th / 2, b, az + s1, mat); };
    for (const [p, w, lo, hi] of ops.slice().sort((a, b) => a[0] - b[0])) { const s0 = p - w / 2 - (hz ? ax : az), s1 = s0 + w; seg(cur, s0, y0, y1); seg(s0, s1, y0, lo); seg(s0, s1, hi, y1); cur = s1;
      // deurlijst met licht
      if (hz) { box(ax + s0 - 0.12, lo, az - th / 2 - 0.05, ax + s0, hi, az + th / 2 + 0.05, M.trim, { col: false }); box(ax + s1, lo, az - th / 2 - 0.05, ax + s1 + 0.12, hi, az + th / 2 + 0.05, M.trim, { col: false }); }
      else { box(ax - th / 2 - 0.05, lo, az + s0 - 0.12, ax + th / 2 + 0.05, hi, az + s0, M.trim, { col: false }); box(ax - th / 2 - 0.05, lo, az + s1, ax + th / 2 + 0.05, hi, az + s1 + 0.12, M.trim, { col: false }); }
    }
    seg(cur, L, y0, y1);
  }
  function stairs(x0, z0, x1, z1, yBot, yTop, dir, mat = M.floor) { // dir: 'x+','x-','z+','z-' = richting omhoog
    const n = Math.round((yTop - yBot) / 0.4), alongX = dir[0] === 'x', len = alongX ? x1 - x0 : z1 - z0, tr = len / n;
    for (let i = 0; i < n; i++) {
      const h = yBot + (i + 1) * (yTop - yBot) / n; const k = dir[1] === '+' ? i : n - 1 - i;
      if (alongX) box(x0 + k * tr, yBot - 0.4, z0, x0 + (k + 1) * tr, h, z1, mat, { floor: true, stair: true });
      else box(x0, yBot - 0.4, z0 + k * tr, x1, h, z0 + (k + 1) * tr, mat, { floor: true, stair: true });
    }
  }
  function rail(x0, z0, x1, z1, y) { // reling: blokkeert lopen, niet kogels
    box(x0, y, z0, x1, y + 1.05, z1, null, { shoot: false });
    const hz = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = hz ? x1 - x0 : z1 - z0;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (hz) { box(x0, y + 0.98, cz - 0.04, x1, y + 1.05, cz + 0.04, M.rail, { col: false }); box(x0, y + 0.5, cz - 0.03, x1, y + 0.55, cz + 0.03, M.rail, { col: false }); }
    else { box(cx - 0.04, y + 0.98, z0, cx + 0.04, y + 1.05, z1, M.rail, { col: false }); box(cx - 0.03, y + 0.5, z0, cx + 0.03, y + 0.55, z1, M.rail, { col: false }); }
    for (let s = 0; s <= L + 0.01; s += 1.5) { const px = hz ? x0 + s : cx, pz = hz ? cz : z0 + s; box(px - 0.04, y, pz - 0.04, px + 0.04, y + 1.05, pz + 0.04, M.rail, { col: false }); }
  }
  const crate = (x, z, s = 1.2, y = 0) => box(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, M.crate, { uv: s, surf: 'metal' });
  const container = (x, z, rot, mat, y = 0) => { const w = rot ? 2.4 : 6, d = rot ? 6 : 2.4; box(x - w / 2, y, z - d / 2, x + w / 2, y + 2.6, z + d / 2, mat, { uv: 3 }); };
  const strip = (x0, y0, z0, x1, y1, z1, m) => box(x0, y0, z0, x1, y1, z1, m, { col: false });

  // ---- grond (met gaten voor de trappen naar de tunnel) ----
  const Y = { U: 3.6, B: -3.2 };
  // buiten: stof; binnen hal/labs: metaal
  floor(-30, -22, 30, -8, 0, M.dust);        // noordbaan
  floor(-30, 8, 30, 22, 0, M.dust);          // zuidkant
  floor(-30, -8, -19, 8, 0, M.dust); floor(19, -8, 30, 8, 0, M.dust);
  floor(-19, -8, -10, -1.6, 0, M.dust); floor(-19, 1.6, -10, 8, 0, M.dust); floor(-15, -1.6, -10, 1.6, 0, M.dust);
  floor(10, -8, 19, -1.6, 0, M.dust); floor(10, 1.6, 19, 8, 0, M.dust); floor(10, -1.6, 15, 1.6, 0, M.dust);
  floor(-10, -8, 10, 8, 0, M.floor);         // hal
  // tunnel onder de hal
  floor(-19, -1.6, 19, 1.6, Y.B, M.floor); floor(-3.5, -4.5, 3.5, 4.5, Y.B, M.floor);
  box(-19.4, Y.B - 0.4, -2, -19, 0, 2, M.dark); box(19, Y.B - 0.4, -2, 19.4, 0, 2, M.dark);
  for (const s of [-1, 1]) {
    box(-19, Y.B, s * 1.6, -3.5, -0.4, s * 2, M.dark); box(3.5, Y.B, s * 1.6, 19, -0.4, s * 2, M.dark);
    box(-3.9, Y.B, s * 1.6, -3.5, -0.4, s * 4.5, M.dark); box(3.5, Y.B, s * 1.6, 3.9, -0.4, s * 4.5, M.dark);
    box(-3.9, Y.B, s * 4.5, 3.9, -0.4, s * 4.9, M.dark);
    for (let x = -17; x <= 17; x += 4) strip(x - 0.6, -0.7, s * 1.56, x + 0.6, -0.6, s * 1.6, M.white);
  }
  // pompkamer: dekking in de tunnel
  crate(-2, -3, 1.2, Y.B); crate(2.2, 3.1, 1.2, Y.B); box(-0.6, Y.B, -0.6, 0.6, Y.B + 1.1, 0.6, M.dark, { surf: 'metal' });
  strip(-3.5, -0.75, -4.5, 3.5, -0.6, -4.45, M.cyan); strip(-3.5, -0.75, 4.45, 3.5, -0.6, 4.5, M.orange);
  // trappen naar beneden (west omlaag naar oost, oost omlaag naar west)
  stairs(-19, -1.6, -15, 1.6, Y.B, 0, 'x-');
  stairs(15, -1.6, 19, 1.6, Y.B, 0, 'x+');
  rail(-19, -1.75, -15, -1.65, 0); rail(-19, 1.65, -15, 1.75, 0); rail(-15.1, -1.6, -15, 1.6, 0);
  rail(15, -1.75, 19, -1.65, 0); rail(15, 1.65, 19, 1.75, 0); rail(15, -1.6, 15.1, 1.6, 0);

  // ---- buitenmuren van de map ----
  wall(-30, -22, 30, -22, 0, 7, 1, M.concrete); wall(-30, 22, 30, 22, 0, 7, 1, M.concrete);
  wall(-30, -22, -30, 22, 0, 7, 1, M.concrete); wall(30, -22, 30, 22, 0, 7, 1, M.concrete);

  // ---- centrale reactorhal ----
  const HH = 8;
  wall(-10, -8, 10, -8, 0, HH, 0.5, M.panel, [[-5, 2.2, 0, 3], [5, 2.2, 0, 3], [0, 3, Y.U, Y.U + 2.8]]);
  wall(-10, 8, 10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3], [-6, 2.2, 0, 3], [6, 2.2, 0, 3]]);
  wall(-10, -8, -10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3]]);
  wall(10, -8, 10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3]]);
  box(-10.3, HH, -8.3, 10.3, HH + 0.5, 8.3, M.dark, { surf: 'metal' });
  for (const z of [-4, 0, 4]) strip(-7, HH - 0.05, z - 0.25, 7, HH, z + 0.25, M.white);
  // loopbruggen rondom op niveau U
  const cw = (x0, z0, x1, z1) => box(x0, Y.U - 0.3, z0, x1, Y.U, z1, M.floor, { floor: true });
  cw(-9.75, -7.75, 9.75, -5.75); cw(-9.75, 5.75, 9.75, 7.75); cw(-9.75, -5.75, -7.75, 5.75); cw(7.75, -5.75, 9.75, 5.75);
  rail(-7.75, -5.8, 7.75, -5.7, Y.U); rail(-7.75, 5.7, 7.75, 5.8, Y.U); rail(-7.8, -5.75, -7.7, 4.4, Y.U); rail(7.7, -4.4, 7.8, 5.75, Y.U);
  rail(-3.4, -5.8, 7.75, -5.7, Y.U);
  // trappen naar de loopbruggen
  stairs(-7.75, 4.4, -3.4, 5.75, 0, Y.U, 'x-'); rail(-7.75, 4.3, -3.4, 4.4, 0.2);
  stairs(3.4, -5.75, 7.75, -4.4, 0, Y.U, 'x+'); rail(3.4, -4.4, 7.75, -4.3, 0.2);
  for (const [x0, z0, x1, z1, m] of [[-9.7, -7.7, -9.6, 7.7, M.cyan], [9.6, -7.7, 9.7, 7.7, M.orange]]) strip(x0, 1.2, z0, x1, 1.35, z1, m);
  // reactor
  {
    const core = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, HH, 24, 1, true), M.dark); shell.position.y = HH / 2; core.add(shell);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, HH - 1, 20), new THREE.MeshStandardMaterial({ color: '#0a3a4a', emissive: '#5ee7ff', emissiveIntensity: 2.5 })); glow.position.y = HH / 2; core.add(glow);
    for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.12, 8, 32), M.trim); r.rotation.x = Math.PI / 2; r.position.y = 0.6 + i * 1.7; core.add(r); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, HH, 0.4), M.panel); b.position.set(Math.cos(a) * 2.05, HH / 2, Math.sin(a) * 2.05); b.rotation.y = -a; core.add(b); }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3, 0.6, 24), M.dark); base.position.y = 0.3; core.add(base);
    core.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); core.remove(glow); scene.add(core); bakeStatic(core, scene, true); glow.position.add(core.position); scene.add(glow); W.reactorGlow = glow;
    box(-1.9, 0, -1.9, 1.9, HH, 1.9, null); box(-2.8, 0, -2.8, 2.8, 0.6, 2.8, null, { floor: true });
    const L = new THREE.PointLight('#5ee7ff', 30, 18, 1.6); L.position.set(0, 3, 0); scene.add(L);
  }
  crate(-6, -2.5); crate(-6, -1.3, 1.1); crate(6, 2.5); crate(6, 1.3, 1.1); crate(-4.5, 3, 1.0); crate(4.5, -3, 1.0);
  box(-3, 0, -6.8, 3, 1.1, -6.3, M.dark); box(-3, 0, 6.3, 3, 1.1, 6.8, M.dark);

  // ---- noordbaan: landingsplatform met brug naar de hal ----
  box(-5, 0, -19, 5, Y.U, -12, M.dark, { floor: true, uv: 3 });
  box(-5, Y.U - 0.01, -19, 5, Y.U + 0.02, -12, M.floor, { col: false });
  stairs(-11, -17.5, -5, -15.5, 0, Y.U, 'x+'); stairs(5, -15.5, 11, -13.5, 0, Y.U, 'x-');
  rail(-11, -17.6, -5, -17.5, 0.2); rail(5, -13.5, 11, -13.4, 0.2);
  cw(-1.5, -12, 1.5, -8.25); rail(-1.6, -12, -1.5, -8.3, Y.U); rail(1.5, -12, 1.6, -8.3, Y.U);
  rail(-5, -19.1, 5, -19, Y.U); rail(-5.1, -19, -5, -17.6, Y.U); rail(-5.1, -15.4, -5, -12, Y.U); rail(5, -19, 5.1, -15.6, Y.U); rail(5, -13.4, 5.1, -12, Y.U);
  rail(-5, -12.1, -1.6, -12, Y.U); rail(1.6, -12.1, 5, -12, Y.U);
  strip(-5, Y.U - 0.4, -19.05, 5, Y.U - 0.25, -19, M.white); crate(-3.5, -17.5, 1.1, Y.U); crate(3.2, -13.4, 1.1, Y.U);
  // landingslichten
  for (let x = -4; x <= 4; x += 2) strip(x - 0.15, Y.U + 0.02, -18.7, x + 0.15, Y.U + 0.06, -18.4, M.yellow);
  container(-18, -15, 0, M.contB); container(-18, -15, 0, M.contR, 2.6); container(-14, -19.5, 0, M.contG);
  container(18, -15, 0, M.contR); container(15, -19.5, 0, M.contB); container(22, -11.5, 1, M.contG);
  container(-22, -11.5, 1, M.contR); crate(-9, -11); crate(9, -11); crate(-24.5, -18); crate(24.5, -18); crate(0, -21);
  box(-13, 0, -9.5, -11, 1.1, -9, M.dark); box(11, 0, -9.5, 13, 1.1, -9, M.dark);

  // ---- zuid: laboratorium (binnen, met gang en kamers) ----
  const LH = 3.4, lz0 = 11, lz1 = 20;
  wall(-14, lz0, 14, lz0, 0, LH, 0.3, M.panel, [[-3.5, 1.8, 0, 2.4], [3.5, 1.8, 0, 2.4], [-10.5, 1.6, 0, 2.4], [10.5, 1.6, 0, 2.4], [-5.6, 1.4, 1, 2], [5.6, 1.4, 1, 2], [-12.6, 1.2, 1, 2], [12.6, 1.2, 1, 2]]);
  wall(-14, lz1, 14, lz1, 0, LH, 0.3, M.panel, [[-6, 2, 1, 2], [6, 2, 1, 2]]);
  wall(-14, lz0, -14, lz1, 0, LH, 0.3, M.panel, [[15, 1.6, 0, 2.4]]);
  wall(14, lz0, 14, lz1, 0, LH, 0.3, M.panel, [[15, 1.6, 0, 2.4]]);
  // gang z 14..16, kamers erboven en eronder
  wall(-14, 14, 14, 14, 0, LH, 0.2, M.panel, [[-10.5, 1.4, 0, 2.3], [-3.5, 1.4, 0, 2.3], [3.5, 1.4, 0, 2.3], [10.5, 1.4, 0, 2.3]]);
  wall(-14, 16, 14, 16, 0, LH, 0.2, M.panel, [[-10.5, 1.4, 0, 2.3], [-3.5, 1.4, 0, 2.3], [3.5, 1.4, 0, 2.3], [10.5, 1.4, 0, 2.3]]);
  for (const x of [-7, 0, 7]) { wall(x, lz0, x, 14, 0, LH, 0.2, M.panel, [[12.5, 1.2, 0, 2.3]]); wall(x, 16, x, lz1, 0, LH, 0.2, M.panel); }
  box(-14.2, LH, lz0 - 0.2, 14.2, LH + 0.3, lz1 + 0.2, M.dark, { surf: 'metal' });
  floor(-14, lz0, 14, lz1, 0.02, M.floor, { col: false });
  for (let x = -12; x <= 12; x += 4) strip(x - 0.8, LH - 0.04, 14.6, x + 0.8, LH, 15.4, M.white);
  // labtafels en kasten als dekking
  for (const [x, z] of [[-12.4, 12.8], [-5.4, 12.8], [1.6, 12.8], [8.6, 12.8], [-8.6, 18], [-1.6, 18.2], [5.4, 18], [12.4, 18.2]]) { box(x - 0.8, 0, z - 0.45, x + 0.8, 0.95, z + 0.45, M.dark, { surf: 'metal' }); strip(x - 0.75, 0.95, z - 0.4, x + 0.75, 0.98, z + 0.4, M.panel); }
  for (const [x, z] of [[-13.4, 12], [13.4, 19.2], [-6.6, 19.3], [6.6, 11.7]]) box(x - 0.4, 0, z - 0.5, x + 0.4, 2.2, z + 0.5, M.panel);
  const winLight = (x, z) => { const L = new THREE.PointLight('#cfe8ff', 6, 9, 2); L.position.set(x, 3, z); scene.add(L); };
  winLight(-7, 15); winLight(7, 15);
  // strook buiten het lab
  crate(-12, 9.6); crate(12, 9.6); crate(-16, 13, 1.3); crate(16, 18, 1.3); container(-20, 17, 1, M.contB); container(20, 13, 1, M.contR);
  crate(-24, 20); crate(24, 20); box(-2, 0, 21, 2, 1.1, 21.4, M.dark);

  // ---- spawn-hangars ----
  for (const s of [-1, 1]) {
    const xi = s * 21.5, xo = s * 30, acc = s < 0 ? M.cyan : M.orange;
    for (const z of [-9, -3, 3, 9]) box(xi - 0.3, 0, z - 0.3, xi + 0.3, 6, z + 0.3, M.dark);
    box(Math.min(xi, xo) - 0.3, 6, -9.3, Math.max(xi, xo), 6.4, 9.3, M.dark, { surf: 'metal' });
    strip(Math.min(xi, xo), 5.95, -0.3, Math.max(xi, xo), 6, 0.3, acc);
    strip(xi - 0.32, 1, -9.32, xi + 0.32, 5, -9.28, acc); strip(xi - 0.32, 1, 9.28, xi + 0.32, 5, 9.32, acc);
    // dropship-silhouet
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, 3.2), M.panel); hull.position.y = 2.4; ship.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.4, 4), M.dark); nose.rotation.z = s * Math.PI / 2; nose.position.set(-s * 3.6, 2.4, 0); ship.add(nose);
    for (const z of [-2.4, 2.4]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2, 12), M.dark); e.rotation.z = Math.PI / 2; e.position.set(s * 1.5, 2.6, z); ship.add(e); const fl = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), acc); fl.rotation.y = s * Math.PI / 2; fl.position.set(s * 2.52, 2.6, z); ship.add(fl); }
    for (const [x, z] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.15), M.trim); l.position.set(x, 0.8, z); ship.add(l); }
    ship.position.set(s * 26.5, 0, 0); scene.add(ship); bakeStatic(ship, scene, true);
    box(s * 26.5 - 2.5, 1.6, -1.6, s * 26.5 + 2.5, 3.2, 1.6, null);
    for (const [x, z] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) box(s * 26.5 + x - 0.1, 0, z - 0.1, s * 26.5 + x + 0.1, 1.6, z + 0.1, null);
    crate(s * 23, -6); crate(s * 23, 6); crate(s * 28.5, -7.5); crate(s * 28.5, 7.5, 1.1);
    // binnenplaats tussen hangar en hal
    container(s * 13.5, -5.2, 0, s < 0 ? M.contG : M.contB); crate(s * 12.2, 5.5); crate(s * 13.4, 5.5, 1.1); crate(s * 12.2, 5.5, 0.9, 1.2);
    box(s * 20.5 - 0.25, 0, -7.4, s * 20.5 + 0.25, 1.1, -4.6, M.dark); box(s * 20.5 - 0.25, 0, 4.6, s * 20.5 + 0.25, 1.1, 7.4, M.dark);
  }

  W.finalize(scene);
  W.bounds = { x0: -29.5, x1: 29.5, z0: -21.5, z1: 21.5 };
  W.spawns = {
    0: [[-27, -6], [-27, 6], [-24, -3.5], [-24, 3.5], [-23, 0], [-24, -8], [-24, 8]].map(([x, z]) => ({ x, z, y: 0, yaw: -Math.PI / 2 })),
    1: [[27, -6], [27, 6], [24, -3.5], [24, 3.5], [23, 0], [24, -8], [24, 8]].map(([x, z]) => ({ x, z, y: 0, yaw: Math.PI / 2 })),
    mid: [[-16, -12], [16, -12], [-16, 18], [16, 14], [0, -20], [0, 21], [-12, 4], [12, -4]].map(([x, z]) => ({ x, z, y: 0, yaw: 0 })),
  };
  W.hotspots = [[0, -4.5, 0], [0, 4.5, 0], [0, -15.5, Y.U], [-8, -14, 0], [8, -14, 0], [0, 15, 0], [-10, 15, 0], [10, 15, 0], [0, 0, Y.B], [-12, 0, Y.B], [12, 0, Y.B],
    [-8.7, 0, Y.U], [8.7, 0, Y.U], [-14, -4, 0], [14, 4, 0], [-17, -15, 0], [17, -15, 0], [-17, 18, 0], [17, 13, 0]].map(([x, z, y]) => new V3(x, y, z));
  W.name = 'Nexus';
  buildNav(W);
  return W;
}

// ---------------- navigatie ----------------
function buildNav(W) {
  const nodes = [], byKey = new Map(), R = 0.38, b = W.bounds;
  for (let ix = Math.floor(b.x0); ix < b.x1; ix++) for (let iz = Math.floor(b.z0); iz < b.z1; iz++) {
    const x = ix + 0.5, z = iz + 0.5;
    const tops = new Set();
    for (const bx of W.query(x, z, x, z, [])) if (bx.floor && x >= bx.x0 && x <= bx.x1 && z >= bx.z0 && z <= bx.z1) tops.add(+bx.y1.toFixed(2));
    for (const y0 of tops) {
      const y = W.groundAt(x, z, 0.05, y0 + 0.01); if (Math.abs(y - y0) > 0.01) continue;
      if (!W.clearAt(x, y + 0.5, y + 1.7, z, R)) continue;
      const n = { i: nodes.length, x, y, z, ix, iz, nb: [] }; nodes.push(n);
      byKey.set(ix + ',' + iz + ',' + Math.round(y * 4), n);
    }
  }
  const find = (ix, iz, y) => { for (let d = -4; d <= 4; d++) { const n = byKey.get(ix + ',' + iz + ',' + (Math.round(y * 4) + d)); if (n) return n; } return null; };
  for (const n of nodes) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (!dx && !dz) continue; const m = find(n.ix + dx, n.iz + dz, n.y); if (!m || m.i < n.i && n.nb.includes(m)) continue;
    if (Math.abs(m.y - n.y) > 0.9) continue;
    const mx = (n.x + m.x) / 2, mz = (n.z + m.z) / 2, my = W.groundAt(mx, mz, 0.1, Math.max(n.y, m.y) + 0.45);
    if (my < Math.min(n.y, m.y) - 0.3 || !W.clearAt(mx, my + 0.5, my + 1.7, mz, R)) continue;
    if (dx && dz && (!find(n.ix + dx, n.iz, n.y) || !find(n.ix, n.iz + dz, n.y))) continue;
    const c = Math.hypot(dx, dz) + Math.abs(m.y - n.y);
    if (!n.nb.some(e => e[0] === m)) n.nb.push([m, c]); if (!m.nb.some(e => e[0] === n)) m.nb.push([n, c]);
  }
  W.nav = nodes;
  W.nearestNode = (p) => {
    let best = null, bd = 1e9; const ix = Math.floor(p.x), iz = Math.floor(p.z);
    for (let r = 0; r < 4 && !best; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      for (let d = -16; d <= 16; d++) { const n = byKey.get((ix + dx) + ',' + (iz + dz) + ',' + (Math.round(p.y * 4) + d)); if (!n) continue;
        const dd = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3; if (dd < bd) { bd = dd; best = n; } }
    }
    return best;
  };
  const gS = new Float32Array(nodes.length), came = new Int32Array(nodes.length), stamp = new Uint32Array(nodes.length), closed = new Uint32Array(nodes.length); let st = 0;
  W.path = (from, to) => {
    const a = W.nearestNode(from), z = W.nearestNode(to); if (!a || !z) return null; st++;
    const heap = []; const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { const L = k * 2 + 1, Rr = L + 1; let m = k; if (L < heap.length && heap[L][0] < heap[m][0]) m = L; if (Rr < heap.length && heap[Rr][0] < heap[m][0]) m = Rr; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return t; };
    stamp[a.i] = st; gS[a.i] = 0; came[a.i] = -1; push(a.i, 0); let found = false, n = 0;
    while (heap.length && n < 6000) { const [, c] = pop(); if (closed[c] === st) continue; closed[c] = st; n++; if (c === z.i) { found = true; break; }
      const N = nodes[c]; for (const [m, cost] of N.nb) { if (closed[m.i] === st) continue; const g = gS[c] + cost + (m.danger || 0); if (stamp[m.i] !== st || g < gS[m.i]) { stamp[m.i] = st; gS[m.i] = g; came[m.i] = c; push(m.i, g + Math.hypot(m.x - z.x, m.z - z.z) + Math.abs(m.y - z.y)); } } }
    if (!found) return null; const out = []; let c = z.i; while (c !== -1) { out.push(nodes[c]); c = came[c]; } return out.reverse();
  };
  // directe looplijn op hetzelfde niveau?
  W.walkable = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.01) return true; const n = Math.ceil(L / 0.5); let y = a.y;
    for (let i = 1; i <= n; i++) { const k = i / n, x = a.x + dx * k, z = a.z + dz * k, g = W.groundAt(x, z, 0.2, y + 0.5); if (Math.abs(g - y) > 0.5) return false; if (!W.clearAt(x, g + 0.5, g + 1.6, z, 0.36)) return false; y = g; }
    return Math.abs(y - b.y) < 0.6;
  };
}

// ---------------- lucht en omgeving ----------------
// statische groep samenvoegen tot één mesh per materiaal (minder tekenopdrachten)
export function bakeStatic(group, scene, shadow) {
  group.updateMatrixWorld(true); const by = new Map();
  group.traverse(o => { if (o.isMesh) { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.applyMatrix4(o.matrixWorld); let l = by.get(o.material); if (!l) by.set(o.material, l = []); l.push(g); } });
  if (group.parent) group.parent.remove(group);
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); list.forEach(g => g.dispose()); }
}
export function buildSky(scene) {
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#1b1f3d') }, mid: { value: new THREE.Color('#7a4a6a') }, hor: { value: new THREE.Color('#e89a6a') }, sun: { value: new V3(-0.6, 0.18, -0.78).normalize() } },
    vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,mid,hor,sun;varying vec3 vP;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){vec3 d=normalize(vP-cameraPosition);float y=d.y;
      vec3 c=y>0.?mix(mix(hor,mid,smoothstep(0.,.18,y)),top,smoothstep(.15,.7,y)):mix(hor,vec3(.25,.15,.12),min(1.,-y*4.));
      float s=max(0.,dot(d,sun));c+=vec3(1.,.7,.45)*pow(s,350.)*3.+vec3(1.,.55,.35)*pow(s,8.)*.45;
      vec2 g=floor(d.xz/(abs(d.y)+.2)*220.);float st=step(.997,h(g))*smoothstep(.2,.6,y);c+=st*.8;
      vec3 m=normalize(vec3(.5,.42,.75));float md=dot(d,m);c=mix(c,vec3(.85,.82,.9),smoothstep(.9988,.999,md)*.95);
      vec3 m2=normalize(vec3(.75,.3,.55));c=mix(c,vec3(.95,.7,.55),smoothstep(.99965,.9997,dot(d,m2)));
      gl_FragColor=vec4(c,1.);}` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyM); sky.renderOrder = -1; scene.add(sky);
  // bergen in de verte
  const mm = new THREE.MeshStandardMaterial({ color: '#6a3f35', roughness: 1, flatShading: true });
  const mg = new THREE.Group(); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, r = rand(90, 140), h = rand(10, 34); const m = new THREE.Mesh(new THREE.ConeGeometry(rand(16, 30), h, 6), mm); m.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r); m.rotation.y = rand(0, 3); mg.add(m); }
  bakeStatic(mg, scene, false);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: (() => { const t = TEX.dust.clone(); t.needsUpdate = true; t.repeat.set(150, 150); return t; })(), roughness: 1 }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -0.45; scene.add(gnd);
  return sky;
}
