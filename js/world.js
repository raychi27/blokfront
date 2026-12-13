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
    this.glass = []; this.barrels = []; this.ladders = []; this.zips = [];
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
    // dunne houten en gipsmuren: kogels gaan erdoorheen (beton en metaal niet)
    if ((b.surf === 'wood' || b.surf === 'plaster') && Math.min(b.x1 - b.x0, b.z1 - b.z0) <= 0.45 && b.y1 - b.y0 > 0.5) b.pen = b.surf === 'wood' ? 0.7 : 0.55;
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
  ray(o, d, max, shootOnly = true, seeGlass = false) {
    let best = max, bb = null, axis = 0;
    const x1 = o.x + d.x * max, z1 = o.z + d.z * max;
    const steps = Math.ceil(max / this.cell) + 1, seen = this._rs || (this._rs = new Set()); seen.clear();
    for (let s = 0; s <= steps; s++) {
      const k = s / steps, px = o.x + (x1 - o.x) * k, pz = o.z + (z1 - o.z) * k;
      if (bb && k * max > best + this.cell * 1.5) break;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const a = this.grid.get(this.key(Math.floor(px / this.cell) + ox, Math.floor(pz / this.cell) + oz)); if (!a) continue;
        for (const b of a) {
          if (seen.has(b.id)) continue; seen.add(b.id); if (shootOnly && !b.shoot) continue; if (seeGlass && b.glass) continue;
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
  los(a, b) { const d = new V3().subVectors(b, a), L = d.length(); if (L < 0.01) return true; d.divideScalar(L); return !this.ray(a, d, L - 0.05, true, true); }
}

// ---------------- bouwstenen voor alle maps ----------------
let MATS = null;
function materials() {
  if (MATS) return MATS;
  makeTextures();
  const std = (o) => new THREE.MeshStandardMaterial(o);
  TEX.snow = canvasTex(512, (g, s) => { g.fillStyle = '#e9eff5'; g.fillRect(0, 0, s, s); noise(g, s, ['#d5dee8', '#f8fbff', '#c9d4e0'], 16000, 2.5, 0.5); grime(g, s, '#b9c7d6', 14, 0.25); });
  TEX.wood = canvasTex(256, (g, s) => { g.fillStyle = '#6b4a30'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 32) { g.fillStyle = y % 64 ? '#5d3f28' : '#74513a'; g.fillRect(0, y, s, 30); g.fillStyle = '#3a2718'; g.fillRect(0, y + 30, s, 2); } noise(g, s, ['#4b331f', '#86603f'], 5000, 2, 0.4); });
  TEX.brick = canvasTex(256, (g, s) => { g.fillStyle = '#5e5650'; g.fillRect(0, 0, s, s); for (let y = 0, r = 0; y < s; y += 16, r++) for (let x = (r % 2) * -16; x < s; x += 32) { g.fillStyle = ['#8a4a36', '#7c4130', '#955440'][(x + y) % 3 & 3] || '#8a4a36'; g.fillRect(x + 1, y + 1, 30, 14); } noise(g, s, ['#0003', '#fff1'], 3000, 2, 0.5); });
  TEX.carpet = canvasTex(256, (g, s) => { g.fillStyle = '#3d4654'; g.fillRect(0, 0, s, s); noise(g, s, ['#343c48', '#47505e', '#2d343e'], 12000, 1.5, 0.6); g.strokeStyle = '#2a3039'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); });
  TEX.plaster = canvasTex(256, (g, s) => { g.fillStyle = '#d9d6cf'; g.fillRect(0, 0, s, s); noise(g, s, ['#cfccc5', '#e4e1db'], 6000, 2, 0.4); g.fillStyle = '#9b978f'; g.fillRect(0, s - 10, s, 10); });
  TEX.sand = canvasTex(512, (g, s) => { g.fillStyle = '#d9bf93'; g.fillRect(0, 0, s, s); noise(g, s, ['#cdb184', '#e6cfa6', '#c4a676', '#ecd8b4'], 22000, 2.2, 0.55); grime(g, s, '#b8956a', 12, 0.22); });
  TEX.asphalt = canvasTex(512, (g, s) => { g.fillStyle = '#3b3d40'; g.fillRect(0, 0, s, s); noise(g, s, ['#2f3134', '#4a4c50', '#26282a'], 20000, 2, 0.5); grime(g, s, '#222', 10, 0.3); g.fillStyle = '#d8d4c8'; g.fillRect(s * 0.48, 0, s * 0.04, s * 0.4); });
  const tx = (t, r) => { const c = t.clone(); c.needsUpdate = true; if (r) c.repeat.set(r, r); return c; };
  MATS = {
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
    contY: std({ map: TEX.cont('#b8862a'), roughness: 0.6, metalness: 0.4 }),
    snow: std({ map: TEX.snow, roughness: 0.92, metalness: 0 }),
    ice: std({ color: '#a9d4ea', roughness: 0.12, metalness: 0.1 }),
    wood: std({ map: TEX.wood, roughness: 0.8, metalness: 0 }),
    brick: std({ map: TEX.brick, roughness: 0.85, metalness: 0 }),
    carpet: std({ map: TEX.carpet, roughness: 0.95, metalness: 0 }),
    plaster: std({ map: TEX.plaster, roughness: 0.9, metalness: 0 }),
    drywall: std({ map: TEX.plaster, color: '#c9d3de', roughness: 0.8, metalness: 0.05 }),
    asphalt: std({ map: TEX.asphalt, roughness: 0.9, metalness: 0 }),
    hull: std({ color: '#7a2a22', roughness: 0.6, metalness: 0.4 }),
    navy: std({ color: '#26364a', roughness: 0.55, metalness: 0.4 }),
    leaf: std({ color: '#3e6b3a', roughness: 0.9, metalness: 0, flatShading: true }),
    bark: std({ color: '#4b3828', roughness: 0.9 }),
    red: std({ color: '#b0302a', roughness: 0.5, metalness: 0.2 }),
    warm: std({ color: '#332', emissive: '#ffd9a0', emissiveIntensity: 1.4, roughness: 0.3 }),
    sand: std({ map: tx(TEX.plaster), color: '#ecd0a6', roughness: 0.92, metalness: 0 }),
    sandG: std({ map: tx(TEX.sand), roughness: 1, metalness: 0 }),
    clay: std({ map: tx(TEX.plaster), color: '#d7946c', roughness: 0.9, metalness: 0 }),
    stone: std({ map: tx(TEX.concrete), color: '#c2b096', roughness: 0.95, metalness: 0 }),
    tile: std({ color: '#2b7a92', roughness: 0.3, metalness: 0.15 }),
    water: std({ color: '#2a6f8a', roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.74 }),
    cloth: std({ color: '#b5432f', roughness: 0.9, side: THREE.DoubleSide }),
    cloth2: std({ color: '#2f6a8f', roughness: 0.9, side: THREE.DoubleSide }),
    whiteTile: std({ map: tx(TEX.plaster), color: '#e9eef2', roughness: 0.35, metalness: 0.05 }),
  };
  return MATS;
}
function mapKit(W, root) {
  const M = materials(); W.mats = M;
  const SURFS = new Map([[M.wood, 'wood'], [M.plaster, 'plaster'], [M.drywall, 'plaster'], [M.concrete, 'concrete'], [M.brick, 'concrete'], [M.snow, 'dust'], [M.dust, 'dust'], [M.sandG, 'dust'], [M.sand, 'plaster'], [M.clay, 'plaster'], [M.stone, 'concrete'], [M.whiteTile, 'concrete']]);
  const box = (x0, y0, z0, x1, y1, z1, mat, o = {}) => { if (!o.surf && SURFS.has(mat)) o = Object.assign({}, o, { surf: SURFS.get(mat) }); return W.box(x0, y0, z0, x1, y1, z1, mat, o); };
  // glasruit met eigen mesh (kan kapot)
  const glassMat = M.glass.clone(); glassMat.opacity = 0.28;
  function pane(x0, y0, z0, x1, y1, z1) {
    const b = W.box(x0, y0, z0, x1, y1, z1, null, { surf: 'glass' }); b.glass = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), glassMat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); root.add(m);
    W.glass.push({ box: b, mesh: m }); b.glassRef = W.glass[W.glass.length - 1]; return b;
  }
  // rood explosief vat
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.45, metalness: 0.5 }), bandMat = M.trim;
  function barrel(x, z, y = 0) {
    const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.0, 14), barrelMat); c.position.y = 0.5; g.add(c);
    for (const yy of [0.18, 0.82]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.025, 4, 16), bandMat); r.rotation.x = Math.PI / 2; r.position.y = yy; g.add(r); }
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.02), M.yellow); s.position.set(0, 0.55, 0.345); g.add(s);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, y, z); root.add(g);
    const b = W.box(x - 0.3, y, z - 0.3, x + 0.3, y + 1.0, z + 0.3, null, { surf: 'metal' });
    const br = { box: b, mesh: g, pos: new V3(x, y + 0.5, z), hp: 30, alive: true }; b.barrel = br; W.barrels.push(br); return br;
  }
  // ladder tegen een muur: voet (x,z), van y0 naar y1, n = richting van de muur af ('x+','x-','z+','z-'), dak = punt bovenop
  function ladder(x, z, y0, y1, n, top) {
    const nx = n === 'x+' ? 1 : n === 'x-' ? -1 : 0, nz = n === 'z+' ? 1 : n === 'z-' ? -1 : 0, sx = nz ? 1 : 0, sz = nx ? 1 : 0;
    for (const s of [-0.28, 0.28]) box(x + sx * s - 0.035, y0, z + sz * s - 0.035, x + sx * s + 0.035, y1 + 1.0, z + sz * s + 0.035, M.yellow, { col: false });
    const ex = sx * 0.3 + sz * 0.025, ez = sz * 0.3 + sx * 0.025;
    for (let y = y0 + 0.3; y < y1 + 0.9; y += 0.32) box(x - ex, y, z - ez, x + ex, y + 0.04, z + ez, M.trim, { col: false });
    W.ladders.push({ x, z, y0, y1, nx, nz, top: new V3(top[0], y1, top[1]) });
  }
  // zipline tussen twee hoge punten (kabel op a/b, je hangt eronder)
  function zip(ax, ay, az, bx, by, bz) {
    const a = new V3(ax, ay, az), b = new V3(bx, by, bz), d = b.clone().sub(a), L = d.length();
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, L, 5), M.trim); cab.position.copy(a).add(b).multiplyScalar(0.5); cab.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()); root.add(cab);
    for (const p of [a, b]) { box(p.x - 0.09, p.y - 3.1, p.z - 0.09, p.x + 0.09, p.y + 0.25, p.z + 0.09, M.dark, { col: false }); box(p.x - 0.2, p.y - 0.12, p.z - 0.2, p.x + 0.2, p.y + 0.12, p.z + 0.2, M.yellow, { col: false }); }
    W.zips.push({ a, b, L });
  }
  const floor = (x0, z0, x1, z1, y, mat, o = {}) => box(x0, y - (o.th || 0.4), z0, x1, y, z1, mat, Object.assign({ floor: true, surf: mat === M.dust || mat === M.snow || mat === M.sandG ? 'dust' : mat === M.wood ? 'wood' : mat === M.stone || mat === M.concrete ? 'concrete' : 'metal' }, o));
  // muur langs x of z met openingen [pos, breedte, onder, boven]
  function wall(ax, az, bx, bz, y0, y1, th, mat, ops = [], frame = true) {
    const hz = az === bz, L = hz ? bx - ax : bz - az, o0 = hz ? ax : az;
    const seg = (s0, s1, a, b) => { if (s1 - s0 < 0.02 || b - a < 0.02) return; if (hz) box(ax + s0, a, az - th / 2, ax + s1, b, az + th / 2, mat); else box(ax - th / 2, a, az + s0, ax + th / 2, b, az + s1, mat); };
    // openingen mogen boven elkaar liggen (raam boven een deur): per stuk muur de open hoogtes overslaan
    const R = ops.map(([p, w, lo, hi, g]) => ({ s0: p - w / 2 - o0, s1: p + w / 2 - o0, lo, hi, g }));
    const cuts = [...new Set([0, L, ...R.flatMap(r => [clamp(r.s0, 0, L), clamp(r.s1, 0, L)])])].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const c0 = cuts[i - 1], c1 = cuts[i], m = (c0 + c1) / 2; if (c1 - c0 < 0.02) continue;
      const open = R.filter(r => r.s0 <= m && r.s1 >= m).map(r => [r.lo, r.hi]).sort((a, b) => a[0] - b[0]);
      let y = y0; for (const [lo, hi] of open) { if (lo > y) seg(c0, c1, y, Math.min(lo, y1)); y = Math.max(y, hi); } if (y < y1) seg(c0, c1, y, y1);
    }
    for (const { s0, s1, lo, hi, g } of R) {
      if (g) { if (hz) pane(ax + s0, lo, az - 0.04, ax + s1, hi, az + 0.04); else pane(ax - 0.04, lo, az + s0, ax + 0.04, hi, az + s1); }
      if (!frame || hi >= y1) continue;
      const h1 = hi;
      if (hz) { box(ax + s0 - 0.12, lo, az - th / 2 - 0.05, ax + s0, h1, az + th / 2 + 0.05, M.trim, { col: false }); box(ax + s1, lo, az - th / 2 - 0.05, ax + s1 + 0.12, h1, az + th / 2 + 0.05, M.trim, { col: false }); }
      else { box(ax - th / 2 - 0.05, lo, az + s0 - 0.12, ax + th / 2 + 0.05, h1, az + s0, M.trim, { col: false }); box(ax - th / 2 - 0.05, lo, az + s1, ax + th / 2 + 0.05, h1, az + s1 + 0.12, M.trim, { col: false }); }
    }
  }
  function stairs(x0, z0, x1, z1, yBot, yTop, dir, mat = M.floor) { // dir: 'x+','x-','z+','z-' = richting omhoog
    const n = Math.max(1, Math.round((yTop - yBot) / 0.4)), alongX = dir[0] === 'x', len = alongX ? x1 - x0 : z1 - z0, tr = len / n;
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
  // buitenrand rond een vereniging van rechthoeken [x0,z0,x1,z1] (gehele meters): muur, reling of lage rand per stuk
  function perimeter(rects, style) {
    const ins = (x, z) => rects.some(r => x >= r[0] && x < r[2] && z >= r[1] && z < r[3]);
    const segs = new Map(); const addE = (k, a) => { let l = segs.get(k); if (!l) segs.set(k, l = []); l.push(a); };
    let mx0 = 1e9, mx1 = -1e9, mz0 = 1e9, mz1 = -1e9; for (const r of rects) { mx0 = Math.min(mx0, r[0]); mz0 = Math.min(mz0, r[1]); mx1 = Math.max(mx1, r[2]); mz1 = Math.max(mz1, r[3]); }
    for (let x = mx0; x < mx1; x++) for (let z = mz0; z < mz1; z++) { if (!ins(x, z)) continue;
      if (!ins(x, z - 1)) addE('h,' + z + ',-1', x); if (!ins(x, z + 1)) addE('h,' + (z + 1) + ',1', x);
      if (!ins(x - 1, z)) addE('v,' + x + ',-1', z); if (!ins(x + 1, z)) addE('v,' + (x + 1) + ',1', z); }
    for (const [k, list] of segs) {
      const [o, line, sg] = k.split(','), L = +line, sgn = +sg; list.sort((a, b) => a - b);
      let s0 = list[0], prev = list[0];
      const emit = (a, b) => { const st = style({ o, line: L, out: sgn, a, b }); if (!st) return; const th = st.th || 0.8, y0 = st.y0 || 0, h = st.h || 6, mat = st.mat || M.concrete;
        if (st.rail) { if (o === 'h') rail(a, L - 0.05, b, L + 0.05, y0); else rail(L - 0.05, a, L + 0.05, b, y0); return; }
        const n0 = sgn > 0 ? L : L - th, n1 = sgn > 0 ? L + th : L;
        const op = { uv: 3, shoot: !st.inv }, mm = st.inv ? null : mat;
        if (o === 'h') box(a - th, y0, n0, b + th, y0 + h, n1, mm, op); else box(n0, y0, a - th, n1, y0 + h, b + th, mm, op); };
      for (let i = 1; i < list.length; i++) { if (list[i] !== prev + 1) { emit(s0, prev + 1); s0 = list[i]; } prev = list[i]; }
      emit(s0, prev + 1);
    }
  }
  // rechthoek min gaten -> lijst rechthoeken
  function subtract(r, holes) {
    let out = [r];
    for (const h of holes) { const nx = []; for (const a of out) {
      if (h[0] >= a[2] || h[2] <= a[0] || h[1] >= a[3] || h[3] <= a[1]) { nx.push(a); continue; }
      if (h[1] > a[1]) nx.push([a[0], a[1], a[2], h[1]]); if (h[3] < a[3]) nx.push([a[0], h[3], a[2], a[3]]);
      const z0 = Math.max(a[1], h[1]), z1 = Math.min(a[3], h[3]);
      if (h[0] > a[0]) nx.push([a[0], z0, h[0], z1]); if (h[2] < a[2]) nx.push([h[2], z0, a[2], z1]);
    } out = nx; }
    return out;
  }
  const slab = (r, y, mat, holes = [], th = 0.4, under) => { for (const q of subtract(r, holes)) { floor(q[0], q[1], q[2], q[3], y, mat, { th }); if (under) box(q[0], y - th - 0.02, q[1], q[2], y - th, q[3], under, { col: false }); } };
  const tree = (x, z, s = 1) => { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 2.4 * s, 7), M.bark); t.position.y = 1.2 * s; g.add(t);
    for (const [y, r] of [[2.6, 1.5], [3.5, 1.2], [4.3, 0.8]]) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 0), M.leaf); c.position.y = y * s; c.rotation.y = rand(0, 3); g.add(c); }
    g.position.set(x, 0, z); root.add(g); bakeStatic(g, root, true); box(x - 0.25 * s, 0, z - 0.25 * s, x + 0.25 * s, 2.4 * s, z + 0.25 * s, null, { surf: 'wood' }); };
  const pine = (x, z, s = 1, y = 0) => { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 1.6 * s, 6), M.bark); t.position.y = 0.8 * s; g.add(t);
    for (const [yy, r, h] of [[1.6, 1.6, 2.2], [2.7, 1.2, 1.9], [3.7, 0.8, 1.6]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 7), M.leaf); c.position.y = yy * s; g.add(c); const sn = new THREE.Mesh(new THREE.ConeGeometry(r * s * 0.7, h * s * 0.45, 7), M.snow); sn.position.y = yy * s + h * s * 0.32; g.add(sn); }
    g.position.set(x, y, z); root.add(g); bakeStatic(g, root, true); box(x - 0.25 * s, y, z - 0.25 * s, x + 0.25 * s, y + 2 * s, z + 0.25 * s, null, { surf: 'wood' }); };
  const tank = (x, z, r, h, mat, y = 0) => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat); c.position.y = h / 2; g.add(c);
    const top = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 6, 0, Math.PI * 2, 0, 0.5), mat); top.position.y = h - r * 0.12; g.add(top);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.06, 4, 24), M.trim); b.rotation.x = Math.PI / 2; b.position.y = 0.4 + i * (h - 0.8) / 2; g.add(b); }
    g.position.set(x, y, z); root.add(g); bakeStatic(g, root, true); const q = r * 0.86; box(x - q, y, z - q, x + q, y + h, z + q, null); };
  const car = (x, z, rot, col) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.6 }); const w = rot ? 1.9 : 4.4, d = rot ? 4.4 : 1.9;
    box(x - w / 2, 0.25, z - d / 2, x + w / 2, 1.05, z + d / 2, m, { surf: 'metal' }); const cw = rot ? 1.7 : 2.4, cd = rot ? 2.4 : 1.7;
    box(x - cw / 2, 1.05, z - cd / 2, x + cw / 2, 1.6, z + cd / 2, M.glass, { surf: 'metal' }); box(x - w / 2 + 0.2, 0, z - d / 2 + 0.2, x + w / 2 - 0.2, 0.25, z + d / 2 - 0.2, M.trim, { col: false }); };
  const light = (x, y, z, col = '#cfe8ff', i = 6, d = 10) => { const L = new THREE.PointLight(col, i, d, 2); L.position.set(x, y, z); root.add(L); };
  return { M, box, floor, wall, stairs, rail, crate, container, strip, perimeter, subtract, slab, tree, pine, tank, car, light, pane, barrel, ladder, zip };
}

