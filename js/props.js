// Kapotte ramen en ontploffende vaten.
import * as THREE from 'three';
import { G, V3, rand } from './util.js';
import { sfx } from './audio.js';
import { TEXS } from './fx.js';
import { explode } from './abilities.js';

let scene = null;
const shards = [], flames = [];
export function initProps(sc) { scene = sc; G.breakGlass = breakGlass; G.hitBarrel = hitBarrel; }
const shardGeo = new THREE.PlaneGeometry(0.12, 0.09), shardMat = new THREE.MeshBasicMaterial({ color: '#cfefff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });

// ---------------- glas ----------------
export function breakGlass(b, dir) {
  const g = b && b.glassRef; if (!g || g.broken) return; g.broken = true;
  b.solid = false; b.shoot = false; g.mesh.visible = false;
  const c = new V3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2), w = Math.max(b.x1 - b.x0, b.z1 - b.z0), h = b.y1 - b.y0, alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const n = Math.min(26, 8 + Math.round(w * h * 5));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, shardMat); const o = rand(-w / 2, w / 2);
    m.position.set(c.x + (alongX ? o : 0), c.y + rand(-h / 2, h / 2), c.z + (alongX ? 0 : o)); m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
    const v = new V3(rand(-1, 1), rand(0, 1.5), rand(-1, 1)); if (dir) v.addScaledVector(dir, 2.5);
    scene.add(m); shards.push({ m, v, life: rand(0.8, 1.4), spin: new V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) });
  }
  sfx('glass', c);
}
export function breakGlassNear(p, r) {
  for (const g of G.world.glass) { if (g.broken) continue; const b = g.box;
    const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1), dy = Math.max(b.y0 - p.y, 0, p.y - b.y1), dz = Math.max(b.z0 - p.z, 0, p.z - b.z1);
    if (dx * dx + dy * dy + dz * dz < r * r) breakGlass(b, new V3((b.x0 + b.x1) / 2 - p.x, 0, (b.z0 + b.z1) / 2 - p.z).normalize()); }
}

// ---------------- vaten ----------------
export function hitBarrel(br, dmg, owner) {
  if (!br || !br.alive) return;
  br.hp -= dmg; br.owner = owner || br.owner;
  if (br.hp <= 0 && !br.fuse) {
    br.fuse = G.time + 0.55; sfx('burn', br.pos);
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEXS.puff, color: '#ff8a2a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    f.position.copy(br.pos).add(new V3(0, 0.7, 0)); scene.add(f); flames.push({ f, br });
  }
}
export function barrelsNear(p, r, owner) {
  for (const br of G.world.barrels) if (br.alive && br.pos.distanceTo(p) < r) hitBarrel(br, 40 * (1 - br.pos.distanceTo(p) / r) + 12, owner);
}
function blowBarrel(br) {
  br.parent = br.parent || br.mesh.parent;
  br.alive = false; br.box.solid = false; br.box.shoot = false; br.mesh.parent && br.mesh.parent.remove(br.mesh);
  explode(br.pos.clone().add(new V3(0, 0.2, 0)), br.owner || { team: -1, neutral: true, name: 'Vat' }, 5.5, 150, 'barrel', 1.3);
}

export function updateProps(dt) {
  for (let i = shards.length - 1; i >= 0; i--) { const s = shards[i]; s.life -= dt; s.v.y -= 12 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt;
    if (s.life <= 0) { scene.remove(s.m); shards.splice(i, 1); } }
  for (let i = flames.length - 1; i >= 0; i--) { const { f, br } = flames[i]; f.scale.setScalar(0.6 + Math.random() * 0.5);
    if (G.time >= br.fuse) { scene.remove(f); flames.splice(i, 1); if (br.alive) blowBarrel(br); } }
}
// nieuwe wedstrijd of ronde: ramen en vaten weer heel
export function resetProps() {
  const W = G.world; if (!W) return;
  for (const g of W.glass) if (g.broken) { g.broken = false; g.box.solid = true; g.box.shoot = true; g.mesh.visible = true; }
  for (const br of W.barrels) { if (!br.alive && br.parent) br.parent.add(br.mesh); br.alive = true; br.hp = 30; br.fuse = 0; br.owner = null; br.box.solid = true; br.box.shoot = true; }
}
export function clearProps() { for (const s of shards) scene.remove(s.m); shards.length = 0; for (const { f } of flames) scene.remove(f); flames.length = 0; }
