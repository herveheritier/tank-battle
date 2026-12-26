import { TAU, clamp } from './math.js';

// Bruit d'élévation : collines gaussiennes lissées, bord de l'arène à plat.
export function terrainHeight(t, x, z) {
  if (!t) return 0;
  const n = t.n, H = t.heights;
  const gx = (x + t.half) / t.cell, gz = (z + t.half) / t.cell;
  const i = clamp(Math.floor(gx), 0, n - 2), j = clamp(Math.floor(gz), 0, n - 2);
  const fx = clamp(gx - i, 0, 1), fz = clamp(gz - j, 0, 1);
  const h00 = H[j * n + i], h10 = H[j * n + i + 1], h01 = H[(j + 1) * n + i], h11 = H[(j + 1) * n + i + 1];
  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
}

// Pose d'un tank sur la pente : hauteur moyenne et normale du plan ajusté aux
// quatre points de contact (avant/arrière, gauche/droite) de ses chenilles.
export function terrainPose(t, x, z, yaw, halfL, halfW) {
  if (!t) return { y: 0, normal: [0, 1, 0] };
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let y = 0, df = 0, dr = 0;
  for (const sf of [-1, 1]) for (const sr of [-1, 1]) {
    const h = terrainHeight(t, x + fx * halfL * sf + rx * halfW * sr, z + fz * halfL * sf + rz * halfW * sr);
    y += h * 0.25; df += h * sf; dr += h * sr;
  }
  df /= (4 * halfL); dr /= (4 * halfW);
  const gx = df * fx + dr * rx, gz = df * fz + dr * rz;
  const l = Math.hypot(gx, 1, gz) || 1;
  return { y, normal: [-gx / l, 1 / l, -gz / l] };
}

const smooth = (th) => { th = clamp(th, 0, 1); return th * th * (3 - 2 * th); };
const rnd = (a, b) => a + Math.random() * (b - a);

// Générateur : élévation (champ de hauteurs), obstacles, points d'apparition et bonus.
export function generateTerrain({ half = 46, cell = 2, bumps = 10, obstacles: obstacleCount = 11, spawnCount = 7, pickups: pickupCount = 3 } = {}) {
  const n = Math.round((half * 2) / cell) + 1;
  const k = Math.max(1, half / 60); // échelle des reliefs selon la taille du terrain
  const playerStart = { x: 0, z: -(half - 18), yaw: 0 };

  // Points d'apparition ennemis : couronne, loin derrière le joueur.
  const spawnPoints = [];
  const avoid = Math.atan2(playerStart.z, playerStart.x);
  for (let tries = 0; spawnPoints.length < spawnCount && tries < 1200; tries++) {
    const a = Math.random() * TAU, r = rnd(half * 0.52, half * 0.8);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.atan2(Math.sin(a - avoid), Math.cos(a - avoid))) < 0.95) continue;
    if (spawnPoints.some(s => Math.hypot(s[0] - x, s[1] - z) < 18)) continue;
    spawnPoints.push([x, z]);
  }

  // Bonus au sol.
  const types = ['motor', 'repair', 'cannon'];
  const pickups = [];
  for (let tries = 0; pickups.length < pickupCount && tries < 1200; tries++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * half * 0.78;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const dp = Math.hypot(x - playerStart.x, z - playerStart.z);
    if (dp < 18 || dp > half * 0.85) continue;
    if (spawnPoints.some(s => Math.hypot(s[0] - x, s[1] - z) < 9)) continue;
    if (pickups.some(p => Math.hypot(p.x - x, p.z - z) < 12)) continue;
    pickups.push({ x, z, type: types[pickups.length % types.length] });
  }

  // Obstacles : blocs posés plus tard sur le relief.
  const obs = [];
  for (let tries = 0; obs.length < obstacleCount && tries < 2500; tries++) {
    const x = rnd(-half + 14, half - 14), z = rnd(-half + 14, half - 14);
    const hx = rnd(1.6, 5.0), hz = rnd(1.6, 5.0), h = rnd(2.4, 4.2);
    const rr = Math.max(hx, hz);
    if (Math.hypot(x - playerStart.x, z - playerStart.z) < 12 + rr) continue;
    if (spawnPoints.some(s => Math.hypot(s[0] - x, s[1] - z) < 10 + rr)) continue;
    if (pickups.some(p => Math.hypot(p.x - x, p.z - z) < 6 + rr)) continue;
    if (obs.some(o => Math.abs(o.x - x) < o.hx + hx + 4 && Math.abs(o.z - z) < o.hz + hz + 4)) continue;
    obs.push({ x, z, hx, hz, h });
  }

  // Relief : collines, bords adoucis et plateformes plates aux points de jeu.
  const hills = [];
  for (let i = 0; i < bumps; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * half * 0.72;
    hills.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: rnd(6.5, 13) * k, a: rnd(0.9, 2.7) * Math.pow(k, 0.8) });
  }
  const flat = [{ x: playerStart.x, z: playerStart.z, r: 10 }];
  for (const s of spawnPoints) flat.push({ x: s[0], z: s[1], r: 8 });
  for (const pk of pickups) flat.push({ x: pk.x, z: pk.z, r: 6 });
  const heights = new Float32Array(n * n);
  let maxH = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell;
    const edge = smooth((half - Math.max(Math.abs(x), Math.abs(z))) / (9 * k));
    let h = 0;
    for (const b of hills) { const dx = x - b.x, dz = z - b.z; h += b.a * Math.exp(-(dx * dx + dz * dz) / (2 * b.s * b.s)); }
    let mask = 1;
    for (const f of flat) mask = Math.min(mask, smooth((Math.hypot(x - f.x, z - f.z) - f.r) / (7 * k)));
    h *= edge * mask;
    heights[j * n + i] = h; if (h > maxH) maxH = h;
  }
  const terrain = { half, cell, n, heights, maxH };
  for (const o of obs) o.y = terrainHeight(terrain, o.x, o.z);
  return { terrain, obstacles: obs, spawnPoints, playerStart, pickups };
}