// ---------------- de map: Nexus ----------------
function buildNexus(W, root, K) {
  const { M, box, floor, wall, stairs, rail, crate, container, strip, perimeter, barrel, ladder, zip } = K;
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
  perimeter([[-30, -22, 30, 22], [-16, -36, 16, -22]], () => ({ h: 7, mat: M.concrete }));
  // ---- noordelijk radarterrein (uitbreiding): open plaats met radartoren ----
  floor(-16, -36, 16, -22, 0, M.dust);
  wall(-16, -22.5, 16, -22.5, 0, 4, 1, M.concrete, [[-11, 3.5, 0, 3], [0, 4, 0, 3], [11, 3.5, 0, 3]]);
  box(-4, 0, -33, 4, 3.6, -27, M.dark, { floor: true, uv: 3 }); box(-4, 3.59, -33, 4, 3.62, -27, M.floor, { col: false });
  stairs(-10, -31.5, -4, -29.5, 0, 3.6, 'x+'); stairs(4, -30.5, 10, -28.5, 0, 3.6, 'x-');
  rail(-10, -31.6, -4, -31.5, 0.2); rail(4, -28.5, 10, -28.4, 0.2);
  rail(-4, -33.1, 4, -33, 3.6); rail(-4, -27, 4, -26.9, 3.6); rail(-4.1, -33, -4, -31.6, 3.6); rail(-4.1, -29.4, -4, -27, 3.6); rail(4, -33, 4.1, -30.6, 3.6); rail(4, -28.4, 4.1, -27, 3.6);
  { const dish = new THREE.Group(); const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 4, 10), M.trim); m1.position.y = 2; dish.add(m1);
    const d = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 10, 0, Math.PI * 2, 0, 0.9), M.panel); d.position.y = 4.4; d.rotation.x = -0.9; dish.add(d);
    dish.position.set(0, 3.6, -31.5); root.add(dish); bakeStatic(dish, root, true); box(-0.4, 3.6, -31.9, 0.4, 7.6, -31.1, null); }
  crate(-13, -33); crate(-13, -31.8, 1.1); crate(13, -26); crate(13.2, -33.5, 1.3); crate(-7, -24.5); crate(7, -24.5, 1.1);
  box(-14, 0, -28.5, -11, 1.1, -28, M.dark); box(11, 0, -30, 14, 1.1, -29.5, M.dark); container(-8, -35, 0, M.contR); container(9, -35, 0, M.contG);

  // ---- centrale reactorhal ----
  const HH = 8;
  wall(-10, -8, 10, -8, 0, HH, 0.5, M.panel, [[-5, 2.2, 0, 3], [5, 2.2, 0, 3], [0, 3, Y.U, Y.U + 2.8]]);
  wall(-10, 8, 10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3], [-6, 2.2, 0, 3], [6, 2.2, 0, 3]]);
  wall(-10, -8, -10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3]]);
  wall(10, -8, 10, 8, 0, HH, 0.5, M.panel, [[0, 3, 0, 3]]);
  box(-10.3, HH, -8.3, 10.3, HH + 0.5, 8.3, M.dark, { surf: 'metal', floor: true });
  // dak van de hal: lage rand als dekking, ladders aan de oost- en westkant, ventilatoren
  { const RY = HH + 0.5;
    box(-10.3, RY, -8.3, 10.3, RY + 0.7, -7.9, M.dark); box(-10.3, RY, 7.9, -0.9, RY + 0.7, 8.3, M.dark); box(0.9, RY, 7.9, 10.3, RY + 0.7, 8.3, M.dark);
    box(-10.3, RY, -7.9, -9.9, RY + 0.7, 1.9, M.dark); box(-10.3, RY, 3.3, -9.9, RY + 0.7, 7.9, M.dark);
    box(9.9, RY, -7.9, 10.3, RY + 0.7, -3.3, M.dark); box(9.9, RY, -1.9, 10.3, RY + 0.7, 7.9, M.dark);
    box(-5, RY, -4, -3, RY + 1.2, -2, M.trim); box(3, RY, 2, 5, RY + 1.2, 4, M.trim); box(-1, RY, -6.5, 1, RY + 1.0, -5.5, M.trim); crate(6, -5.5, 1.1, RY); crate(-6.5, 5.5, 1.1, RY);
    ladder(10.25, -2.6, 0, RY, 'x+', [9.2, -2.6]); ladder(-10.25, 2.6, 0, RY, 'x-', [-9.2, 2.6]);
    zip(0, RY + 2.7, 6.8, 0, 3.7 + 2.2, 17.6); }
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
    core.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); core.remove(glow); root.add(core); bakeStatic(core, root, true); glow.position.add(core.position); root.add(glow); W.reactorGlow = glow;
    box(-1.9, 0, -1.9, 1.9, HH, 1.9, null); box(-2.8, 0, -2.8, 2.8, 0.6, 2.8, null, { floor: true });
    const L = new THREE.PointLight('#5ee7ff', 30, 18, 1.6); L.position.set(0, 3, 0); root.add(L);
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
  wall(-14, lz0, 14, lz0, 0, LH, 0.3, M.panel, [[-3.5, 1.8, 0, 2.4], [3.5, 1.8, 0, 2.4], [-10.5, 1.6, 0, 2.4], [10.5, 1.6, 0, 2.4], [-5.6, 1.4, 1, 2, 1], [5.6, 1.4, 1, 2, 1], [-12.6, 1.2, 1, 2, 1], [12.6, 1.2, 1, 2, 1]]);
  wall(-14, lz1, 14, lz1, 0, LH, 0.3, M.panel);
  box(-14.2, 0, lz1 + 0.15, 14.2, LH + 0.3, 22, M.dark); // geen smalle gang meer achter het lab (daar liepen bots vast)
  wall(-14, lz0, -14, lz1, 0, LH, 0.3, M.panel, [[15, 1.6, 0, 2.4]]);
  wall(14, lz0, 14, lz1, 0, LH, 0.3, M.panel, [[15, 1.6, 0, 2.4]]);
  // gang z 14..16, kamers erboven en eronder
  wall(-14, 14, 14, 14, 0, LH, 0.2, M.drywall, [[-10.5, 1.4, 0, 2.3], [-3.5, 1.4, 0, 2.3], [3.5, 1.4, 0, 2.3], [10.5, 1.4, 0, 2.3]]);
  wall(-14, 16, 14, 16, 0, LH, 0.2, M.drywall, [[-10.5, 1.4, 0, 2.3], [-3.5, 1.4, 0, 2.3], [3.5, 1.4, 0, 2.3], [10.5, 1.4, 0, 2.3]]);
  for (const x of [-7, 0, 7]) { wall(x, lz0, x, 14, 0, LH, 0.2, M.drywall, [[12.5, 1.2, 0, 2.3]]); wall(x, 16, x, lz1, 0, LH, 0.2, M.drywall); }
  box(-14.2, LH, lz0 - 0.2, 14.2, LH + 0.3, lz1 + 0.2, M.dark, { surf: 'metal', floor: true });
  // labdak: bereikbaar met ladders en de zipline vanaf de hal
  { const RY = LH + 0.3; box(-3, RY, 18, -1, RY + 1.0, 19.5, M.trim); box(5, RY, 12, 7, RY + 1.0, 13.5, M.trim); crate(-9, 13, 1.1, RY); crate(10, 18.5, 1.1, RY);
    box(-14.2, RY, lz0 - 0.2, 14.2, RY + 0.5, lz0 + 0.1, M.dark);
    ladder(-14.15, 18.5, 0, RY, 'x-', [-13.2, 18.5]); ladder(14.15, 18.5, 0, RY, 'x+', [13.2, 18.5]); }
  floor(-14, lz0, 14, lz1, 0.02, M.floor, { col: false });
  for (let x = -12; x <= 12; x += 4) strip(x - 0.8, LH - 0.04, 14.6, x + 0.8, LH, 15.4, M.white);
  // labtafels en kasten als dekking
  for (const [x, z] of [[-12.4, 12.8], [-5.4, 12.8], [1.6, 12.8], [8.6, 12.8], [-8.6, 18], [-1.6, 18.2], [5.4, 18], [12.4, 18.2]]) { box(x - 0.8, 0, z - 0.45, x + 0.8, 0.95, z + 0.45, M.dark, { surf: 'metal' }); strip(x - 0.75, 0.95, z - 0.4, x + 0.75, 0.98, z + 0.4, M.panel); }
  for (const [x, z] of [[-13.4, 12], [13.4, 19.2], [-6.6, 19.3], [6.6, 11.7]]) box(x - 0.4, 0, z - 0.5, x + 0.4, 2.2, z + 0.5, M.panel);
  const winLight = (x, z) => { const L = new THREE.PointLight('#cfe8ff', 6, 9, 2); L.position.set(x, 3, z); root.add(L); };
  winLight(-7, 15); winLight(7, 15);
  // strook buiten het lab
  crate(-12, 9.6); crate(12, 9.6); crate(-16, 13, 1.3); crate(16, 18, 1.3); container(-20, 17, 1, M.contB); container(20, 13, 1, M.contR);
  crate(-24, 20); crate(24, 20);
  barrel(-13.6, 9.4); barrel(13.6, 9.4); barrel(-24.5, -15.6); barrel(24.5, -16); barrel(-15, -25.5); barrel(-16.2, 19.6);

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
    ship.position.set(s * 26.5, 0, 0); root.add(ship); bakeStatic(ship, root, true);
    box(s * 26.5 - 2.5, 1.6, -1.6, s * 26.5 + 2.5, 3.2, 1.6, null);
    for (const [x, z] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) box(s * 26.5 + x - 0.1, 0, z - 0.1, s * 26.5 + x + 0.1, 1.6, z + 0.1, null);
    crate(s * 23, -6); crate(s * 23, 6); crate(s * 28.5, -7.5); crate(s * 28.5, 7.5, 1.1);
    // binnenplaats tussen hangar en hal
    container(s * 13.5, -5.2, 0, s < 0 ? M.contG : M.contB); crate(s * 12.2, 5.5); crate(s * 13.4, 5.5, 1.1); crate(s * 12.2, 5.5, 0.9, 1.2);
    box(s * 20.5 - 0.25, 0, -7.4, s * 20.5 + 0.25, 1.1, -4.6, M.dark); box(s * 20.5 - 0.25, 0, 4.6, s * 20.5 + 0.25, 1.1, 7.4, M.dark);
  }

  W.bounds = { x0: -29.5, x1: 29.5, z0: -35.5, z1: 21.5 };
  W.spawns = {
    0: [[-27, -6], [-27, 6], [-24, -3.5], [-24, 3.5], [-23, 0], [-24, -8], [-24, 8]].map(([x, z]) => ({ x, z, y: 0 })),
    1: [[27, -6], [27, 6], [24, -3.5], [24, 3.5], [23, 0], [24, -8], [24, 8]].map(([x, z]) => ({ x, z, y: 0 })),
    mid: [[-16, -12], [16, -12], [-16, 18], [16, 14], [0, -20], [18, 20.5], [-12, 4], [12, -4], [-12, -33], [12, -31]].map(([x, z]) => ({ x, z, y: 0 })),
  };
  W.hotspots = [[0, -4.5, 0], [0, 4.5, 0], [0, -15.5, Y.U], [-8, -14, 0], [8, -14, 0], [0, 15, 0], [-10, 15, 0], [10, 15, 0], [0, 0, Y.B], [-12, 0, Y.B], [12, 0, Y.B],
    [-8.7, 0, Y.U], [8.7, 0, Y.U], [-14, -4, 0], [14, 4, 0], [-17, -15, 0], [17, -15, 0], [-17, 18, 0], [17, 13, 0], [0, -30, Y.U], [-12, -30, 0], [12, -27, 0]];
  W.points = { hp: [[0, 0, 0, 5], [0, -30, 3.6, 4], [0, 15, 0, 5], [0, 0, Y.B, 4], [-17, -15, 0, 5]], sites: { A: [12, -27, 0], B: [10.5, 15, 0] } };
}
// ---------------- de map: Haven (containerhaven met vrachtschip) ----------------
function buildHaven(W, root, K) {
  const { M, box, floor, wall, stairs, rail, crate, container, strip, perimeter, slab, tank, light, barrel, ladder, zip } = K;
  const R = [[-34, -30, 34, 16], [-46, -14, -34, 10], [34, -10, 46, 14], [-17, 16, -14, 20], [14, 16, 17, 20], [-24, 20, 24, 30]];
  floor(-34, -30, 34, 16, 0, M.concrete, { th: 1 }); floor(-46, -14, -34, 10, 0, M.asphalt, { th: 1 }); floor(34, -10, 46, 14, 0, M.asphalt, { th: 1 });
  perimeter(R, e => {
    const ship = (e.o === 'h' && (e.line === 20 || e.line === 30)) || (e.o === 'v' && Math.abs(e.line) === 24 && e.a >= 20);
    if (ship) return { h: 1.1, y0: 2.4, th: 0.3, mat: M.hull };
    if (e.o === 'h' && e.line === 16) return { rail: true };
    if (e.o === 'v' && e.a >= 16 && e.b <= 20) return { h: 3.6, th: 0.1, inv: true };
    return { h: 7.5, mat: M.concrete };
  });
  // kade-rand en bolders
  for (let x = -32; x <= 32; x += 8) box(x - 0.3, 0, 15, x + 0.3, 0.6, 15.6, M.trim);
  strip(-34, 0, 15.9, 34, 0.08, 16.05, M.yellow);
  // ---- loods (noord) met tussenverdieping ----
  wall(-14, -16, 14, -16, 0, 7, 0.5, M.brick, [[-7, 4, 0, 4.5], [7, 4, 0, 4.5], [0, 1.8, 0, 2.4]]);
  wall(-14, -30, -14, -16, 0, 7, 0.5, M.brick, [[-20, 2, 0, 2.6]]); wall(14, -30, 14, -16, 0, 7, 0.5, M.brick, [[-20, 2, 0, 2.6]]);
  box(-14.3, 7, -30, 14.3, 7.4, -15.7, M.dark, { surf: 'metal', floor: true });
  // dak van de loods (ladder aan de oostkant): dakramen en ventilatoren als dekking
  box(-14.3, 7.4, -15.9, 14.3, 7.9, -15.6, M.dark); box(-6, 7.4, -24, -4, 8.6, -22, M.trim); box(4, 7.4, -21, 6, 8.6, -19, M.trim); box(-1.5, 7.4, -28, 1.5, 8.1, -26.5, M.glass, { surf: 'metal' }); crate(10, -27, 1.1, 7.4); crate(-10, -19, 1.1, 7.4);
  ladder(14.25, -28, 0, 7.4, 'x+', [13.2, -28]);
  floor(-13.75, -30, 13.75, -25, 3.6, M.floor, { th: 0.3 }); floor(-13.75, -25, -12.4, -23, 3.6, M.floor, { th: 0.3 }); floor(12.4, -25, 13.75, -23, 3.6, M.floor, { th: 0.3 });
  stairs(-12.4, -25, -7, -23, 0, 3.6, 'x-'); stairs(7, -25, 12.4, -23, 0, 3.6, 'x+');
  rail(-11.8, -25.1, 11.8, -25, 3.6); rail(-12.4, -23, -7, -22.9, 0.2); rail(7, -23, 12.4, -22.9, 0.2); rail(-13.75, -23, -12.4, -22.9, 3.6); rail(12.4, -23, 13.75, -22.9, 3.6);
  for (const x of [-9, -3, 3, 9]) { box(x - 2, 0, -20.6, x + 2, 2.4, -19.8, M.dark); crate(x - 1, -18.6, 1.1); }
  crate(-12, -17.5); crate(12, -17.8, 1.3); crate(0, -27.5, 1.1, 3.6); crate(-6, -28.5, 1.2, 3.6); crate(8, -27, 1.0, 3.6);
  for (const x of [-10, 0, 10]) strip(x - 2, 6.9, -24, x + 2, 7, -22, M.white);
  // ---- havenkantoor met dakterras (noordwest) ----
  wall(-32, -20, -24, -20, 0, 3.4, 0.3, M.plaster, [[-28, 1.9, 0, 2.4], [-30.6, 1.4, 1, 2.2, 1]]); wall(-32, -28, -24, -28, 0, 3.4, 0.3, M.plaster);
  wall(-32, -28, -32, -20, 0, 3.4, 0.3, M.plaster, [[-24, 1.6, 1, 2.2, 1]]); wall(-24, -28, -24, -20, 0, 3.4, 0.3, M.plaster, [[-25, 1.4, 1, 2.2, 1]]);
  box(-32.2, 3.4, -28.2, -23.8, 3.7, -19.8, M.dark, { floor: true }); stairs(-23.8, -27.6, -21.8, -22.2, 0, 3.7, 'z-');
  box(-30.5, 0, -26.5, -28.5, 0.9, -25.5, M.wood); box(-26.5, 0, -24, -25.5, 1.8, -21.5, M.navy);
  rail(-32.2, -28.3, -23.8, -28.2, 3.7); rail(-32.3, -28.2, -32.2, -19.8, 3.7);
  // ---- containerterrein ----
  const C = [[-26, -8, 1, M.contB], [-26, -8, 1, M.contR, 2.6], [-18, -10, 0, M.contG], [-10, 6, 0, M.contR], [-4, 6, 0, M.contB], [8, -8, 0, M.contB], [8, -8, 0, M.contG, 2.6],
    [20, -6, 1, M.contR], [24, 4, 0, M.contY], [14, 8, 1, M.contB], [0, -4, 1, M.contG], [-24, 10, 0, M.contG], [28, -12, 0, M.contR], [-30, 2, 1, M.contB], [-16, -1, 1, M.contY], [30, 9, 1, M.contG]];
  for (const [x, z, r, m, y] of C) container(x, z, r, m, y || 0);
  stairs(-17.2, 4.8, -13, 7.2, 0, 2.6, 'x+'); rail(-17.2, 7.2, -13, 7.3, 0.2);
  crate(-6, -10); crate(4, 0); crate(-12, -6, 1.1); crate(16, -1); crate(17, -1, 0.9, 1.2); crate(-8, 12); crate(10, 12, 1.3); crate(-20, 4); crate(28, -2); crate(-2, -13);
  // portaalkraan
  for (const [x, z] of [[18, -12], [18, 13], [26, -12], [26, 13]]) box(x - 0.45, 0, z - 0.45, x + 0.45, 14, z + 0.45, M.yellow);
  box(17.4, 14, -12.6, 26.6, 15, -11.4, M.yellow, { col: false });
  // kraanplatform op 6 m met ladder, zipline naar de brug van het schip
  box(18.45, 5.7, -13.2, 25.55, 6.0, -10.8, M.floor, { floor: true }); rail(18.45, -13.3, 25.55, -13.2, 6); rail(18.45, -10.8, 21.6, -10.7, 6); rail(22.4, -10.8, 25.55, -10.7, 6);
  ladder(22, -10.65, 0, 6, 'z+', [22, -12]);
  zip(24.5, 6 + 2.2, -12, -18, 5.7 + 2.2, 25); box(17.4, 14, 12.4, 26.6, 15, 13.6, M.yellow, { col: false });
  box(21, 15, -12.6, 23, 16.2, 31, M.yellow, { col: false }); box(21.2, 11, 24, 22.8, 15, 25, M.trim, { col: false });
  // brandstoftanks (noordoost)
  tank(24, -24, 2.6, 6, M.panel); tank(31, -23, 2.2, 5, M.panel); box(20, 0, -19.5, 33, 0.6, -18.8, M.trim);
  barrel(19.6, -21.5); barrel(28.2, -20.4); barrel(-31, -17.6); barrel(-11, 14); barrel(11.5, -14.2); barrel(-21.5, -12.4);
  // basissen
  for (const s of [-1, 1]) { const x0 = s < 0 ? -46 : 34, x1 = s < 0 ? -34 : 46, z0 = s < 0 ? -14 : -10;
    box(x0, 5, z0, x1, 5.4, z0 + 6, M.dark, { col: false }); for (const x of [x0 + 0.5, x1 - 0.5]) box(x - 0.2, 0, z0 + 5.6, x + 0.2, 5, z0 + 6, M.dark);
    crate(s * 38, z0 + 9); crate(s * 36, z0 + 18, 1.3); strip(x0, 0.01, z0 + 7, x1, 0.05, z0 + 7.3, s < 0 ? M.cyan : M.orange); }
  // ---- vrachtschip ----
  box(-24, -3, 20, 24, 2.0, 30, M.hull, { surf: 'metal' }); floor(-24, 20, 24, 30, 2.4, M.wood);
  box(24, -3, 21, 26.5, 2.4, 29, M.hull, { col: false }); box(26.5, -3, 22.5, 28.5, 2.4, 27.5, M.hull, { col: false }); box(-26, -3, 21, -24, 2.4, 29, M.hull, { col: false });
  stairs(-17, 16, -14, 20, 0, 2.4, 'z+', M.wood); stairs(14, 16, 17, 20, 0, 2.4, 'z+', M.wood);
  rail(-17.1, 16, -17, 20, 1.2); rail(-14, 16, -13.9, 20, 1.2); rail(14, 16, 14.1, 20, 1.2); rail(16.9, 16, 17, 20, 1.2);
  wall(-22, 21.5, -15, 21.5, 2.4, 5.4, 0.3, M.panel, [[-18.5, 1.6, 2.4, 4.6]]); wall(-22, 28.5, -15, 28.5, 2.4, 5.4, 0.3, M.panel, [[-18.5, 2, 3.4, 4.6]]);
  wall(-22, 21.5, -22, 28.5, 2.4, 5.4, 0.3, M.panel, [[25, 2, 3.4, 4.6]]); wall(-15, 21.5, -15, 28.5, 2.4, 5.4, 0.3, M.panel, [[27.4, 1.6, 2.4, 4.6]]);
  box(-22.2, 5.4, 21.3, -14.8, 5.7, 28.7, M.dark, { floor: true }); stairs(-14.6, 21.6, -12.6, 26.4, 2.4, 5.7, 'z+');
  rail(-22.2, 21.2, -14.8, 21.3, 5.7); rail(-22.2, 28.7, -14.8, 28.8, 5.7); rail(-22.3, 21.3, -22.2, 28.7, 5.7);
  box(-20, 5.7, 24, -19, 9, 25, M.trim, { col: false }); box(-21, 2.4, 23, -19.5, 3.4, 24, M.navy);
  for (const [x, z, m, y] of [[0, 23, M.contB, 2.4], [6, 27.4, M.contR, 2.4], [16, 23, M.contY, 2.4], [16, 23, M.contG, 5.0], [-7, 27.4, M.contG, 2.4]]) container(x, z, 0, m, y);
  crate(-10, 23, 1.2, 2.4); crate(10, 22, 1.1, 2.4); crate(21, 27, 1.3, 2.4); crate(-3, 28.5, 1, 2.4);
  for (const x of [-20, -8, 4, 16]) strip(x - 0.15, 2.4, 29.6, x + 0.15, 2.5, 29.7, M.white);
  W.bounds = { x0: -46, x1: 46, z0: -30, z1: 30 };
  W.spawns = {
    0: [[-43, -10], [-43, -4], [-43, 2], [-40, -7], [-40, -1], [-40, 5], [-37, -4]].map(([x, z]) => ({ x, z, y: 0 })),
    1: [[43, -6], [43, 0], [43, 6], [40, -3], [40, 3], [40, 9], [37, 1]].map(([x, z]) => ({ x, z, y: 0 })),
    mid: [[-26, -16, 0], [0, -20, 0], [-24, 13, 0], [24, 12, 0], [0, 10, 0], [-6, 24, 2.4], [10, -13, 0], [30, 2, 0], [-6, 0, 0]].map(([x, z, y]) => ({ x, z, y })),
  };
  W.hotspots = [[0, -20, 0], [-8, -26, 0], [8, -26, 0], [0, -27.5, 3.6], [-10, -27, 3.6], [-20, -5, 0], [0, 1, 0], [18, 2, 0], [-8, 10, 0], [8, 10, 0], [-7, 6, 2.6],
    [-28, -24, 3.7], [-28, -24, 0], [-4, 25, 2.4], [10, 25, 2.4], [-18, 25, 5.7], [-18.5, 25, 2.4], [-26, 13, 0], [26, 13, 0], [20, -20, 0], [-30, -10, 0], [30, -6, 0]];
  W.points = { hp: [[0, -21, 0, 5], [0, 1, 0, 5], [6, 25, 2.4, 4], [-26, 12, 0, 5], [26, 10, 0, 5]], sites: { A: [8, -21, 0], B: [12, 25, 2.4] } };
}

// ---------------- de map: Kantoor (L-vormig kantoorgebouw met binnenplaats) ----------------
function buildKantoor(W, root, K) {
  const { M, box, floor, wall, stairs, rail, crate, strip, perimeter, slab, tree, car, light, barrel, ladder, zip } = K;
  const A = [-40, -26, 12, -10], B = [-4, -10, 12, 30];
  const R = [A, B, [-34, -10, -4, 26], [-48, 6, -34, 26], [-24, 26, -10, 34], [-48, -10, -34, 6]];
  floor(A[0], A[1], A[2], A[3], 0, M.carpet); floor(B[0], B[1], B[2], B[3], 0, M.carpet);
  floor(-34, -10, -4, 26, 0, M.concrete); floor(-48, 6, -34, 26, 0, M.asphalt); floor(-24, 26, -10, 34, 0, M.asphalt); floor(-48, -10, -34, 6, 0, M.asphalt);
  perimeter(R, e => {
    const bld = (e.o === 'h' && (e.line === -26 || e.line === -10)) || (e.o === 'v' && e.line === 12) || (e.o === 'h' && e.line === 30 && e.a >= -4) || (e.o === 'v' && e.line === -40 && e.b <= -10);
    return bld ? { h: 7.6, mat: M.plaster, th: 0.6 } : { h: 3.2, mat: M.brick, th: 0.5 };
  });
  // gevels aan de binnenplaats (ramen + deuren, boven deuren naar het balkon)
  wall(-34, -10, -4, -10, 0, 7.6, 0.4, M.plaster, [[-24, 2.2, 0, 2.5], [-12, 2.2, 0, 2.5], [-30, 2.4, 1, 2.4, 1], [-18, 2.4, 1, 2.4, 1], [-7.5, 2.4, 1, 2.4, 1], [-28, 1.8, 3.6, 6], [-14, 1.8, 3.6, 6], [-21, 2.4, 4.6, 6.2, 1], [-7.5, 2.4, 4.6, 6.2, 1]]);
  wall(-4, -10, -4, 30, 0, 7.6, 0.4, M.plaster, [[4, 2.2, 0, 2.5], [20, 2.2, 0, 2.5], [-4, 2.4, 1, 2.4, 1], [12, 2.4, 1, 2.4, 1], [26, 2.4, 1, 2.4, 1], [0, 2.4, 4.6, 6.2, 1], [10, 2.4, 4.6, 6.2, 1], [20, 2.4, 4.6, 6.2, 1]]);
  // westgevel van vleugel A aan het nieuwe steegje: deur en raam
  wall(-40, -10, -34, -10, 0, 7.6, 0.4, M.plaster, [[-37, 1.8, 0, 2.4], [-37, 2.4, 4.6, 6.2, 1]]);
  // steegje (derde route): muur naar de binnenplaats met een doorgang, containers en pallets als dekking
  wall(-34, -10, -34, 6, 0, 3.2, 0.5, M.brick, [[-3, 2.6, 0, 2.6]]);
  box(-47.6, 0, -6, -45.6, 1.5, -3.4, M.navy); box(-47.6, 0, 0, -45.6, 1.5, 2.6, M.contG); box(-40, 0, -3.5, -38.6, 0.5, -2, M.wood); box(-39.9, 0.5, -3.4, -38.7, 1.0, -2.1, M.wood);
  crate(-36, 3.6); crate(-42.5, -8.5, 1.1);
  // muur tussen parkeerplaats (spawn) en binnenplaats: 2 poorten en een laag stuk om overheen te springen
  wall(-34, 6, -34, 26, 0, 2.4, 0.5, M.brick, [[10, 3, 0, 2.4], [22, 3, 0, 2.4], [16, 3.4, 1.0, 2.4]]);
  // begane grond vleugel A
  wall(-40, -20, 12, -20, 0, 3.2, 0.2, M.plaster, [[-35, 1.8, 0, 2.4], [-25, 1.8, 0, 2.4], [-15, 1.8, 0, 2.4], [-5, 1.8, 0, 2.4], [8, 1.8, 0, 2.4]]);
  for (const x of [-30, -20, -10]) wall(x, -26, x, -20, 0, 3.2, 0.2, M.plaster);
  wall(-40, -16, 2, -16, 0, 3.2, 0.2, M.plaster, [[-36, 1.8, 0, 2.4], [-22, 1.8, 0, 2.4], [-8, 1.8, 0, 2.4]]); wall(6, -16, 12, -16, 0, 3.2, 0.2, M.plaster, [[9, 1.8, 0, 2.4]]);
  wall(-28, -16, -28, -10, 0, 3.2, 0.2, M.plaster); wall(-16, -16, -16, -10, 0, 3.2, 0.2, M.plaster);
  // begane grond vleugel B
  wall(2, -16, 2, 30, 0, 3.2, 0.2, M.plaster, [[-13, 1.8, 0, 2.4], [0, 1.8, 0, 2.4], [8, 1.8, 0, 2.4], [16, 1.8, 0, 2.4], [21.4, 1.8, 0, 2.4]]);
  wall(6, -16, 6, 30, 0, 3.2, 0.2, M.plaster, [[-6, 1.8, 0, 2.4], [4, 1.8, 0, 2.4], [12, 1.8, 0, 2.4], [20, 1.8, 0, 2.4], [27, 1.8, 0, 2.4]]);
  wall(-4, 0, 2, 0, 0, 3.2, 0.2, M.plaster); wall(-4, 12, 2, 12, 0, 3.2, 0.2, M.plaster);
  for (const z of [-4, 8, 20]) wall(6, z, 12, z, 0, 3.2, 0.2, M.plaster);
  // trappen
  const sA = [-38.6, -15.4, -33.2, -13.4], sN = [-8, -25.6, -2.6, -23.6], sB = [2.2, 23.6, 4.4, 29];
  stairs(sA[0], sA[1], sA[2], sA[3], 0, 3.6, 'x+'); stairs(sN[0], sN[1], sN[2], sN[3], 0, 3.6, 'x-'); stairs(sB[0], sB[1], sB[2], sB[3], 0, 3.6, 'z-');
  rail(sA[0], sA[3], sA[2], sA[3] + 0.1, 3.6); rail(sN[0], sN[3], sN[2], sN[3] + 0.1, 3.6); rail(sB[2], sB[1], sB[2] + 0.1, sB[3], 3.6);
  // verdiepingsvloer en dak
  slab(A, 3.6, M.carpet, [sA, sN], 0.4, M.plaster); slab([B[0], B[1], B[2], B[3]], 3.6, M.carpet, [sB], 0.4, M.plaster);
  box(-40, 7.2, -26, 12, 7.6, -10, M.dark, { surf: 'metal' }); box(-4, 7.2, -10, 12, 7.6, 30, M.dark, { surf: 'metal' });
  // bovenverdieping: open kantoortuin (A) en vergaderkamers (B)
  for (let x = -35; x <= 6; x += 6.5) for (const z of [-23, -13.5]) { if (x < -30 && z > -16) continue; box(x - 0.8, 3.6, z - 0.4, x + 0.8, 4.35, z + 0.4, M.wood); strip(x - 0.3, 4.35, z - 0.05, x + 0.3, 4.75, z + 0.03, M.trim); }
  for (const x of [-31, -18, -5, 8]) box(x - 2, 3.6, -18.1, x + 2, 4.8, -17.9, M.navy);
  wall(2, -10, 2, 30, 3.6, 7.2, 0.2, M.plaster, [[-5, 2, 3.6, 6], [6, 2, 3.6, 6], [16, 2, 3.6, 6], [21.4, 2, 3.6, 6]]);
  for (const z of [2, 14]) wall(-4, z, 2, z, 3.6, 7.2, 0.2, M.plaster, [[-1, 1.8, 3.6, 6]]);
  for (const z of [-6, 4, 14]) { box(7, 3.6, z - 0.5, 11, 4.35, z + 0.5, M.wood); } box(-3, 3.6, 7, 1, 4.35, 9, M.wood); box(-3, 3.6, 20, 1, 4.35, 22, M.wood);
  // balkon aan de binnenplaats
  floor(-34, -10, -6, -8, 3.6, M.floor); rail(-34, -8, -6, -7.9, 3.6); rail(-6, -10, -5.9, -8, 3.6); rail(-34.1, -10, -34, -8, 3.6);
  // inrichting begane grond
  for (const [x, z] of [[-35, -23], [-25, -23], [-15, -23], [-36, -12.5], [-22, -12.5], [-10, -12.5], [-1, 6], [-1, 18], [9, 2], [9, 14], [9, 25]]) { box(x - 0.8, 0, z - 0.45, x + 0.8, 0.75, z + 0.45, M.wood); }
  box(-6, 0, -24.5, 2, 0.75, -22.5, M.wood); box(9, 0, -12, 11.5, 1.8, -11, M.navy); box(-3.5, 0, -15.5, -2, 1.9, -13, M.navy);
  for (const x of [-34, -22, -10, 2, 8]) { strip(x - 1, 3.15, -18.4, x + 1, 3.2, -17.6, M.white); strip(x - 1, 6.75, -18.4, x + 1, 6.8, -17.6, M.white); }
  for (const z of [-6, 6, 18, 28]) { strip(3.6, 3.15, z - 1, 4.4, 3.2, z + 1, M.white); strip(3.6, 6.75, z - 1, 4.4, 6.8, z + 1, M.white); }
  // binnenplaats: fontein, bomen, plantenbakken, bestelbus
  box(-22, 0, 6, -16, 0.7, 6.4, M.concrete); box(-22, 0, 11.6, -16, 0.7, 12, M.concrete); box(-22, 0, 6.4, -21.6, 0.7, 11.6, M.concrete); box(-16.4, 0, 6.4, -16, 0.7, 11.6, M.concrete);
  box(-21.6, 0.3, 6.4, -16.4, 0.45, 11.6, M.ice, { col: false }); box(-19.4, 0, 8.6, -18.6, 2.2, 9.4, M.panel);
  for (const [x, z] of [[-30, -4], [-30, 20], [-9, 23], [-10, -4], [-27, 9]]) tree(x, z, 1.1);
  for (const [x, z] of [[-14, 0], [-26, 2], [-14, 18], [-24, 18]]) { box(x - 1.5, 0, z - 0.5, x + 1.5, 0.9, z + 0.5, M.concrete); box(x - 1.4, 0.9, z - 0.4, x + 1.4, 1.05, z + 0.4, M.leaf, { col: false }); }
  box(-32, 0, 12, -29.6, 2.6, 17.5, M.panel, { surf: 'metal' }); box(-32, 2.6, 12, -29.6, 2.65, 13.5, M.trim, { col: false });
  // parkeerplaats en poort
  car(-42, 9.5, 1, '#9b2b26'); car(-38.5, 9.5, 1, '#2a3f66'); car(-42, 22.5, 1, '#6d6f73'); car(-38.5, 22.5, 1, '#2d5a3a'); car(-37.4, 16, 0, '#c9c2b0');
  for (let z = 7; z <= 25; z += 3) strip(-44.2, 0.01, z, -36.2, 0.03, z + 0.12, M.white);
  box(-21, 0, 28, -18, 2.6, 31, M.plaster); box(-21.3, 2.6, 27.7, -17.7, 2.9, 31.3, M.dark, { floor: true }); box(-17.6, 0.9, 30.2, -11, 1.05, 30.4, M.red, { col: false });
  crate(-13, 32.5); crate(-12, 28, 1.3); crate(-46, 7.5);
  // kiosk op de binnenplaats (houten wanden, dak met ladder = uitkijkpunt)
  wall(-14, 3, -10, 3, 0, 2.8, 0.2, M.wood, [[-12, 2.4, 1.0, 2.2]]); wall(-14, 8, -10, 8, 0, 2.8, 0.2, M.wood, [[-12, 1.4, 0, 2.2]]);
  wall(-14, 3, -14, 8, 0, 2.8, 0.2, M.wood, [[5.5, 1.6, 1.0, 2.2]]); wall(-10, 3, -10, 8, 0, 2.8, 0.2, M.wood, [[5, 1.4, 1.0, 2.2]]);
  box(-14.2, 2.8, 2.8, -9.8, 3.0, 8.2, M.dark, { floor: true }); box(-13.8, 3.0, 2.85, -10.2, 3.9, 3.05, M.red); box(-13.8, 0, 3.2, -10.2, 1.0, 3.8, M.wood);
  ladder(-9.85, 7.2, 0, 3.0, 'x+', [-11, 7.2]);
  // lage muurtjes als dekking en piekplekken
  box(-29, 0, -6, -28.4, 1.05, -1.5, M.concrete); box(-26, 0, 13, -22, 1.05, 13.6, M.concrete); box(-31, 0, 19.5, -30.4, 1.1, 23.5, M.concrete); box(-9, 0, 15.5, -6.5, 1.05, 16.1, M.concrete);
  // poortgebouw als platform, zipline vanaf het balkon er naartoe
  ladder(-21.45, 29.5, 0, 2.9, 'x-', [-19.6, 29.5]);
  zip(-20, 3.6 + 2.2, -9, -19.5, 2.9 + 2.2, 29.4);
  barrel(-46.8, -8.6); barrel(-35, -6.5); barrel(-5, 25); barrel(-15.2, 29.2); barrel(-32.6, 25);
  W.bounds = { x0: -48, x1: 12, z0: -26, z1: 34 };
  W.spawns = {
    0: [[-46.5, 12], [-46.5, 16], [-46.5, 20], [-40, 13], [-40, 19], [-44.5, 25], [-37, 25]].map(([x, z]) => ({ x, z, y: 0 })),
    1: [[8, -23], [10.5, -22], [5, -22.5], [4, -18], [8, -18], [10.5, -18], [10.5, -24.7]].map(([x, z]) => ({ x, z, y: 0 })),
    mid: [[-44, -6, 0], [-38, 0, 0], [-36, -22, 0], [-27, -22, 0], [9, 27, 0], [10.5, 0, 0], [-13, 31, 0], [-30, -20, 3.6], [8, 10, 3.6], [-1, -13, 0], [-1, 22, 0]].map(([x, z, y]) => ({ x, z, y })),
  };
  W.hotspots = [[-19, 3, 0], [-28, 0, 0], [-10, 16, 0], [-28, 22, 0], [-35, -18, 0], [-20, -18, 0], [0, -18, 0], [-20, -23, 0], [-34, -13, 0], [4, 0, 0], [4, 16, 0], [9, 10, 0], [-1, 6, 0], [-1, 22, 0], [9, -8, 0],
    [-30, -18, 3.6], [-10, -18, 3.6], [6, -22, 3.6], [8, 0, 3.6], [-1, 10, 3.6], [8, 22, 3.6], [-20, -9, 3.6], [-41, 16, 0], [-17, 30, 0], [-42, -4, 0], [-37, -13, 0], [-12, 5.5, 3.0], [-12, 5.5, 0]];
  W.points = { hp: [[-19, 4, 0, 5], [4, 6, 0, 4], [-12, -18, 3.6, 5], [-41, 16, 0, 5], [-17, 30, 0, 4], [-22, -13, 0, 4]], sites: { A: [-4, -18, 3.6], B: [9, 14, 0] } };
}

// ---------------- de map: Sneeuwbasis (bevroren rivier, bunker, uitkijktoren en een heuvel) ----------------
function buildSneeuw(W, root, K) {
  const { M, box, floor, wall, stairs, rail, crate, container, strip, perimeter, subtract, tank, pine, barrel, ladder, zip } = K;
  const R = [[-46, -18, -20, 18], [-20, -30, 20, 30], [20, -22, 46, 16]];
  perimeter(R, () => ({ h: 9, y0: -3, mat: M.concrete }));
  floor(-46, -18, -20, 18, 0, M.snow, { th: 1 });
  // rivier: vier hellingen naar de ijsbodem (op beide oevers twee) en drie bruggen
  const rW = [-9, 12, -5, 15], rE = [5, -16, 9, -13], rW2 = [-9, -16, -5, -13], rE2 = [5, 12, 9, 15];
  for (const q of subtract([-20, -30, -5, 30], [rW, rW2])) floor(q[0], q[1], q[2], q[3], 0, M.snow, { th: 3 });
  for (const q of subtract([5, -30, 20, 30], [rE, rE2])) floor(q[0], q[1], q[2], q[3], 0, M.snow, { th: 3 });
  floor(-5, -30, 5, 30, -2.4, M.ice, { th: 0.6 });
  for (const r of [rW, rW2]) stairs(r[0], r[1], r[2], r[3], -2.4, 0, 'x-', M.snow);
  for (const r of [rE, rE2]) stairs(r[0], r[1], r[2], r[3], -2.4, 0, 'x+', M.snow);
  // middenbrug (hout)
  floor(-5, -2, 5, 2, 0, M.wood); rail(-5, -2.1, 5, -2, 0); rail(-5, 2, 5, 2.1, 0);
  for (const x of [-4, 4]) box(x - 0.3, -2.4, -2, x + 0.3, -0.4, 2, M.dark);
  // noordelijke loopbrug: smal, met touwleuning
  floor(-5, -20, 5, -18, 0, M.wood, { th: 0.25 }); rail(-5, -20.08, 5, -20, 0); rail(-5, -18, 5, -17.92, 0);
  for (const x of [-2.5, 2.5]) box(x - 0.2, -2.4, -20, x + 0.2, -0.25, -18, M.wood);
  // zuidelijke betonbrug met lage borstwering als dekking
  floor(-5, 20, 5, 23.4, 0, M.concrete, { th: 0.5 });
  for (const z of [19.7, 23.4]) box(-5, 0, z, 5, 1.0, z + 0.3, M.concrete);
  for (const x of [-3, 3]) box(x - 0.5, -2.4, 20.2, x + 0.5, -0.5, 23.2, M.concrete);
  strip(-5, 1.0, 19.7, 5, 1.04, 20, M.yellow); strip(-5, 1.0, 23.4, 5, 1.04, 23.7, M.yellow);
  // oosten: lage strook en de heuvel met de radarpost
  floor(20, -22, 26, 16, 0, M.snow, { th: 1 }); floor(26, -22, 46, 16, 2.4, M.snow, { th: 3.4 });
  for (const [z0, z1] of [[-18, -14], [-2, 2], [9, 13]]) stairs(20.4, z0, 26, z1, 0, 2.4, 'x+', M.snow);
  // bunker (noord) met dak
  wall(-18, -20, -8, -20, 0, 3.4, 0.4, M.concrete, [[-10.5, 1.8, 0, 2.4], [-15, 1.6, 1.2, 2, 1]]); wall(-18, -28, -8, -28, 0, 3.4, 0.4, M.concrete);
  wall(-18, -28, -18, -20, 0, 3.4, 0.4, M.concrete, [[-24, 1.8, 0, 2.4]]); wall(-8, -28, -8, -20, 0, 3.4, 0.4, M.concrete, [[-24, 1.4, 1.2, 2]]);
  box(-18.3, 3.4, -28.3, -7.7, 3.8, -19.7, M.dark, { floor: true }); box(-18.3, 3.8, -28.3, -7.7, 3.9, -19.7, M.snow, { col: false });
  stairs(-7.7, -28, -5.7, -22, 0, 3.8, 'z-'); rail(-18.3, -28.4, -7.7, -28.3, 3.8);
  box(-16, 0, -27, -13, 1.6, -26, M.navy); box(-11, 0, -24, -9, 0.9, -22, M.dark); crate(-16.5, -21.5);
  // barak (zuid)
  wall(8, 20, 18, 20, 0, 3.2, 0.3, M.wood, [[13, 1.8, 0, 2.4], [10, 1.4, 1.1, 2.1, 1], [16, 1.4, 1.1, 2.1, 1]]); wall(8, 28, 18, 28, 0, 3.2, 0.3, M.wood, [[13, 1.6, 1.1, 2.1, 1]]);
  wall(8, 20, 8, 28, 0, 3.2, 0.3, M.wood, [[24, 1.8, 0, 2.4]]); wall(18, 20, 18, 28, 0, 3.2, 0.3, M.wood, [[24, 1.4, 1.1, 2.1]]);
  box(7.7, 3.2, 19.7, 18.3, 3.5, 28.3, M.dark, { floor: true }); ladder(18.45, 22.5, 0, 3.5, 'x+', [17.3, 22.5]); crate(10, 26, 1.0, 3.5); box(7.6, 3.5, 19.6, 18.4, 3.75, 28.4, M.snow, { col: false });
  for (const x of [10, 16]) for (const z of [22.3, 25.7]) box(x - 1, 0, z - 0.45, x + 1, 0.6, z + 0.45, M.navy); box(12.5, 0, 26.5, 13.5, 1.8, 27.6, M.dark);
  // uitkijktoren (west van de rivier)
  box(-18, 4.4, 6, -14, 4.8, 10, M.wood, { floor: true }); for (const [x, z] of [[-17.8, 6.2], [-14.2, 6.2], [-17.8, 9.8], [-14.2, 9.8]]) box(x - 0.15, 0, z - 0.15, x + 0.15, 4.4, z + 0.15, M.wood);
  stairs(-14, 7, -6.8, 8.6, 0, 4.8, 'x-', M.wood); rail(-18, 5.9, -14, 6, 4.8); rail(-18, 10, -14, 10.1, 4.8); rail(-18.1, 6, -18, 10, 4.8); rail(-14, 6, -13.9, 7, 4.8); rail(-14, 8.6, -13.9, 10, 4.8);
  box(-18.3, 7.2, 5.7, -13.7, 7.4, 10.3, M.wood, { col: false });
  zip(-15, 4.8 + 2.2, 8.8, 11.2, 3.5 + 2.2, 23.2);
  barrel(-19, 13.5); barrel(12.6, -27.2); barrel(-10.5, -17.6); barrel(19, 18.8); barrel(33, -13, 2.4); barrel(-37.2, 10.2); for (const [x, z] of [[-18, 6], [-14, 6], [-18, 10], [-14, 10]]) box(x - 0.06, 4.8, z - 0.06, x + 0.06, 7.2, z + 0.06, M.wood, { col: false });
  // hangar (basis west)
  wall(-46, -9, -36, -9, 0, 6, 0.5, M.navy); wall(-46, 9, -36, 9, 0, 6, 0.5, M.navy); box(-46, 6, -9.3, -35.7, 6.4, 9.3, M.dark, { floor: true }); box(-46, 6.4, -9.3, -35.7, 6.5, 9.3, M.snow, { col: false }); ladder(-41, 9.25, 0, 6.4, 'z+', [-41, 8]); box(-38, 6.4, -2, -37, 7.4, 2, M.dark);
  for (const z of [-9, 9]) box(-36.3, 0, z - 0.3, -35.7, 6, z + 0.3, M.dark); strip(-36.1, 5.6, -9, -36, 5.8, 9, M.cyan);
  box(-45, 0, -6, -42, 1.6, -3, M.yellow); box(-44.6, 1.6, -5.6, -43, 2.4, -3.4, M.glass); crate(-38, -7.5); crate(-38, 7.5, 1.1); crate(-44, 6, 1.3);
  // radarpost op de heuvel (basis oost)
  wall(36, -8, 44, -8, 2.4, 5.6, 0.3, M.navy, [[40, 1.8, 2.4, 4.8]]); wall(36, 2, 44, 2, 2.4, 5.6, 0.3, M.navy, [[38, 1.6, 3.4, 4.6]]);
  wall(36, -8, 36, 2, 2.4, 5.6, 0.3, M.navy, [[-3, 2.2, 2.4, 4.8]]); wall(44, -8, 44, 2, 2.4, 5.6, 0.3, M.navy);
  box(35.8, 5.6, -8.2, 44.2, 5.9, 2.2, M.dark); box(35.7, 5.9, -8.3, 44.3, 6, 2.3, M.snow, { col: false });
  { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.SphereGeometry(2, 18, 9, 0, Math.PI * 2, 0, 0.9), M.panel); d.rotation.x = -1; d.position.set(0, 2.2, 0); g.add(d);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2, 8), M.trim); p.position.y = 1; g.add(p); g.position.set(40, 5.9, -3); root.add(g); bakeStatic(g, root, true); }
  box(38, 2.4, -6.5, 42, 3.3, -5.5, M.dark); crate(42.5, 0.5, 1.1, 2.4);
  tank(30, -16, 2, 4, M.panel, 2.4); tank(34.5, -18.5, 1.6, 3.6, M.panel, 2.4); container(40, 10, 0, M.contR, 2.4); container(31, 12.5, 1, M.contB, 2.4);
  // sneeuwrotsen en dennen
  const rock = (x, z, w, d, h, y = 0) => box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, M.snow, { surf: 'dust' });
  for (const r of [[-28, -12, 3, 2, 1.4], [-27, 12, 2.4, 3, 1.2], [-12, -6, 2, 2, 1.1], [-12, 18, 3, 2, 1.5], [12, -6, 2, 3, 1.3], [12, 8, 2.6, 2, 1.2], [14, -22, 3, 2, 1.6],
    [0, -14, 2, 1.5, 1.0, -2.4], [1, 16, 1.5, 2, 1.0, -2.4], [-1.5, 8, 1.2, 1.2, 0.9, -2.4], [23, -7, 2, 2, 1.2], [23, 6, 1.8, 2.2, 1.3], [-34, -14, 2, 2, 1.4], [-32, 4, 2.2, 1.6, 1.2],
    [-24, -4, 1.6, 2.4, 1.3], [16, 2, 2, 1.6, 1.1], [-14, -14, 2.2, 1.6, 1.2], [30, -4, 2, 2, 1.2, 2.4], [-2, 26, 2, 1.5, 1.1, -2.4], [16, -12, 1.8, 1.8, 1.2]]) rock(...r);
  for (const [x, z, y] of [[-40, 14, 0], [-30, -16, 0], [-12, 27, 0], [16, -27, 0], [5.5, 27.5, 0], [44, 14, 2.4], [-44, -15, 0], [-24, 16, 0], [18, 14, 0], [44, -19, 2.4]]) pine(x, z, 1.1, y);
  W.bounds = { x0: -46, x1: 46, z0: -30, z1: 30 };
  W.spawns = {
    0: [[-43, -6], [-43, 0], [-43, 5], [-40, -4], [-40, 2], [-38, -1], [-38, 4]].map(([x, z]) => ({ x, z, y: 0 })),
    1: [[30, 4], [32, 9], [38, 6], [42, 6], [44, 4], [40, -3], [34, -11]].map(([x, z]) => ({ x, z, y: 2.4 })),
    mid: [[-28, 0, 0], [-14, -24, 0], [13, 24, 0], [0, -20, -2.4], [0, 20, -2.4], [-12, 12, 0], [12, -10, 0], [23, -12, 0], [-30, 14, 0]].map(([x, z, y]) => ({ x, z, y })),
  };
  W.hotspots = [[-28, 0, 0], [-24, -14, 0], [-24, 13, 0], [-13, -24, 0], [-13, -24, 3.8], [-16, 8, 4.8], [-12, 0, 0], [0, -20, -2.4], [0, 20, -2.4], [0, 0, 0], [0, -8, -2.4], [12, -10, 0], [12, 12, 0],
    [13, 24, 0], [15, -20, 0], [23, -8, 0], [21, 6, 0], [30, -10, 2.4], [32, 4, 2.4], [40, -3, 2.4], [-14, -29, 0], [0, -19, 0], [0, 21.7, 0], [-7, -10, 0], [7, 10, 0]];
  W.points = { hp: [[0, 0, 0, 5], [-13, -24, 0, 4], [13, 24, 0, 4], [0, -18, -2.4, 4.5], [23, 0, 0, 5]], sites: { A: [13, 24, 0], B: [30, -11, 2.4] } };
}


// ---------------- de map: Medina (ommuurd stadje: steegjes, daken, een plein en een tunnel eronder) ----------------
// Puntsymmetrisch: één helft wordt gebouwd en daarna 180° gedraaid nog een keer gebouwd (eerlijk voor beide teams).
function rotKit(K, root) {
  const f = d => d[0] + (d[1] === '+' ? '-' : '+'), rr = r => [-r[2], -r[3], -r[0], -r[1]];
  return { ...K, rot: true,
    box: (x0, y0, z0, x1, y1, z1, m, o) => K.box(-x1, y0, -z1, -x0, y1, -z0, m, o),
    floor: (x0, z0, x1, z1, y, m, o) => K.floor(-x1, -z1, -x0, -z0, y, m, o),
    wall: (ax, az, bx, bz, y0, y1, th, m, ops = [], fr) => K.wall(-bx, -bz, -ax, -az, y0, y1, th, m, ops.map(o => [-o[0], ...o.slice(1)]), fr),
    stairs: (x0, z0, x1, z1, yb, yt, d, m) => K.stairs(-x1, -z1, -x0, -z0, yb, yt, f(d), m),
    rail: (x0, z0, x1, z1, y) => K.rail(-x1, -z1, -x0, -z0, y),
    crate: (x, z, s, y) => K.crate(-x, -z, s, y),
    strip: (x0, y0, z0, x1, y1, z1, m) => K.strip(-x1, y0, -z1, -x0, y1, -z0, m),
    tree: (x, z, s) => K.tree(-x, -z, s),
    barrel: (x, z, y) => K.barrel(-x, -z, y),
    ladder: (x, z, y0, y1, n, top) => K.ladder(-x, -z, y0, y1, f(n), [-top[0], -top[1]]),
    zip: (ax, ay, az, bx, by, bz) => K.zip(-ax, ay, -az, -bx, by, -bz),
    light: (x, y, z, c, i, d) => K.light(-x, y, -z, c, i, d),
    slab: (r, y, m, holes = [], th, under) => K.slab(rr(r), y, m, holes.map(rr), th, under),
    put: (o, x, y, z, ry = 0) => K.put(o, -x, y, -z, ry + Math.PI),
    rect: r => rr(r), pt: (x, z) => [-x, -z],
  };
}
function buildMedina(W, root, K) {
  const { M } = K, T = 3.2, TY = -3.2, P = 7.4;
  const deco = new THREE.Group(); root.add(deco);
  K.put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; deco.add(o); return o; };
  K.rect = r => r; K.pt = (x, z) => [x, z];
  const RK = rotKit(K, root);
  const ST = { surf: 'concrete' }, WD = { surf: 'wood' };
  // gaten in de straat: kelder van het badhuis (2x) en de twee trappen op het plein
  const holeC = [-21, 2.8, -18, 8.4], holeP = [-5.5, 1, -3, 6.6];
  const holes = [holeC, RK.rect(holeC), holeP, RK.rect(holeP)];
  // ---- buitenmuur en straten ----
  const REG = [[-24, -22, 24, 22], [-34, -13, -24, 9], [24, -9, 34, 13], [-14, -28, 6, -22], [-6, 22, 14, 28]];
  const segs = []; K.perimeter(REG, e => { segs.push(e); return { h: P + 4.4, y0: -4.4, mat: M.stone, th: 0.8 }; });
  for (const q of K.subtract([-24, -22, 24, 22], holes)) K.floor(q[0], q[1], q[2], q[3], 0, M.stone, { th: 0.4, surf: 'concrete' });
  // kantelen op de stadsmuur (alleen sier)
  for (const e of segs) { const n0 = e.out > 0 ? e.line : e.line - 0.8, n1 = n0 + 0.8;
    for (let s = e.a + 0.5; s < e.b - 0.6; s += 2.2) { if (e.o === 'h') K.strip(s, P, n0, s + 1.1, P + 0.7, n1, M.stone); else K.strip(n0, P, s, n1, P + 0.7, s + 1.1, M.stone); } }
  // ---- het plein: fontein in het midden (blokkeert de lange zichtlijn van poort tot poort) ----
  const pz = [-7, -7, 7, 7];
  for (const q of K.subtract(pz, [holeP, RK.rect(holeP)])) K.box(q[0], 0, q[1], q[2], 0.02, q[3], M.sand, { col: false });
  K.box(-2.4, 0, -2.4, 2.4, 0.7, -2.05, M.stone, ST); K.box(-2.4, 0, 2.05, 2.4, 0.7, 2.4, M.stone, ST); K.box(-2.4, 0, -2.05, -2.05, 0.7, 2.05, M.stone, ST); K.box(2.05, 0, -2.05, 2.4, 0.7, 2.05, M.stone, ST);
  K.box(-2.05, 0.3, -2.05, 2.05, 0.5, 2.05, M.water, { col: false });
  K.box(-1.1, 0, -1.1, 1.1, 2.4, 1.1, M.tile); K.box(-1.5, 2.4, -1.5, 1.5, 2.7, 1.5, M.stone, ST); K.box(-0.5, 2.7, -0.5, 0.5, 3.4, 0.5, M.tile, { col: false });
  for (const [x, z] of [[-2.25, -2.25], [2.25, -2.25], [-2.25, 2.25], [2.25, 2.25]]) K.box(x - 0.25, 0.7, z - 0.25, x + 0.25, 1.0, z + 0.25, M.tile, { col: false });
  // ---- de kelder onder het plein (zaal met pilaren) ----
  K.floor(-7, -7, 7, 7, TY, M.stone, { th: 0.6, surf: 'concrete' });
  K.box(-7.4, TY - 0.6, -7.4, 7.4, -0.4, -7, M.stone, ST); K.box(-7.4, TY - 0.6, 7, 7.4, -0.4, 7.4, M.stone, ST);
  K.box(-7.4, TY - 0.6, -7, -7, -0.4, -1.5, M.stone, ST); K.box(-7.4, TY - 0.6, 1.5, -7, -0.4, 7, M.stone, ST);
  K.box(7, TY - 0.6, -7, 7.4, -0.4, -1.5, M.stone, ST); K.box(7, TY - 0.6, 1.5, 7.4, -0.4, 7, M.stone, ST);
  for (const [x, z] of [[0, 0], [-3.5, -3.5], [3.5, 3.5]]) K.box(x - 0.45, TY, z - 0.45, x + 0.45, -0.4, z + 0.45, M.sand, ST);
  K.box(-7, TY, -7, 7, TY + 0.02, 7, M.dark, { col: false });
  K.light(0, -1.3, 0, '#ffc98a', 9, 15);
  // ---- de helft die twee keer gebouwd wordt ----
  const half = (Q, east) => {
    const { box, floor, wall, stairs, rail, crate, strip, slab, tree, barrel, ladder, put } = Q;
    const over = (x0, z0, x1, z1, m) => box(x0, 0, z0, x1, 0.025, z1, m, { col: false });
    const table = (x, z, w = 1.6, d = 0.9) => box(x - w / 2, 0, z - d / 2, x + w / 2, 0.78, z + d / 2, M.wood, WD);
    const lamp = (x, y, z) => box(x - 0.15, y, z - 0.15, x + 0.15, y + 0.3, z + 0.15, M.warm, { col: false });
    const cloth = (x0, z0, x1, z1, y, m) => box(x0, y, z0, x1, y + 0.05, z1, m, { col: false });
    const stall = (x, z, alongX, m) => { const w = alongX ? 2.4 : 1, d = alongX ? 1 : 2.4; box(x - w / 2, 0, z - d / 2, x + w / 2, 0.95, z + d / 2, M.wood, WD);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + sx * w / 2 - 0.05 * sx - 0.04, 0.95, z + sz * d / 2 - 0.05 * sz - 0.04, x + sx * w / 2 - 0.05 * sx + 0.04, 2.3, z + sz * d / 2 - 0.05 * sz + 0.04, M.wood, { col: false });
      cloth(x - w / 2 - 0.2, z - d / 2 - 0.2, x + w / 2 + 0.2, z + d / 2 + 0.2, 2.3, m); box(x - w / 2 + 0.2, 0.95, z - d / 2 + 0.15, x + w / 2 - 0.2, 1.2, z + d / 2 - 0.15, east ? M.orange : M.leaf, { col: false }); };
    const dome = (x, z, r, y = T) => { const g = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.sand); put(g, x, y, z); const k = r * 0.62; box(x - k, y, z - k, x + k, y + r * 0.78, z + k, null, { surf: 'plaster' }); box(x - 0.08, y + r - 0.05, z - 0.08, x + 0.08, y + r + 0.5, z + 0.08, M.tile, { col: false }); };
    // poortplein (spawn) en de stadsmuur met poorten
    floor(-34, -13, -24, 9, 0, M.sandG, { th: 1 });
    wall(-24.3, -13, -24.3, 9, 0, P, 0.6, M.stone, [[-11.5, 2.2, 0, 2.6], [0, 4, 0, 4.4], [5.7, 2.2, 0, 2.5]]);
    strip(-24.75, 4.4, -2.3, -23.85, 4.8, 2.3, M.tile); strip(-24.75, 2.6, -12.8, -23.85, 2.85, -10.2, M.tile);
    for (const [x, z] of [[-32.6, -11.6], [-32.6, 7.6], [-25.6, 8.2]]) tree(x, z, 1.05);
    box(-30.2, 0, -5.6, -27.8, 1.0, -4.4, M.wood, WD); box(-30.4, 0, -5.8, -30.2, 0.6, -4.2, M.dark, { col: false }); crate(-26.2, 7.6); crate(-33, -2, 1.1); barrel(-33.2, 2.6);
    box(-29.5, 0, 5.2, -28.3, 0.9, 6.4, M.stone, ST); box(-29.3, 0.6, 5.4, -28.5, 0.75, 6.2, M.water, { col: false });
    // --- B1: noordhuis met dakterras ---
    wall(-24, -13, -14, -13, 0, T + 1, 0.4, M.sand, [[-17, 1.8, 0, 2.4], [-21.5, 1.6, 1, 2.2, 1], [-19.25, 1.6, T, T + 1.1]]);
    wall(-14, -22, -14, -13, 0, T + 1, 0.4, M.sand, [[-19, 1.8, 0, 2.4], [-15.5, 1.4, 1, 2.2, 1]]);
    slab([-24, -22, -14, -13], T, M.clay, [[-22, -22, -17.2, -20]], 0.3, M.wood);
    stairs(-22, -22, -17.2, -20, 0, T, 'x+', M.wood); rail(-22, -20, -17.9, -19.9, T); rail(-22.1, -22, -22, -20, T);
    over(-24, -22, -14, -13, M.wood); table(-19, -16.5); table(-15.6, -15.5, 0.9, 1.6); crate(-23, -14.2, 1.0);
    box(-16, T, -15.6, -14.8, T + 1.0, -14.4, M.clay); crate(-21, -14.5, 1.0, T);
    // brug van het noordhuis naar de herberg (over de noordsteeg)
    box(-20, T - 0.2, -13, -18.5, T, -10, M.wood, { floor: true, surf: 'wood' }); rail(-20.1, -13, -20, -10, T); rail(-18.5, -13, -18.4, -10, T);
    // --- B3: herberg, 2 verdiepingen ---
    wall(-24, -10, -10, -10, 0, 6.6, 0.4, M.sand, [[-21, 1.8, 0, 2.4], [-13, 1.8, 1, 2.2, 1], [-19.25, 1.8, T, T + 2.2], [-13, 1.4, 4.2, 5.6, 1]]);
    wall(-24, -2.5, -10, -2.5, 0, 6.6, 0.4, M.sand, [[-19, 1.8, 0, 2.4], [-12.2, 1.4, 1, 2.2, 1], [-13.7, 1.8, T, T + 2.2], [-21, 1.4, 4.2, 5.6, 1], [-17, 1.4, 4.2, 5.6, 1]]);
    wall(-10, -10, -10, -2.5, 0, 6.6, 0.4, M.sand, [[-6.25, 1.8, 0, 2.4], [-6, 1.4, 4.2, 5.6, 1]]);
    wall(-16, -10, -16, -2.5, 0, T, 0.2, M.sand, [[-6.5, 1.6, 0, 2.3]]);
    slab([-24, -10, -10, -2.5], T, M.wood, [[-24, -8.6, -22, -3.8]], 0.3, M.wood); box(-24.1, 6.4, -10.2, -9.8, 6.7, -2.3, M.clay);
    stairs(-24, -8.6, -22, -3.8, 0, T, 'z-', M.wood); rail(-22, -7.9, -21.9, -3.8, T); rail(-24, -3.8, -22, -3.7, T);
    over(-24, -10, -10, -2.5, M.wood); table(-19.5, -7.2); table(-13, -8, 0.9, 1.6); box(-15.6, 0, -4.4, -11.4, 1.05, -3.8, M.wood, WD); crate(-10.9, -9.1, 0.9);
    box(-21, T, -9.4, -19.4, T + 1.1, -8.6, M.wood, WD); box(-14, T, -6.6, -11.6, T + 0.8, -5.4, M.wood, WD); crate(-17.5, -3.4, 1.0, T); lamp(-18, T - 0.6, -6.2); lamp(-13, 2.6, -6.2);
    // --- de poortboog over de poortstraat, met een looppad erbovenop ---
    wall(-13.7, -2.5, -13.7, 2.5, 0, T, 1.4, M.stone, [[-1.2, 2.0, 0, 2.6]]);
    box(-14.4, T - 0.2, -2.5, -13.0, T, 2.5, M.clay, { floor: true }); box(-14.65, T, -2.5, -14.4, T + 0.9, 2.5, M.stone, ST); box(-13.0, T, -2.5, -12.75, T + 0.9, 2.5, M.stone, ST);
    strip(-14.45, 2.6, -2.5, -12.95, 2.75, 2.5, M.tile);
    // --- B2: smal huis met dakterras (ladder vanuit de middensteeg) ---
    wall(-7, -22, -1.25, -22, 0, T + 1, 0.4, M.clay, [[-5.5, 1.8, 0, 2.4]]);
    wall(-7, -22, -7, -10, 0, T + 1, 0.4, M.clay, [[-17, 1.8, 0, 2.4], [-12.5, 1.4, 1, 2.2, 1], [-20, 1.2, 1, 2.2, 1]]);
    wall(-1.25, -22, -1.25, -10, 0, T + 1, 0.4, M.clay, [[-14, 1.8, 0, 2.4], [-19, 1.2, T, T + 1.1]]);
    wall(-7, -10, -1.25, -10, 0, T + 1, 0.4, M.clay, [[-5.4, 1.8, 0, 2.4], [-2.9, 1.2, 1, 2.2, 1]]);
    wall(-7, -16, -1.25, -16, 0, T, 0.2, M.sand, [[-3.6, 1.8, 0, 2.3]]);
    slab([-7, -22, -1.25, -10], T, M.clay, [], 0.3, M.wood); ladder(-1.02, -19, 0, T, 'x+', [-2.1, -19]);
    over(-7, -22, -1.25, -10, M.wood); table(-5, -19.5); crate(-2.2, -11.2, 1.0); box(-6.6, 0, -14.8, -5.8, 1.9, -12.8, M.navy);
    box(-5.4, T, -13.4, -4.2, T + 1.0, -12.2, M.clay); crate(-2.4, -20.8, 0.9, T);
    // --- B4: badhuis met koepels; de kelder gaat hier naar beneden ---
    wall(-24, 2.5, -13, 2.5, 0, T + 1, 0.4, M.sand, [[-15.8, 1.8, 0, 2.4], [-22, 1.6, 1, 2.2, 1], [-13.7, 1.4, T, T + 1.1]]);
    wall(-13, 2.5, -13, 12, 0, T + 1, 0.4, M.sand, [[5.6, 1.8, 0, 2.4], [10.4, 1.8, 0, 2.4], [4.75, 4.5, T, T + 1.1]]);
    wall(-24, 12, -13, 12, 0, T + 1, 0.4, M.sand, [[-15, 1.6, 1, 2.2, 1], [-20.5, 7, T, T + 1.1]]);
    slab([-24, 2.5, -13, 12], T, M.clay, [], 0.3, M.wood);
    over(-24, 2.5, -21, 12, M.whiteTile); over(-18, 2.5, -13, 12, M.whiteTile); over(-21, 8.4, -18, 12, M.whiteTile);
    stairs(holeC[0], holeC[1], holeC[2], holeC[3], TY, 0, 'z+', M.stone);
    rail(-21.1, 2.8, -21, 7.6, 0); rail(-18, 2.8, -17.9, 7.6, 0);
    box(-17, 0, 9.4, -14, 0.5, 11.4, M.tile); box(-16.7, 0.35, 9.7, -14.3, 0.45, 11.1, M.water, { col: false });
    box(-23.9, 0, 9.6, -23.4, 0.45, 11.2, M.wood, WD);
    dome(-19.5, 6.4, 1.9); dome(-16, 10, 1.3); lamp(-19.5, 2.6, 10.5);
    // --- B6: café aan het plein (trap naar het dakterras) ---
    wall(-13, 2.5, -7, 2.5, 0, T + 1, 0.4, M.sand, []);
    wall(-7, 2.5, -7, 7, 0, T + 1, 0.4, M.sand, [[5.4, 1.8, 0, 2.4]]);
    wall(-13, 7, -7, 7, 0, T + 1, 0.4, M.sand, [[-10.4, 1.8, 0, 2.4], [-8.75, 1.5, T, T + 1.1], [-12.2, 1.2, T, T + 1.1]]);
    slab([-13, 2.5, -7, 7], T, M.clay, [], 0.3, M.wood); ladder(-12.2, 7.22, 0, T, 'z+', [-12.2, 5.8]);
    over(-13, 2.5, -7, 7, M.whiteTile); table(-11.5, 4.5, 0.9, 0.9); table(-9, 4, 0.9, 0.9); box(-8.4, 0, 2.9, -7.4, 1.05, 3.9, M.wood, WD);
    box(-11, T, 3.4, -9.8, T + 1.0, 4.6, M.clay);
    cloth(-12.8, 7.2, -11.2, 8.6, 2.5, east ? M.cloth2 : M.cloth);
    // brug van het café-dak naar het riad (over de zuidstraat)
    box(-9.5, T - 0.2, 7, -8, T, 10, M.wood, { floor: true, surf: 'wood' }); rail(-9.6, 7, -9.5, 10, T); rail(-8, 7, -7.9, 10, T);
    // --- B5: riad, 2 verdiepingen en een dak om uit te kijken ---
    wall(-10, 10, -1.25, 10, 0, 6.4 + 1, 0.4, M.clay, [[-5.5, 1.8, 0, 2.4], [-3, 1.4, 1, 2.2, 1], [-8.75, 1.8, T, T + 2.2], [-4.6, 1.3, 4.2, 5.6, 1], [-2.5, 1.0, 4.2, 5.6, 1]]);
    wall(-10, 10, -10, 19, 0, 6.4 + 1, 0.4, M.clay, [[16, 1.8, 0, 2.4], [13.5, 1.4, 4.2, 5.6, 1]]);
    wall(-1.25, 10, -1.25, 19, 0, 6.4 + 1, 0.4, M.clay, [[13, 1.8, 0, 2.4], [16.5, 1.3, 4.2, 5.6, 1]]);
    wall(-10, 19, -1.25, 19, 0, 6.4 + 1, 0.4, M.clay, [[-5.2, 1.4, 4.2, 5.6, 1]]);
    slab([-10, 10, -1.25, 19], T, M.wood, [[-8, 17, -3.2, 18.6]], 0.3, M.wood);
    slab([-10, 10, -1.25, 19], 6.4, M.clay, [[-9.8, 11.5, -8, 16.3]], 0.3, M.wood);
    stairs(-8, 17, -3.2, 18.6, 0, T, 'x+', M.wood); rail(-8, 16.9, -3.9, 17, T);
    stairs(-9.8, 11.5, -8, 16.3, T, 6.4, 'z+', M.wood); rail(-8, 11.5, -7.9, 15.6, 6.4);
    over(-10, 10, -1.25, 19, M.carpet); table(-4.5, 14.5); box(-3, 0, 11, -1.7, 1.1, 12.6, M.wood, WD); crate(-9.1, 11.2, 0.9);
    box(-5, T, 12.8, -3.4, T + 0.8, 15.2, M.wood, WD); crate(-2.2, 11.2, 1.0, T); lamp(-5.5, 2.6, 14); lamp(-5, 5.8, 14);
    box(-3.2, 6.4, 11.4, -1.9, 7.8, 12.7, M.navy); cloth(-7.5, 13, -4.5, 16, 8.4, east ? M.cloth : M.cloth2);
    for (const [x, z] of [[-7.5, 13], [-4.5, 13], [-7.5, 16], [-4.5, 16]]) box(x - 0.05, 6.4, z - 0.05, x + 0.05, 8.4, z + 0.05, M.wood, { col: false });
    // --- B7: pottenbakkerij met binnenplaats (ladder naar het dak) ---
    wall(-17, 12, -17, 22, 0, T + 1, 0.4, M.sand, [[17, 1.8, 0, 2.4], [14.2, 1.2, 1, 2.2, 1], [20, 1.2, 1, 2.2, 1], [13.4, 1.2, T, T + 1.1]]);
    wall(-13, 12, -13, 22, 0, 2.6, 0.4, M.sand, [[16.5, 2.2, 0, 2.6]]);
    slab([-24, 12, -17, 22], T, M.clay, [], 0.3, M.wood); ladder(-16.78, 13.4, 0, T, 'x+', [-18, 13.4]);
    over(-24, 12, -17, 22, M.wood); table(-20.5, 15); box(-23.6, 0, 18.6, -21.4, 1.1, 21.6, M.clay); box(-20, 0, 20.6, -18, 0.9, 21.6, M.wood, WD);
    box(-15.6, 0, 19.6, -14, 1.6, 21.2, M.clay); box(-15.4, 1.6, 19.8, -14.2, 1.9, 21.0, M.dark, { col: false });
    for (const [x, z] of [[-14, 13.3], [-15.2, 13.1]]) box(x - 0.35, 0, z - 0.35, x + 0.35, 0.8, z + 0.35, M.clay);
    barrel(-13.9, 14.6); crate(-21.5, 13.3, 1.0, T); box(-20.5, T, 19.5, -19.3, T + 1.0, 20.7, M.clay);
    // --- steegjes: dekking ---
    box(-12.8, 0, -12, -10.8, 1.1, -11, M.wood, WD); box(-13, 0, -12.2, -12.8, 0.7, -10.8, M.dark, { col: false }); barrel(-14.6, -12.4); crate(-9.3, -8.2, 1.0);
    box(-11.5, 0, -18.4, -9.5, 0.9, -16.6, M.stone, ST); box(-11.4, 0.9, -18.3, -9.6, 1.05, -16.7, M.leaf, { col: false }); tree(-12.6, -14.4, 1.0); tree(-8.2, -21, 0.95);
    crate(-21.5, 1.4, 1.1); crate(-20.4, 1.6, 0.8); stall(-10.5, 1.4, true, east ? M.cloth2 : M.cloth);
    stall(-3.4, -8.9, true, east ? M.cloth : M.cloth2); crate(-12.4, 9.4, 0.9); crate(-12.2, 20.8, 0.9); barrel(-11.2, 21.4); crate(-7.6, 20.9, 1.1);
    box(-5.4, 0, -3.6, -3.4, 0.5, -3.1, M.wood, WD); tree(-5.6, -5.6, 1.1);
    // --- trap van het plein naar de kelder ---
    stairs(holeP[0], holeP[1], holeP[2], holeP[3], TY, 0, 'z+', M.stone);
    rail(-5.6, 1, -5.5, 5.9, 0); rail(-3, 1, -2.9, 5.9, 0); rail(-5.5, 0.9, -3, 1, 0);
    // --- tunnel van de kelder naar het badhuis ---
    floor(-21, -1.5, -7, 1.5, TY, M.stone, { th: 0.6, surf: 'concrete' }); floor(-21, 1.5, -18, 2.8, TY, M.stone, { th: 0.6, surf: 'concrete' });
    box(-21.4, TY - 0.6, -1.9, -7, -0.4, -1.5, M.stone, ST); box(-18, TY - 0.6, 1.5, -7, -0.4, 1.9, M.stone, ST);
    box(-21.4, TY - 0.6, -1.9, -21, -0.4, 8.4, M.stone, ST); box(-18, TY - 0.6, 1.9, -17.6, -0.4, 8.4, M.stone, ST);
    for (const x of [-18.5, -13, -9]) lamp(x, -1.2, -1.5);
    box(-21, TY, -1.5, -7, TY + 0.02, 1.5, M.dark, { col: false });
    // --- noordtuin (zuidmarkt bij de gedraaide helft) met zuilengang ---
    floor(-14, -28, 6, -22, 0, M.sandG, { th: 1 });
    for (const x of [-12, -8, -4, 0, 4]) box(x - 0.3, 0, -26.3, x + 0.3, T, -25.7, M.sand);
    box(-14, T, -28, 6, T + 0.35, -25.6, M.clay); box(-14, T + 0.35, -25.8, 6, T + 0.55, -25.6, M.tile, { col: false });
    box(-3.8, 0, -25.4, -2.2, 1.0, -23.8, M.stone, ST); box(-3.6, 0.7, -25.2, -2.4, 0.85, -24, M.water, { col: false });
    if (!east) {
      for (const x of [-10, 2]) { box(x - 1.5, 0, -24.6, x + 1.5, 0.9, -23.6, M.stone, ST); box(x - 1.4, 0.9, -24.5, x + 1.4, 1.05, -23.7, M.leaf, { col: false }); }
      tree(-13, -22.8, 1.0); tree(5, -23, 1.0); box(-8.6, 0, -27.95, -6.6, 0.45, -27.55, M.wood, WD);
    } else {
      stall(-10, -24.1, true, M.cloth); stall(2, -24.1, true, M.cloth2); crate(-13, -23, 1.0); crate(5, -23.2, 1.1); box(-8.6, 0, -27.95, -6.6, 0.45, -27.55, M.wood, WD);
    }
  };
  half(K, false); half(RK, true);
  bakeStatic(deco, root, true);
  W.bounds = { x0: -34, x1: 34, z0: -28, z1: 28 };
  const sp0 = [[-31, -9], [-31, -4.5], [-31, 0], [-31, 4.5], [-27.5, -7], [-27.5, 2.5], [-28, -1.5]];
  const midA = [[-19, -17.5, 0], [-10.5, -14.5, 0], [-17, -11.5, 0], [-8.5, -5, 0], [-19.5, 10.5, 0], [-15, 17.5, 0], [-11.5, 13.5, 0], [-5.5, 20.6, 0], [-6, -24.8, 0], [-7, 13.5, 0], [-18, -5, T], [-10, 5.5, T]];
  W.spawns = { 0: sp0.map(([x, z]) => ({ x, z, y: 0 })), 1: sp0.map(([x, z]) => ({ x: -x, z: -z, y: 0 })),
    mid: [...midA, ...midA.map(([x, z, y]) => [-x, -z, y])].map(([x, z, y]) => ({ x, z, y })) };
  const hsA = [[-4.5, -4.5, 0], [-10.5, -15, 0], [-17, -11.5, 0], [-8.5, -6, 0], [-19, 0, 0], [-18, -5, 0], [-18, -5, T], [-19, -18, T], [-4, -16, T], [-21.5, 10, T], [-10, 5.5, T],
    [-7, 13, 0], [-7, 13, T], [-5, 15, 6.4], [-15, 17, 0], [-21.5, 17, 0], [-20, 16, T], [-11.5, 15, 0], [-6, 20.5, 0], [-6, -24.5, 0], [-10, -27, 0], [-14, 0, TY], [-4, -4.5, TY], [0, -16, 0], [-10, 8.5, 0]];
  W.hotspots = [...hsA, ...hsA.map(([x, z, y]) => [-x, -z, y])];
  W.points = { hp: [[-4.5, -4.5, 0, 4], [4.5, 4.5, 0, 4], [-10.5, -15.5, 0, 4], [10.5, 15.5, 0, 4], [-6, -25, 0, 4.5], [6, 25, 0, 4.5]],
    sites: { A: [15, -6, 0], B: [10.5, 15, 0] } };
  W.flood = { y: TY, top: -0.45, rects: [[-21, -1.5, -7, 1.5], [-21, 1.5, -18, 8.4], [-7, -7, 7, 7], [7, -1.5, 21, 1.5], [18, -8.4, 21, -1.5]],
    falls: [[-20.94, 0, Math.PI / 2, 3], [20.94, 0, Math.PI / 2, 3], [0, -6.94, 0, 4], [0, 6.94, 0, 4], [-12, -1.44, 0, 2], [12, 1.44, 0, 2]] };
}

// ---------------- de map: Station (straat, loopbrug, stationshal, perrons en sporen in een open bak) ----------------
// Spiegelsymmetrisch (x -> -x): elk team heeft precies dezelfde kant.
function mirKit(K) {
  const f = d => d[0] === 'x' ? (d[1] === '+' ? 'x-' : 'x+') : d, mr = r => [-r[2], r[1], -r[0], r[3]];
  return { ...K, mir: true,
    box: (x0, y0, z0, x1, y1, z1, m, o) => K.box(-x1, y0, z0, -x0, y1, z1, m, o),
    floor: (x0, z0, x1, z1, y, m, o) => K.floor(-x1, z0, -x0, z1, y, m, o),
    wall: (ax, az, bx, bz, y0, y1, th, m, ops = [], fr) => az === bz ? K.wall(-bx, az, -ax, bz, y0, y1, th, m, ops.map(o => [-o[0], ...o.slice(1)]), fr) : K.wall(-ax, az, -bx, bz, y0, y1, th, m, ops, fr),
    stairs: (x0, z0, x1, z1, yb, yt, d, m) => K.stairs(-x1, z0, -x0, z1, yb, yt, f(d), m),
    rail: (x0, z0, x1, z1, y) => K.rail(-x1, z0, -x0, z1, y),
    crate: (x, z, s, y) => K.crate(-x, z, s, y),
    strip: (x0, y0, z0, x1, y1, z1, m) => K.strip(-x1, y0, z0, -x0, y1, z1, m),
    tree: (x, z, s) => K.tree(-x, z, s),
    barrel: (x, z, y) => K.barrel(-x, z, y),
    ladder: (x, z, y0, y1, n, top) => K.ladder(-x, z, y0, y1, f(n), [-top[0], top[1]]),
    light: (x, y, z, c, i, d) => K.light(-x, y, z, c, i, d),
    slab: (r, y, m, holes = [], th, under) => K.slab(mr(r), y, m, holes.map(mr), th, under),
    car: (x, z, rot, col) => K.car(-x, z, rot, col),
    put: (o, x, y, z, ry = 0) => K.put(o, -x, y, z, -ry),
  };
}
function buildStation(W, root, K) {
  const { M } = K, PY = -3.6, TR = -4.8, FB = 3.6, H2 = 3.6, TOP = 7.5;
  const deco = new THREE.Group(); root.add(deco);
  K.put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; deco.add(o); return o; };
  const MK = mirKit(K), CO = { surf: 'concrete' }, WD = { surf: 'wood' };
  const busMat = new THREE.MeshStandardMaterial({ color: '#d9a21b', roughness: 0.4, metalness: 0.4 });
  // ---- buitenrand ----
  const REG = [[-28, -20, 28, 20], [-36, -10, -28, 10], [28, -10, 36, 10], [-4, -26, 4, -20], [-4, 20, 4, 26]];
  K.perimeter(REG, e => ({ h: TOP + 5.8, y0: -5.8, mat: (e.o === 'h' && Math.abs(e.line) >= 26) || (e.o === 'v' && Math.abs(e.line) === 4) ? M.dark : M.brick, th: 0.8 }));
  // ---- sporen in de bak ----
  K.floor(-4, -26, 4, 26, TR, M.dust, { th: 0.6 });
  for (const cx of [-2, 2]) { for (const s of [-0.75, 0.75]) K.strip(cx + s - 0.05, TR, -26, cx + s + 0.05, TR + 0.17, 26, M.rail); for (let z = -25.6; z < 26; z += 0.9) K.strip(cx - 1.1, TR, z - 0.12, cx + 1.1, TR + 0.07, z + 0.12, M.wood); }
  K.box(-4, -0.6, -20.8, 4, TOP, -20, M.brick); K.box(-4, -0.6, 20, 4, TOP, 20.8, M.brick);
  K.box(-4.8, -0.6, -26.8, 4.8, 0, -20, M.dark); K.box(-4.8, -0.6, 20, 4.8, 0, 26.8, M.dark);
  for (const z of [-20.9, 20.9]) K.strip(-4, -1.0, z - 0.05, 4, -0.6, z + 0.05, M.yellow);
  // ---- verkeersbrug (noord) ----
  K.floor(-10, -20, 10, -12, 0, M.asphalt, { th: 0.6 }); K.rail(-10, -12.1, 10, -12, 0);
  for (let x = -9; x <= 9; x += 3) K.strip(x - 0.8, 0.005, -16.08, x + 0.8, 0.02, -15.92, M.white);
  K.car(-4.6, -17.6, 0, '#c9c2b0'); K.car(5.2, -14.3, 0, '#335f3f');
  K.box(-1.2, 0, -19.6, 1.2, 0.9, -19.2, M.concrete, CO);
  // ---- loopbrug (boven het midden) ----
  K.floor(-16, -1.4, 16, 1.4, FB, M.floor, { th: 0.3 });
  K.box(-16, FB - 0.5, -1.45, 16, FB - 0.3, 1.45, M.trim, { col: false });
  // ---- stationshal (zuid), vloer over de bak met twee trappen naar de perrons ----
  const hW = [-10, 12.6, -8, 18];
  K.slab([-10, 12, 10, 20], 0, M.whiteTile, [hW, [8, 12.6, 10, 18]], 0.5, M.concrete);
  K.box(-14.2, 5, 11.8, 14.2, 5.4, 20, M.dark); K.box(-14.2, 4.95, 11.8, 14.2, 5.0, 20, M.plaster, { col: false });
  K.box(-1.5, 0, 15, 1.5, 2.4, 17.5, M.navy); K.box(-1.7, 2.4, 14.8, 1.7, 2.7, 17.7, M.trim, { col: false });
  { const s = signMesh('INFO', 2.2, 0.6, '#1b3a6b', '#ffffff'); K.put(s, 0, 2.0, 14.98); const s2 = signMesh('INFO', 2.2, 0.6, '#1b3a6b', '#ffffff'); K.put(s2, 0, 2.0, 17.52, Math.PI); }
  K.light(0, 4.2, 16, '#ffe4c0', 7, 16);
  // ---- de helft die gespiegeld wordt ----
  const half = (Q) => {
    const { box, floor, wall, stairs, rail, crate, strip, slab, tree, barrel, ladder, car, put } = Q;
    const lamp = (x, y, z) => box(x - 0.2, y, z - 0.2, x + 0.2, y + 0.15, z + 0.2, M.warm, { col: false });
    const bench = (x, z, alongZ) => box(x - (alongZ ? 0.3 : 1.1), 0, z - (alongZ ? 1.1 : 0.3), x + (alongZ ? 0.3 : 1.1), 0.5, z + (alongZ ? 1.1 : 0.3), M.wood, WD);
    // straten
    floor(-28, -20, -10, -12, 0, M.asphalt, { th: 0.5 }); floor(-28, -12, -10, 20, 0, M.concrete, { th: 0.5 }); floor(-36, -10, -28, 10, 0, M.asphalt, { th: 0.5 });
    for (let x = -26; x < -10; x += 4) strip(x, 0.005, -16.08, x + 2, 0.02, -15.92, M.white);
    strip(-10.4, 0.005, -12, -10.1, 0.02, 12, M.yellow);
    // keermuur van de bak, perron en oprit naar het spoor
    box(-11, -4.2, -20, -10, 0, 20, M.concrete, CO);
    floor(-10, -16.4, -4, 20, PY, M.concrete, { th: 1.6 }); stairs(-10, -20, -4, -16.4, TR, PY, 'z+', M.concrete);
    strip(-4.55, PY, -16.4, -4.3, PY + 0.02, 20, M.yellow);
    rail(-10.1, -12, -10, 2, 0); rail(-10.1, 3.2, -10, 12, 0);
    stairs(-10, 2, -8, 7.4, PY, 0, 'z-', M.concrete);
    stairs(hW[0], hW[1], hW[2], hW[3], PY, 0, 'z+', M.concrete);
    rail(-8, 12.6, -7.9, 17.3, 0); rail(-10.1, 12.6, -10, 17.3, 0); rail(-10, 12.5, -8, 12.6, 0);
    ladder(-3.98, 18.6, TR, PY, 'x+', [-5, 18.6]);
    // perron: zuilen, banken, automaten, lampen, bord
    for (const z of [-16, -8, 0, 8]) box(-7.3, PY, z - 0.3, -6.7, z === 0 ? FB - 0.3 : z === -16 ? -0.6 : PY + 3.4, z + 0.3, M.concrete, CO);
    for (const z of [-8, 8]) box(-7.5, PY + 3.4, z - 0.5, -6.5, PY + 3.6, z + 0.5, M.trim, { col: false });
    box(-9.9, PY, -4.5, -9.1, PY + 1.9, -3.7, M.navy); box(-9.9, PY, 10, -9.1, PY + 1.9, 10.8, M.red);
    for (const z of [-11.5, -0.5]) box(-9.9, PY, z - 1.1, -9.4, PY + 0.5, z + 1.1, M.wood, WD);
    for (const z of [-14, -4, 6, 16]) lamp(-9.9, -1.2, z);
    { const s = signMesh('BLOKFRONT CENTRAAL', 4.2, 0.6, '#1b3a6b', '#ffffff'); put(s, -9.98, -1.6, -2.5, Math.PI / 2); }
    // hotel (2 verdiepingen) aan de weg
    wall(-24, -12, -14, -12, 0, TOP, 0.4, M.brick, [[-15.5, 1.8, 0, 2.4], [-21.5, 1.4, 1, 2.2, 1], [-19, 1.4, 1, 2.2, 1], [-21.5, 1.4, 4.6, 6, 1], [-17, 1.4, 4.6, 6, 1]]);
    wall(-24, -4, -14, -4, 0, TOP, 0.4, M.brick, [[-21, 1.8, 0, 2.4], [-17.5, 1.4, 1, 2.2, 1], [-15, 1.8, H2, H2 + 2.2], [-20, 1.4, 4.6, 6, 1]]);
    wall(-14, -12, -14, -4, 0, TOP, 0.4, M.brick, [[-8, 1.8, 0, 2.4], [-10.5, 1.2, 4.6, 6, 1], [-6, 1.2, 4.6, 6, 1]]);
    wall(-24, -12, -24, -4, 0, TOP, 0.4, M.brick, [[-6, 1.8, 0, 2.4], [-9.5, 1.2, 4.6, 6, 1]]);
    slab([-24, -12, -14, -4], H2, M.wood, [[-23.8, -11.8, -18.4, -9.8]], 0.3, M.plaster); box(-24.2, 7.1, -12.2, -13.8, 7.5, -3.8, M.dark);
    stairs(-23.8, -11.8, -18.4, -9.8, 0, H2, 'x-', M.wood); rail(-22.8, -9.8, -18.4, -9.7, H2);
    box(-19.6, 0, -6.4, -16.6, 1.05, -5.6, M.wood, WD); box(-23.6, 0, -6, -22.8, 0.8, -4.4, M.navy); crate(-23.2, -8.5, 0.9);
    box(-22.4, H2, -8, -20.6, H2 + 0.55, -5.2, M.white); box(-17.8, H2, -8.4, -16.4, H2 + 0.55, -6, M.white); box(-17.4, H2, -11.6, -15.4, H2 + 1.0, -10.8, M.wood, WD);
    lamp(-19, 3.0, -8); lamp(-19, 6.6, -8);
    // verbinding hotel -> loopbrug, trap van de straat naar de loopbrug
    floor(-15.9, -4, -14.1, -1.4, FB, M.floor, { th: 0.3 }); rail(-16, -4, -15.9, -1.4, FB); rail(-14.1, -4, -14, -1.4, FB);
    stairs(-22, -1.4, -16, 1.4, 0, FB, 'x+', M.floor);
    rail(-14.1, -1.5, 0, -1.4, FB); rail(-16, 1.4, 0, 1.5, FB);
    box(-12.25, 0, -0.25, -11.75, FB - 0.3, 0.25, M.trim);
    // steeg naast het hotel
    box(-27.6, 0, -11.6, -26.4, 1.3, -9.6, M.contG); crate(-26.5, -5, 1.0); barrel(-27.4, -7.6);
    // weg: auto's en betonblokken
    car(-23.5, -17.4, 0, '#8a2b2b'); car(-15.5, -14.6, 0, '#2b4a7a'); box(-12.4, 0, -19.6, -11.6, 0.85, -18.4, M.concrete, CO);
    // plein: kiosk, bloemenstal, auto, info-zuil, bomen
    box(-26.6, 0, 4, -24, 2.6, 6.6, M.navy); box(-27, 2.6, 3.6, -23.6, 2.75, 7, M.red, { col: false });
    box(-14, 0, 7, -12, 2.2, 12, M.wood, WD); box(-14.3, 2.2, 6.7, -11.7, 2.3, 12.3, M.cloth2 || M.red, { col: false }); box(-14.2, 0.9, 7.2, -14, 1.3, 11.8, M.leaf, { col: false });
    car(-19, 8.6, 0, '#d8d2c2'); box(-13, 0, -3.6, -12.2, 2.6, -2.8, M.navy);
    tree(-27, -2, 1.0); tree(-20.5, 11, 0.95); bench(-25.6, 0.5, true); bench(-17, 4, false);
    // postkantoor met dakterras (ladder vanuit het steegje)
    wall(-28, 12, -18, 12, 0, H2 + 1, 0.4, M.plaster, [[-23, 1.8, 0, 2.4], [-26, 1.4, 1, 2.2, 1], [-20.2, 1.4, 1, 2.2, 1]]);
    wall(-18, 12, -18, 20, 0, H2 + 1, 0.4, M.plaster, [[16, 1.8, 0, 2.4], [18.6, 1.2, H2, H2 + 1.1]]);
    slab([-28, 12, -18, 20], H2, M.concrete, [], 0.3, M.plaster); ladder(-17.78, 18.6, 0, H2, 'x+', [-19, 18.6]);
    box(-27, 0, 16.4, -23, 1.05, 17.2, M.wood, WD); box(-27.6, 0, 19, -25, 1.9, 19.6, M.navy); crate(-20, 18.8, 1.0); box(-24, H2, 15, -22.6, H2 + 1.1, 16.4, M.dark);
    // steegje en hal (westkant)
    crate(-16, 13.4, 1.1); barrel(-14.7, 19.2);
    wall(-14, 12, 0, 12, 0, 5, 0.4, M.concrete, [[-12, 1.8, 0, 2.4], [-7, 3.2, 1, 3.6, 1], [-2.8, 3.2, 1, 3.6, 1]]);
    wall(-14, 12, -14, 20, 0, 5, 0.4, M.concrete, [[16, 1.8, 0, 2.4], [13.6, 1.2, 1, 2.4, 1]]);
    box(-14, 0, 12, -10, 0.02, 20, M.whiteTile, { col: false });
    for (const z of [18.4, 19.3]) box(-13.8, 0, z - 0.35, -13.2, 1.8, z + 0.35, M.navy);
    box(-6.2, 0, 13, -5.8, 1.0, 14.2, M.trim); box(-6.2, 0, 18.2, -5.8, 1.0, 19.4, M.trim); bench(-4.5, 19.2, false);
    { const s = signMesh('PERRON 1', 1.8, 0.45, '#1b3a6b', '#ffffff'); put(s, -9, 3.2, 12.25, 0); }
    // busstation (spawn)
    box(-35.6, 0.35, -9.7, -28.6, 3.1, -7.3, busMat); box(-35.4, 1.6, -9.75, -28.8, 2.5, -7.25, M.glass, { col: false });
    for (const x of [-34.5, -29.7]) box(x - 0.45, 0, -9.8, x + 0.45, 0.7, -7.2, M.dark, { col: false });
    box(-35.8, 0, 2, -35.5, 2.6, 8, M.glass); box(-35.9, 2.6, 1.8, -33.3, 2.7, 8.2, M.glass, { col: false }); for (const z of [2, 8]) box(-33.6, 0, z - 0.06, -33.48, 2.6, z + 0.06, M.trim, { col: false });
    bench(-35.1, 5, true); crate(-29, 8.8, 1.0);
  };
  half(K); half(MK);
  bakeStatic(deco, root, true);
  W.bounds = { x0: -36, x1: 36, z0: -26, z1: 26 };
  const sp0 = [[-31, -5], [-31, -1.5], [-31, 2], [-31, 5.5], [-29, -3.5], [-29, 0.5], [-29, 4]];
  const midA = [[-19, -8, 0], [-19, -7, H2], [-21, -15, 0], [-25.5, -7, 0], [-21, 5, 0], [-23, 15, 0], [-16, 16, 0], [-11.5, 15.5, 0], [-6.5, -11, PY], [-6, 10, PY], [-12, -6, 0], [-21, 17, H2]];
  W.spawns = { 0: sp0.map(([x, z]) => ({ x, z, y: 0 })), 1: sp0.map(([x, z]) => ({ x: -x, z, y: 0 })), mid: [...midA, ...midA.map(([x, z, y]) => [-x, z, y])].map(([x, z, y]) => ({ x, z, y })) };
  const hsA = [[-26, -16, 0], [-15, -17.5, 0], [-5, -15.5, 0], [-19, -7, 0], [-19, -7, H2], [-26, -8, 0], [-20, 4, 0], [-25, 9, 0], [-12, -8, 0], [-12, 5, 0], [-10, 0, FB], [-3, 0, FB], [-6.5, -11, PY],
    [-6, 4, PY], [-6.5, 16, PY], [-2, -8, TR], [-2, 12, TR], [-23, 15.5, 0], [-22, 18, H2], [-16, 16, 0], [-11.5, 16, 0], [-4, 14, 0], [-8, -18.5, TR + 0.4]];
  W.hotspots = [...hsA, ...hsA.map(([x, z, y]) => [-x, z, y])];
  W.points = { hp: [[0, -16, 0, 5], [-20, 5, 0, 4.5], [20, 5, 0, 4.5], [-6.5, -6, PY, 4], [6.5, -6, PY, 4], [-5, 16, 0, 4], [5, 16, 0, 4]], sites: { A: [19, -8, 0], B: [5, 14.5, 0] } };
  W.train = { tracks: [-2, 2], y: TR, z: 46 };
}

// ---------------- oefenterrein (schietbaan) ----------------
// tekstbord als vlak (voor afstanden en uitleg)
export function signMesh(text, w = 1.6, h = 0.6, bg = '#1d2836', fg = '#ffd166') {
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(4, 4, c.width - 8, c.height - 8);
  g.fillStyle = fg; g.font = `900 ${Math.round(c.height * 0.55)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
}
function buildRange(W, root, K) {
  const { M, box, floor, wall, rail, crate, strip, light } = K;
  // grond: beton bij de schietlijn, zand op de baan
  floor(-24, -86, 26, -1, 0, M.dust, { th: 1 }); floor(-24, -1, 26, 12, 0, M.concrete, { th: 1 });
  // buitenmuren en de kogelvanger achteraan
  wall(-24, 12, 26, 12, 0, 5, 0.6, M.concrete); wall(-24, -86, -24, 12, 0, 5, 0.6, M.concrete); wall(26, -86, 26, 12, 0, 5, 0.6, M.concrete);
  box(-24, 0, -90, 26, 9, -86, M.dust, { surf: 'dust' }); box(-24, 0, -86, 26, 3, -83, M.dust, { surf: 'dust' });
  // overkapping boven de schietlijn
  box(-24, 4.2, -1.2, 26, 4.5, 12, M.dark, { col: false }); for (const x of [-18, -6, 6, 18]) box(x - 0.2, 0, 11.4, x + 0.2, 4.2, 11.8, M.dark);
  for (const x of [-20, -10, 0, 10, 20]) { strip(x - 1.4, 4.12, 3, x + 1.4, 4.2, 3.3, M.cyan); }
  light(-10, 3.6, 4, '#eaf4ff', 8, 16); light(10, 3.6, 4, '#eaf4ff', 8, 16);
  // schietlijn: lage toonbank met openingen om de baan op te lopen
  for (const [x0, x1] of [[-23.4, -16.8], [-15.2, -9.8], [-8.2, -2.8], [-1.2, 4.2], [5.8, 12.8], [14.4, 25.4]]) { box(x0, 0, -0.35, x1, 1.0, 0.35, M.wood); box(x0, 1.0, -0.42, x1, 1.06, 0.42, M.trim, { col: false }); }
  // banen: gele lijnen op afstand, en een bord per afstand
  for (const d of [10, 25, 50, 75]) { strip(-23.5, 0.01, -d - 0.12, 25.5, 0.03, -d + 0.12, M.yellow); }
  for (const x of [-21, -9, 3]) strip(x - 0.06, 0.01, -84, x + 0.06, 0.02, -1, M.trim);
  for (const [d, x] of [[10, -23.2], [25, -23.2], [50, -23.2], [75, -23.2]]) { box(x - 0.1, 0, -d - 0.1, x + 0.1, 2.6, -d + 0.1, M.dark, { col: false }); const s = signMesh(d + ' m', 1.6, 0.6); s.position.set(x + 0.85, 2.3, -d); root.add(s); }
  // bewegende-doelenbaan (rechts) met rails
  for (const d of [15, 35]) { box(5, 0, -d - 1.4, 25, 0.12, -d - 1.1, M.trim, { col: false }); }
  // dekking om rond te bewegen: kratten en een lage muur halverwege
  crate(-15, -32); crate(-3, -40, 1.1); crate(12, -55); box(-12, 0, -62, -6, 1.1, -61.4, M.concrete); box(6, 0, -24, 9, 1.1, -23.4, M.concrete);
  // wapenrek (links achter de schietlijn) en de schildknop (rechts)
  box(-10.6, 0, 7.4, -5.4, 0.9, 8.4, M.wood); box(-10.6, 0.9, 8.2, -5.4, 2.4, 8.4, M.dark); for (let i = 0; i < 6; i++) box(-10.3 + i * 0.95, 1.2, 8.05, -10.1 + i * 0.95, 2.2, 8.2, M.trim, { col: false });
  { const s = signMesh('WAPENREK', 2.4, 0.5, '#1d2836', '#ffd166'); s.position.set(-8, 2.75, 8.18); s.rotation.y = Math.PI; root.add(s); const s2 = signMesh('WAPENREK', 2.4, 0.5); s2.position.set(-8, 2.75, 8.42); root.add(s2); }
  box(4.4, 0, 7.6, 5.6, 1.1, 8.4, M.navy); box(4.6, 1.1, 7.8, 5.4, 1.16, 8.2, M.cyan, { col: false });
  W.range = { rack: new V3(-8, 0, 7.2), shieldBtn: new V3(5, 0, 7.2) };
  W.bounds = { x0: -24, x1: 26, z0: -86, z1: 12 };
  W.spawns = { 0: [{ x: -2, z: 5 }, { x: 0, z: 6 }, { x: 2, z: 5 }], 1: [{ x: 0, z: -80 }], mid: [{ x: 0, z: 5 }] };
  W.hotspots = [[0, 5, 0], [-10, -20, 0], [10, -20, 0], [0, -50, 0]];
  W.points = { hp: [[0, -20, 0, 5]], sites: { A: [-10, -40, 0], B: [10, -40, 0] } };
}

// ---------------- lijst met maps ----------------
export const MAPS = {
  nexus: { name: 'Nexus', desc: 'Sci-fi basis: reactorhal, tunnel, lab en radarterrein', build: buildNexus,
    theme: { sky: ['#1b1f3d', '#7a4a6a', '#e89a6a'], night: 1, sun: [-30, 26, -38], sunCol: '#ffc89a', sunI: 2.4, hemi: ['#b9c8f0', '#4a342c', 0.85], fog: ['#8a5a5e', 45, 190], ground: 'dust', gy: -0.45, deco: 'hills', decoCol: '#6a3f35', env: 0.45 } },
  haven: { name: 'Haven', desc: 'Containerhaven met loods, kantoor en een vrachtschip', build: buildHaven,
    theme: { sky: ['#2f5f9a', '#86b2d8', '#e9e1d2'], night: 0, sun: [30, 42, -25], sunCol: '#fff1dc', sunI: 2.8, hemi: ['#cfe3ff', '#5a6066', 1.0], fog: ['#b8c9d8', 60, 230], ground: 'water', gy: -1.2, deco: 'city', decoCol: '#56616d', env: 0.5 } },
  kantoor: { name: 'Kantoor', desc: 'L-vormig kantoor met 2 verdiepingen, balkon en binnenplaats', build: buildKantoor,
    theme: { sky: ['#3e4f66', '#8794a8', '#d6cfc4'], night: 0, sun: [-22, 46, 28], sunCol: '#ffe9cc', sunI: 2.3, hemi: ['#d0dcef', '#55504a', 1.05], fog: ['#a7adb5', 55, 210], ground: 'asphalt', gy: -0.45, deco: 'city', decoCol: '#6b7380', env: 0.55 } },
  sneeuw: { name: 'Sneeuwbasis', desc: 'Bevroren rivier, bunker, uitkijktoren en een heuvel', build: buildSneeuw,
    theme: { sky: ['#5f7fa8', '#b3c6dc', '#eef3f8'], night: 0, sun: [35, 30, -30], sunCol: '#fff6ea', sunI: 2.2, hemi: ['#e3eeff', '#8a95a3', 1.1], fog: ['#dbe5ef', 38, 170], ground: 'snow', gy: -3.2, deco: 'hills', decoCol: '#e6edf4', env: 0.6 } },
  medina: { name: 'Medina', desc: 'Ommuurd stadje: steegjes, daken, een plein en een tunnel eronder', build: buildMedina,
    theme: { sky: ['#3a6fb0', '#98c0e4', '#f2dfbf'], night: 0, sun: [32, 40, 16], sunCol: '#ffe0b0', sunI: 2.9, hemi: ['#ffeacc', '#8a6a4a', 1.0], fog: ['#e6d2b2', 60, 220], ground: 'sand', gy: -4.3, deco: 'hills', decoCol: '#b48c5c', env: 0.55 } },
  station: { name: 'Station', desc: 'Stationsplein, loopbrug, hal en perrons langs het spoor', build: buildStation,
    theme: { sky: ['#2f4370', '#9a8fa6', '#f3bf8a'], night: 0, sun: [42, 22, -18], sunCol: '#ffc583', sunI: 2.5, hemi: ['#cdd6ee', '#4d4238', 0.95], fog: ['#b9a89a', 55, 210], ground: 'asphalt', gy: -5.7, deco: 'city', decoCol: '#5d6470', env: 0.5 } },
  range: { name: 'Oefenterrein', desc: 'Schietbaan met doelen op 10, 25, 50 en 75 meter', build: buildRange, hidden: true,
    theme: { sky: ['#3d6ea8', '#93b8db', '#e8e4da'], night: 0, sun: [-25, 45, 20], sunCol: '#fff1dc', sunI: 2.6, hemi: ['#d6e6ff', '#6a6256', 1.05], fog: ['#c8d4de', 90, 260], ground: 'dust', gy: -0.45, deco: 'hills', decoCol: '#7d6a55', env: 0.5 } },
};
export function buildMap(key, root) {
  const def = MAPS[key] || MAPS.nexus, W = new World(), K = mapKit(W, root);
  def.build(W, root, K); W.finalize(root);
  W.mapKey = MAPS[key] ? key : 'nexus'; W.name = def.name; W.theme = def.theme;
  const b = W.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  for (const t of [0, 1, 'mid']) for (const s of W.spawns[t]) { s.y = s.y || 0; s.yaw = Math.atan2(-(cx - s.x), -(cz - s.z)); }
  W.hotspots = W.hotspots.map(([x, z, y]) => new V3(x, y, z));
  const avg = l => l.reduce((a, s) => a.add(new V3(s.x, s.y, s.z)), new V3()).divideScalar(l.length);
  W.base = [avg(W.spawns[0]), avg(W.spawns[1])];
  // 0 = bij basis team 0, 1 = bij basis team 1
  const ax = W.base[1].clone().sub(W.base[0]).setY(0), L2 = ax.lengthSq();
  W.prog = p => clamp(((p.x - W.base[0].x) * ax.x + (p.z - W.base[0].z) * ax.z) / L2, -0.2, 1.2);
  buildNav(W); addLinks(W);
  // grootte van elk los stuk looprooster: kleine eilandjes (een richel, een fonteinbak) niet als doel kiezen
  { const seen = new Uint8Array(W.nav.length); for (const n0 of W.nav) { if (seen[n0.i]) continue; const comp = [n0]; seen[n0.i] = 1;
      for (let k = 0; k < comp.length; k++) for (const [m] of comp[k].nb) if (!seen[m.i]) { seen[m.i] = 1; comp.push(m); }
      for (const n of comp) n.csz = comp.length; } }
  return W;
}
// ladders en ziplines als extra verbindingen in het looprooster (voor bots)
function addLinks(W) {
  W.linkFails = [];
  const len = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += pts[i].distanceTo(pts[i - 1]); return l; };
  const link = (a, b, pts, speed, kind) => { a.links = a.links || new Map(); a.links.set(b, { pts, speed, kind }); const c = len(pts) / speed * 4.3 + 1.5; a.nb = a.nb.filter(e => e[0] !== b); a.nb.push([b, c]); };
  const node = (p, tol) => { const n = W.nearestNode(p); return n && Math.abs(n.y - p.y) < tol && Math.hypot(n.x - p.x, n.z - p.z) < 1.6 ? n : null; };
  for (const L of W.ladders) {
    const foot = new V3(L.x + L.nx * 0.45, L.y0, L.z + L.nz * 0.45), a = node(foot, 0.5), b = node(L.top, 0.5);
    if (!a || !b) { W.linkFails.push('ladder ' + L.x + ',' + L.z); continue; }
    const up = [new V3(a.x, a.y, a.z), foot.clone(), new V3(foot.x, L.y1 + 0.05, foot.z), L.top.clone(), new V3(b.x, b.y, b.z)];
    link(a, b, up, 3.2, 'ladder'); link(b, a, up.slice().reverse(), 3.8, 'ladder');
  }
  for (const Z of W.zips) {
    const A = Z.a.clone(), B = Z.b.clone(); A.y -= 2.05; B.y -= 2.05;
    const ga = W.groundAt(A.x, A.z, 0.2, A.y + 0.4), gb = W.groundAt(B.x, B.z, 0.2, B.y + 0.4);
    const a = node(new V3(A.x, ga, A.z), 0.6), b = node(new V3(B.x, gb, B.z), 0.6);
    if (!a || !b) { W.linkFails.push('zip ' + Z.a.x + ',' + Z.a.z); continue; }
    Z.ga = ga; Z.gb = gb;
    link(a, b, [new V3(a.x, a.y, a.z), new V3(A.x, ga, A.z), A.clone(), B.clone(), new V3(B.x, gb, B.z)], 9, 'zip');
    link(b, a, [new V3(b.x, b.y, b.z), new V3(B.x, gb, B.z), B.clone(), A.clone(), new V3(A.x, ga, A.z)], 9, 'zip');
  }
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
    let best = null, bd = 1e9, fr = 9; const ix = Math.floor(p.x), iz = Math.floor(p.z);
    // ook nog één ring verder kijken: een knoop op een andere verdieping recht boven je mag niet winnen van een naast je
    for (let r = 0; r < 4 && r <= fr + 1; r++) { for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      for (let d = -16; d <= 16; d++) { const n = byKey.get((ix + dx) + ',' + (iz + dz) + ',' + (Math.round(p.y * 4) + d)); if (!n) continue;
        const dd = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3 + (n.csz < 60 ? 40 : 0); if (dd < bd) { bd = dd; best = n; } }
    } if (best && fr === 9) fr = r; }
    return best;
  };
  const gS = new Float32Array(nodes.length), came = new Int32Array(nodes.length), stamp = new Uint32Array(nodes.length), closed = new Uint32Array(nodes.length); let st = 0;
  W.path = (from, to) => {
    const a = W.nearestNode(from), z = W.nearestNode(to); if (!a || !z) return null; st++;
    const heap = []; const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { const L = k * 2 + 1, Rr = L + 1; let m = k; if (L < heap.length && heap[L][0] < heap[m][0]) m = L; if (Rr < heap.length && heap[Rr][0] < heap[m][0]) m = Rr; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return t; };
    stamp[a.i] = st; gS[a.i] = 0; came[a.i] = -1; push(a.i, 0); let found = false, n = 0;
    while (heap.length && n < 6000) { const [, c] = pop(); if (closed[c] === st) continue; closed[c] = st; n++; if (c === z.i) { found = true; break; }
      const N = nodes[c]; for (const [m, cost] of N.nb) { if (closed[m.i] === st) continue; const g = gS[c] + cost + (m.danger || 0) + (m.wall ? 600 : 0); if (stamp[m.i] !== st || g < gS[m.i]) { stamp[m.i] = st; gS[m.i] = g; came[m.i] = c; push(m.i, g + Math.hypot(m.x - z.x, m.z - z.z) + Math.abs(m.y - z.y)); } } }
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
export function buildSky(root, T) {
  const sd = new V3(...T.sun).normalize();
  const skyM = G.skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(T.sky[0]) }, mid: { value: new THREE.Color(T.sky[1]) }, hor: { value: new THREE.Color(T.sky[2]) }, sun: { value: sd }, night: { value: T.night }, sunC: { value: new THREE.Color(T.sunCol) } },
    vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,mid,hor,sun,sunC;uniform float night;varying vec3 vP;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){vec3 d=normalize(vP-cameraPosition);float y=d.y;
      vec3 c=y>0.?mix(mix(hor,mid,smoothstep(0.,.18,y)),top,smoothstep(.15,.7,y)):mix(hor,hor*.45,min(1.,-y*4.));
      float s=max(0.,dot(d,sun));c+=sunC*pow(s,350.)*3.+sunC*vec3(1.,.8,.6)*pow(s,8.)*.4;
      vec2 g=floor(d.xz/(abs(d.y)+.2)*220.);float st=step(.997,h(g))*smoothstep(.2,.6,y);c+=st*.8*night;
      vec3 m=normalize(vec3(.5,.42,.75));float md=dot(d,m);c=mix(c,vec3(.85,.82,.9),smoothstep(.9988,.999,md)*.95*night);
      vec3 m2=normalize(vec3(.75,.3,.55));c=mix(c,vec3(.95,.7,.55),smoothstep(.99965,.9997,dot(d,m2))*night);
      float cl=(1.-night)*smoothstep(.02,.25,y)*smoothstep(.55,.75,h(floor(d.xz/(y+.3)*6.))*.6+h(floor(d.xz/(y+.3)*3.))*.4)*.35;c=mix(c,vec3(1.),cl);
      gl_FragColor=vec4(c,1.);}` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyM); sky.renderOrder = -1; root.add(sky);
  const dm = new THREE.MeshStandardMaterial({ color: T.decoCol, roughness: 1, flatShading: true });
  const mg = new THREE.Group();
  if (T.deco === 'city') { for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2 + rand(-0.03, 0.03), r = rand(110, 170), h = rand(12, 60), w = rand(8, 20); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * rand(0.6, 1.2)), dm); m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); m.rotation.y = -a; mg.add(m); } }
  else for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, r = rand(95, 150), h = rand(10, 40); const m = new THREE.Mesh(new THREE.ConeGeometry(rand(16, 32), h, 6), dm); m.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r); m.rotation.y = rand(0, 3); mg.add(m); }
  bakeStatic(mg, root, false);
  materials();
  let gm;
  if (T.ground === 'water') gm = new THREE.MeshStandardMaterial({ color: '#1d4a5e', roughness: 0.15, metalness: 0.35 });
  else { const t = (TEX[T.ground] || TEX.dust).clone(); t.needsUpdate = true; t.repeat.set(150, 150); gm = new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: T.groundCol || '#ffffff' }); }
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), gm); gnd.rotation.x = -Math.PI / 2; gnd.position.y = T.gy; gnd.receiveShadow = true; root.add(gnd);
  return sky;
}
