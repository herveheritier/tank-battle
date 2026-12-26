import { TAU } from './math.js';

export const COL = {
  player: [0.08, 0.92, 1.0], playerDim: [0.03, 0.42, 0.68], playerAccent: [0.78, 0.32, 1.0],
  enemyRed: [1.0, 0.20, 0.36], enemyDim: [0.55, 0.12, 0.28], enemyAccent: [1.0, 0.85, 0.25],
  enemyOrange: [1.0, 0.52, 0.12], enemyMagenta: [1.0, 0.18, 0.78],
  coverA: [0.24, 0.36, 0.95], coverB: [0.55, 0.30, 0.92], coverC: [0.18, 0.58, 0.92],
  coverAccent: [0.65, 0.42, 1.0], coverAccent2: [0.25, 0.8, 1.0],
  fortress: [0.56, 0.26, 0.96], fortressDim: [0.30, 0.14, 0.62], fortressAccent: [1.0, 0.25, 0.78],
  core: [1.0, 0.28, 0.82], coreAccent: [0.25, 0.9, 1.0],
  relay: [0.15, 0.95, 0.72], relayDim: [0.05, 0.45, 0.42], relayAccent: [0.75, 1.0, 0.3],
  pickupCannon: [1.0, 0.25, 0.68], pickupArmor: [0.2, 0.9, 1.0], pickupMotor: [0.62, 1.0, 0.25], pickupRepair: [0.3, 1.0, 0.5],
  shield: [0.25, 0.92, 1.0], white: [0.92, 0.97, 1.0]
};
export const PICKUP_COLORS = {
  cannon: COL.pickupCannon, armor: COL.pickupArmor, motor: COL.pickupMotor, repair: COL.pickupRepair
};

export class MeshBuilder {
  constructor() { this.tri = []; this.lines = []; this.colors = []; }
  addTriangle(a, b, c) {
    this.tri.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }
  addQuad(a, b, c, d) { this.addTriangle(a, b, c); this.addTriangle(a, c, d); }
  addEdge(a, b, color) {
    this.lines.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    this.colors.push(color[0], color[1], color[2], color[0], color[1], color[2]);
  }
  addBox(cx, cy, cz, sx, sy, sz, color, opts = {}) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    if (opts.fill !== false) {
      const F = [[4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]];
      for (const f of F) this.addQuad(v[f[0]], v[f[1]], v[f[2]], v[f[3]]);
    }
    if (opts.edges !== false) {
      const E = [[0, 1], [1, 5], [5, 4], [4, 0], [3, 2], [2, 6], [6, 7], [7, 3], [0, 3], [1, 2], [5, 6], [4, 7]];
      for (const e of E) this.addEdge(v[e[0]], v[e[1]], color);
    }
  }
  addCylinder(cx, cy, cz, radius, length, color, opts = {}) {
    const axis = opts.axis || 'y', n = opts.segments || 8, r1 = opts.topRadius !== undefined ? opts.topRadius : radius;
    const half = length / 2;
    const pt = (u, r, i) => {
      const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'y') return [cx + r * ca, cy + u, cz + r * sa];
      if (axis === 'z') return [cx + r * ca, cy + r * sa, cz + u];
      return [cx + u, cy + r * sa, cz + r * ca];
    };
    const bot = [], top = [];
    for (let i = 0; i < n; i++) { bot.push(pt(-half, radius, i)); top.push(pt(half, r1, i)); }
    if (opts.fill !== false) {
      const c0 = pt(-half, 0, 0), c1 = pt(half, 0, 0);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.addQuad(bot[i], bot[j], top[j], top[i]);
        this.addTriangle(c0, bot[j], bot[i]);
        this.addTriangle(c1, top[i], top[j]);
      }
    }
    if (opts.edges !== false) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.addEdge(bot[i], bot[j], color);
        this.addEdge(top[i], top[j], color);
        this.addEdge(bot[i], top[i], color);
      }
    }
  }
  addRing(cx, cy, cz, radius, color, opts = {}) {
    const axis = opts.axis || 'y', n = opts.segments || 24, pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'y') pts.push([cx + radius * ca, cy, cz + radius * sa]);
      else if (axis === 'z') pts.push([cx + radius * ca, cy + radius * sa, cz]);
      else pts.push([cx, cy + radius * ca, cz + radius * sa]);
    }
    for (let i = 0; i < n; i++) this.addEdge(pts[i], pts[(i + 1) % n], color);
  }
  addOcta(cx, cy, cz, rx, ry, rz, color, opts = {}) {
    const top = [cx, cy + ry, cz], bot = [cx, cy - ry, cz];
    const e = [[cx + rx, cy, cz], [cx, cy, cz + rz], [cx - rx, cy, cz], [cx, cy, cz - rz]];
    if (opts.fill !== false) {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.addTriangle(top, e[i], e[j]);
        this.addTriangle(bot, e[j], e[i]);
      }
    }
    if (opts.edges !== false) {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.addEdge(top, e[i], color); this.addEdge(bot, e[i], color); this.addEdge(e[i], e[j], color);
      }
    }
  }
  addIcoSphere(cx, cy, cz, r, color, opts = {}) {
    const t = (1 + Math.sqrt(5)) / 2;
    const base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const V = base.map(v => { const l = Math.hypot(v[0], v[1], v[2]); return [cx + v[0] / l * r, cy + v[1] / l * r, cz + v[2] / l * r]; });
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const seen = new Set();
    for (const f of F) {
      if (opts.fill !== false) this.addTriangle(V[f[0]], V[f[1]], V[f[2]]);
      for (let i = 0; i < 3; i++) {
        const a = f[i], b = f[(i + 1) % 3], k = a < b ? a + '-' + b : b + '-' + a;
        if (!seen.has(k)) { seen.add(k); this.addEdge(V[a], V[b], color); }
      }
    }
  }
}

/* ---------------- Player ---------------- */
export function buildPlayerHull(armorLevel = 0) {
  const b = new MeshBuilder(), B = COL.player, D = COL.playerDim, A = COL.playerAccent;
  for (const s of [-1, 1]) {
    b.addBox(s * 1.58, 0.62, 0, 0.66, 0.84, 4.65, D);
    for (let k = -2; k <= 2; k++) b.addBox(s * 1.58, 0.62, k * 0.9, 0.82, 0.12, 0.46, B);
  }
  b.addBox(0, 1.02, 0, 2.55, 0.72, 4.2, B);
  b.addBox(0, 0.98, 2.1, 2.25, 0.46, 0.55, B);
  b.addBox(0, 1.48, -0.1, 2.05, 0.3, 3.1, B);
  b.addBox(0, 1.74, -1.55, 1.65, 0.22, 1.0, A);
  b.addBox(-0.95, 1.34, 2.07, 0.35, 0.22, 0.28, COL.white);
  b.addBox(0.95, 1.34, 2.07, 0.35, 0.22, 0.28, COL.white);
  b.addBox(-1.94, 1.17, 0, 0.2, 0.26, 3.0, A);
  b.addBox(1.94, 1.17, 0, 0.2, 0.26, 3.0, A);
  b.addEdge([-0.95, 1.85, -1.2], [-1.05, 3.25, -1.65], A);
  b.addEdge([-1.05, 3.25, -1.65], [-0.92, 3.33, -1.7], A);
  for (let i = 0; i < armorLevel; i++) {
    const z = 0.75 - i * 1.05;
    b.addBox(-1.48, 1.24, z, 0.28, 0.58, 0.9, A);
    b.addBox(1.48, 1.24, z, 0.28, 0.58, 0.9, A);
    b.addBox(0, 1.12, 2.4, 2.15 - i * 0.28, 0.34, 0.12, A);
  }
  return b;
}

export function buildPlayerTurret(level = 0) {
  const b = new MeshBuilder(), B = COL.player, A = COL.playerAccent;
  b.addCylinder(0, 0.08, 0, 0.95, 0.4, B, { segments: 8 });
  b.addBox(0, 0.34, -0.15, 1.5, 0.38, 1.55, B);
  b.addBox(0, 0.28, 0.7, 1.05, 0.4, 0.45, B);
  b.addBox(0, 0.56, -0.25, 0.5, 0.12, 0.6, A);
  b.addCylinder(-0.28, 0.64, -0.25, 0.3, 0.1, A, { axis: 'y', segments: 8 });
  b.addBox(0.38, 0.62, 0.1, 0.24, 0.18, 0.32, COL.white);
  const len = 2.5 + 0.35 * level, tip = 0.9 + len;
  b.addCylinder(0, 0.28, 0.9 + len / 2, 0.11 + 0.02 * level, len, B, { axis: 'z', segments: 8 });
  b.addCylinder(0, 0.28, tip - 0.13, 0.2 + 0.02 * level, 0.3, A, { axis: 'z', segments: 8 });
  for (let i = 0; i < level; i++) b.addCylinder(0, 0.28, 1.36 + i * 0.55, 0.2, 0.14, A, { axis: 'z', segments: 8 });
  return b;
}

/* ---------------- Enemies ---------------- */
const ENEMY_STYLE = {
  drone: { body: COL.enemyRed, dim: COL.enemyDim, accent: COL.enemyAccent },
  hunter: { body: COL.enemyOrange, dim: [0.52, 0.2, 0.05], accent: [1.0, 0.9, 0.35] },
  heavy: { body: COL.enemyMagenta, dim: [0.5, 0.08, 0.35], accent: COL.enemyOrange },
  turret: { body: [1.0, 0.3, 0.55], dim: [0.5, 0.12, 0.3], accent: COL.enemyAccent }
};
export function enemyStyle(kind) { return ENEMY_STYLE[kind] || ENEMY_STYLE.hunter; }

export function buildEnemyHull(kind) {
  const S = enemyStyle(kind), b = new MeshBuilder();
  if (kind === 'drone') {
    for (const s of [-1, 1]) {
      b.addBox(s * 1.28, 0.55, 0, 0.54, 0.74, 3.9, S.dim);
      for (let k = -1; k <= 1; k++) b.addBox(s * 1.28, 0.55, k * 1.05, 0.68, 0.12, 0.46, S.body);
    }
    b.addBox(0, 0.9, 0, 2.0, 0.62, 3.4, S.body);
    b.addBox(0, 0.84, 1.8, 1.75, 0.4, 0.5, S.body);
    b.addBox(0, 1.26, -0.25, 1.5, 0.22, 2.2, S.body);
    b.addBox(0, 1.44, -1.25, 1.1, 0.18, 0.7, S.accent);
    return b;
  }
  if (kind === 'heavy') {
    for (const s of [-1, 1]) {
      b.addBox(s * 1.82, 0.7, 0, 0.8, 0.94, 4.9, S.dim);
      for (let k = -2; k <= 2; k++) b.addBox(s * 1.82, 0.7, k * 0.96, 0.96, 0.14, 0.5, S.body);
    }
    b.addBox(0, 1.1, 0, 2.9, 0.86, 4.45, S.body);
    b.addBox(0, 1.02, 2.25, 2.55, 0.55, 0.5, S.body);
    b.addBox(0, 1.68, -0.15, 2.35, 0.36, 3.2, S.body);
    b.addBox(-0.9, 2.02, -1.65, 0.38, 0.55, 0.55, S.accent);
    b.addBox(0.9, 2.02, -1.65, 0.38, 0.55, 0.55, S.accent);
    for (const s of [-1, 1]) b.addBox(s * 1.58, 1.45, 0.25, 0.34, 0.62, 3.1, S.accent);
    return b;
  }
  // hunter
  for (const s of [-1, 1]) {
    b.addBox(s * 1.6, 0.62, 0, 0.68, 0.84, 4.65, S.dim);
    for (let k = -2; k <= 2; k++) b.addBox(s * 1.6, 0.62, k * 0.9, 0.82, 0.12, 0.46, S.body);
  }
  b.addBox(0, 1.04, 0, 2.55, 0.74, 4.25, S.body);
  b.addBox(0, 1.0, 2.15, 2.3, 0.46, 0.5, S.body);
  b.addBox(0, 1.5, -0.1, 2.05, 0.32, 3.1, S.body);
  b.addBox(-0.85, 1.44, 1.9, 0.34, 0.3, 0.5, S.accent);
  b.addBox(0.85, 1.44, 1.9, 0.34, 0.3, 0.5, S.accent);
  b.addBox(0, 1.78, -1.55, 1.55, 0.2, 0.95, S.accent);
  return b;
}

export function buildEnemyTurret(kind) {
  const S = enemyStyle(kind), b = new MeshBuilder();
  if (kind === 'drone') {
    b.addCylinder(0, 0.1, 0, 0.78, 0.36, S.body, { segments: 8 });
    b.addBox(0, 0.33, -0.05, 1.15, 0.3, 1.15, S.body);
    b.addCylinder(0, 0.28, 1.55, 0.1, 2.1, S.body, { axis: 'z', segments: 8 });
    b.addCylinder(0, 0.28, 2.52, 0.17, 0.24, S.accent, { axis: 'z', segments: 8 });
    return b;
  }
  if (kind === 'heavy') {
    b.addCylinder(0, 0.12, 0, 1.25, 0.5, S.body, { segments: 8 });
    b.addBox(0, 0.42, -0.12, 1.9, 0.46, 1.8, S.body);
    b.addBox(0, 0.66, -0.3, 1.15, 0.14, 0.75, S.accent);
    for (const s of [-1, 1]) {
      b.addCylinder(s * 0.38, 0.34, 2.0, 0.14, 2.65, S.body, { axis: 'z', segments: 8 });
      b.addCylinder(s * 0.38, 0.34, 3.25, 0.23, 0.32, S.accent, { axis: 'z', segments: 8 });
    }
    b.addBox(0.62, 0.7, 0.1, 0.25, 0.2, 0.35, COL.white);
    return b;
  }
  if (kind === 'turret') {
    b.addCylinder(0, 0.2, 0, 1.0, 0.4, S.dim, { segments: 8 });
    b.addBox(0, 0.56, -0.08, 1.5, 0.5, 1.45, S.body);
    for (const s of [-1, 1]) b.addBox(s * 0.78, 0.56, 0, 0.14, 0.62, 1.2, S.accent);
    b.addCylinder(0, 0.56, 0.95, 0.17, 2.3, S.body, { axis: 'z', segments: 8 });
    b.addCylinder(0, 0.56, 2.0, 0.27, 0.34, S.accent, { axis: 'z', segments: 8 });
    b.addBox(0.36, 0.9, 0.05, 0.26, 0.2, 0.36, COL.white);
    return b;
  }
  // hunter
  b.addCylinder(0, 0.1, 0, 1.0, 0.46, S.body, { segments: 8 });
  b.addBox(0, 0.38, -0.12, 1.48, 0.4, 1.55, S.body);
  b.addBox(0, 0.64, -0.3, 0.75, 0.12, 0.65, S.accent);
  b.addCylinder(0, 0.33, 1.95, 0.12, 2.75, S.body, { axis: 'z', segments: 8 });
  b.addCylinder(0, 0.33, 3.2, 0.2, 0.32, S.accent, { axis: 'z', segments: 8 });
  b.addBox(0.35, 0.68, 0.1, 0.24, 0.18, 0.32, COL.white);
  return b;
}

/* ---------------- Bonus ---------------- */
export function buildPickupMesh(type) {
  const C = PICKUP_COLORS[type] || COL.pickupCannon, b = new MeshBuilder();
  if (type === 'cannon') {
    b.addOcta(0, 0, 0, 0.8, 0.95, 0.8, C);
    b.addRing(0, 0, 0, 0.62, COL.white, { axis: 'z', segments: 16 });
  } else if (type === 'armor') {
    b.addBox(0, 0, 0, 1.15, 1.15, 1.15, C);
    b.addBox(0, 0, 0, 1.32, 0.28, 0.34, COL.white, { fill: false });
  } else if (type === 'motor') {
    b.addOcta(0, 0, 0, 0.55, 0.52, 1.08, C);
    b.addBox(-0.62, 0, -0.7, 0.26, 0.72, 0.5, C);
    b.addBox(0.62, 0, -0.7, 0.26, 0.72, 0.5, C);
  } else {
    b.addBox(0, 0, 0, 0.42, 1.3, 0.42, C);
    b.addBox(0, 0, 0, 1.3, 0.42, 0.42, C);
    b.addBox(0, 0, 0, 0.42, 0.42, 1.3, COL.white);
  }
  return b;
}

/* ---------------- Structures ---------------- */
export function buildPylonMesh() {
  const b = new MeshBuilder(), M = COL.fortress, D = COL.fortressDim, A = COL.fortressAccent;
  b.addBox(0, 0.5, 0, 3.2, 1.0, 3.2, D);
  b.addBox(0, 1.15, 0, 2.5, 0.35, 2.5, A);
  b.addBox(0, 2.95, 0, 1.7, 3.6, 1.7, M);
  for (const s of [-1, 1]) {
    b.addBox(s * 1.12, 2.8, 0, 0.36, 3.3, 0.9, M);
    b.addBox(0, 2.8, s * 1.12, 0.9, 3.3, 0.36, M);
  }
  b.addBox(0, 5.0, 0, 2.6, 0.5, 2.6, A);
  b.addBox(0, 5.55, 0, 1.15, 0.75, 1.15, M);
  b.addOcta(0, 6.8, 0, 0.78, 1.15, 0.78, A);
  b.addCylinder(0, 6.8, 0, 1.25, 0.12, COL.coreAccent, { axis: 'y', segments: 18, fill: false });
  return b;
}
export function buildCoreMesh() {
  const b = new MeshBuilder();
  b.addOcta(0, 0, 0, 1.7, 2.2, 1.7, COL.core);
  b.addRing(0, 0, 0, 2.05, COL.coreAccent, { axis: 'y', segments: 28 });
  return b;
}
export function buildCoreRingsMesh() {
  const b = new MeshBuilder();
  b.addRing(0, 0, 0, 2.75, COL.coreAccent, { axis: 'z', segments: 32 });
  b.addRing(0, 0, 0, 2.75, COL.fortressAccent, { axis: 'x', segments: 32 });
  b.addEdge([-2.9, 0, 0], [2.9, 0, 0], COL.white);
  return b;
}
export function buildShieldMesh() {
  const b = new MeshBuilder();
  b.addIcoSphere(0, 0, 0, 1, COL.shield, { fill: false });
  b.addRing(0, 0, 0, 1.02, COL.shield, { axis: 'y', segments: 24 });
  b.addRing(0, 0, 0, 1.02, COL.shield, { axis: 'z', segments: 24 });
  return b;
}
export function buildCoreShieldMesh() {
  const b = new MeshBuilder();
  b.addIcoSphere(0, 0, 0, 1, COL.coreAccent, { fill: false });
  b.addRing(0, 0, 0, 1.01, COL.fortressAccent, { axis: 'y', segments: 28 });
  return b;
}
export function buildRelayMesh() {
  const b = new MeshBuilder(), M = COL.relay, D = COL.relayDim, A = COL.relayAccent;
  b.addCylinder(0, 0.28, 0, 3.0, 0.56, D, { segments: 12 });
  b.addCylinder(0, 0.75, 0, 2.15, 0.42, M, { segments: 12 });
  b.addCylinder(0, 2.25, 0, 1.05, 2.6, M, { segments: 10 });
  b.addCylinder(0, 1.2, 0, 1.55, 0.26, A, { segments: 10 });
  b.addCylinder(0, 3.35, 0, 1.55, 0.26, A, { segments: 10 });
  for (const s of [-1, 1]) {
    b.addBox(s * 1.75, 1.25, 0, 0.5, 1.6, 0.55, D);
    b.addBox(0, 1.25, s * 1.75, 0.55, 1.6, 0.5, D);
  }
  b.addOcta(0, 4.45, 0, 0.68, 0.95, 0.68, A);
  b.addRing(0, 1.85, 0, 2.55, A, { axis: 'y', segments: 28 });
  b.addRing(0, 2.85, 0, 2.25, COL.shield, { axis: 'y', segments: 24 });
  return b;
}

export function buildObstacleField(obstacles) {
  const b = new MeshBuilder();
  const cols = [COL.coverA, COL.coverB, COL.coverC];
  const acc = [COL.coverAccent, COL.coverAccent2, COL.coverAccent];
  obstacles.forEach((o, i) => {
    const c = cols[i % cols.length], a = acc[i % acc.length], base = (o.y || 0) - 0.35;
    b.addBox(o.x, base + o.h / 2, o.z, o.hx * 2, o.h, o.hz * 2, c);
    b.addBox(o.x, base + o.h + 0.12, o.z, Math.max(0.8, o.hx * 2 - 1.0), 0.22, Math.max(0.8, o.hz * 2 - 1.0), a);
    if (o.h >= 2.8) {
      b.addBox(o.x - o.hx + 0.3, base + o.h * 0.55, o.z + o.hz + 0.03, 0.28, o.h * 0.7, 0.12, a, { fill: false });
      b.addBox(o.x + o.hx - 0.3, base + o.h * 0.55, o.z + o.hz + 0.03, 0.28, o.h * 0.7, 0.12, a, { fill: false });
    }
  });
  return b;
}

// Relief généré : maillage de la grille d'élévation, arêtes plus vives en altitude.
export function buildTerrainMesh(t) {
  const b = new MeshBuilder();
  const n = t.n, H = t.heights, half = t.half, cell = t.cell;
  const P = (i, j) => [-half + i * cell, H[j * n + i], -half + j * cell];
  const low = [0.07, 0.12, 0.36], high = [0.36, 0.68, 1.0];
  const colAt = (h) => {
    const k = t.maxH > 0.05 ? Math.max(0, Math.min(1, h / t.maxH)) : 0;
    return [low[0] + (high[0] - low[0]) * k, low[1] + (high[1] - low[1]) * k, low[2] + (high[2] - low[2]) * k];
  };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    b.addQuad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n - 1; i++) {
    b.addEdge(P(i, j), P(i + 1, j), colAt((H[j * n + i] + H[j * n + i + 1]) * 0.5));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n - 1; j++) {
    b.addEdge(P(i, j), P(i, j + 1), colAt((H[j * n + i] + H[(j + 1) * n + i]) * 0.5));
  }
  return b;
}

export function buildFortressMesh(turrets = []) {
  const b = new MeshBuilder(), M = COL.fortress, D = COL.fortressDim, A = COL.fortressAccent;
  // Back wall
  b.addBox(0, 4, 43, 45.4, 8, 2.4, M);
  b.addBox(0, 8.28, 43, 45.9, 0.5, 2.9, A);
  for (const x of [-18, -9, 0, 9, 18]) b.addBox(x, 4.25, 41.5, 1.8, 8.5, 1.3, D);
  for (const s of [-1, 1]) {
    // Side walls
    b.addBox(s * 21.5, 4, 33.5, 2.4, 8, 22, M);
    b.addBox(s * 21.5, 8.28, 33.5, 2.9, 0.5, 22.4, A);
    // Front wing walls
    b.addBox(s * 15, 2.5, 28, 13, 5, 2.4, M);
    b.addBox(s * 15, 5.22, 28, 13.4, 0.42, 2.9, A);
    for (const x of [12, 17.8]) b.addBox(s * x, 2.6, 26.8, 0.9, 5.2, 0.8, D);
    // Corner towers
    for (const z of [24.5, 42.5]) {
      b.addBox(s * 21.5, 5.5, z, 4.8, 11, 4.8, M);
      b.addBox(s * 21.5, 9.0, z, 5.15, 0.35, 5.15, A);
      b.addBox(s * 21.5, 11.25, z, 5.6, 0.6, 5.6, A);
      b.addCylinder(s * 21.5, 12.9, z, 1.35, 2.8, M, { axis: 'y', segments: 6, topRadius: 0.12 });
    }
    // Gate pillars
    b.addBox(s * 8.5, 4.8, 28, 2.2, 9.6, 3.0, M);
    b.addBox(s * 8.5, 9.95, 28, 2.8, 0.6, 3.5, A);
    b.addBox(s * 8.5, 1.0, 28, 2.8, 0.7, 3.7, D);
    b.addBox(s * 7.34, 5.1, 26.47, 0.22, 7.4, 0.1, A, { fill: false });
    b.addBox(s * 7.34, 5.1, 29.53, 0.22, 7.4, 0.1, A, { fill: false });
    // Side conduits
    b.addBox(s * 20.25, 4.2, 33.5, 0.14, 0.22, 18, A, { fill: false });
  }
  // Lintel and crest
  b.addBox(0, 9.2, 28, 19.2, 1.4, 3.0, M);
  b.addBox(0, 10.0, 28, 19.9, 0.35, 3.5, A);
  b.addOcta(0, 11.1, 28, 1.1, 1.6, 0.55, A);
  // Dais
  b.addBox(0, 0.2, 36.5, 9.4, 0.4, 9.4, D);
  b.addBox(0, 0.65, 36.5, 7.2, 0.9, 7.2, M);
  b.addBox(0, 1.17, 36.5, 5.4, 0.16, 5.4, A);
  // Sentry pedestals
  for (const t of turrets) {
    b.addCylinder(t.x, 0.55, t.z, 1.9, 1.1, D, { segments: 8 });
    b.addCylinder(t.x, 1.16, t.z, 1.48, 0.18, A, { segments: 8 });
  }
  return b;
}

export function buildStarData(count = 380) {
  const out = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, e = 0.035 + Math.pow(Math.random(), 0.8) * 1.15, r = 150 + Math.random() * 70;
    const o = i * 8;
    out[o] = Math.cos(e) * Math.cos(a) * r; out[o + 1] = Math.sin(e) * r; out[o + 2] = Math.cos(e) * Math.sin(a) * r;
    out[o + 3] = 0.7 + Math.random() * 1.5;
    const t = Math.random();
    const c = t < 0.6 ? [0.75, 0.9, 1.0] : t < 0.82 ? [0.3, 0.9, 1.0] : [1.0, 0.45, 0.9];
    const b = 0.55 + Math.random() * 0.45;
    out[o + 4] = c[0] * b; out[o + 5] = c[1] * b; out[o + 6] = c[2] * b; out[o + 7] = 0.35 + Math.random() * 0.55;
  }
  return out;
}

export function buildGridData(extent = 120, step = 4) {
  const pos = [], col = [];
  const put = (x1, z1, x2, z2, c) => {
    pos.push(x1, 0, z1, x2, 0, z2);
    col.push(c[0], c[1], c[2], c[0], c[1], c[2]);
  };
  for (let i = -extent; i <= extent; i += step) {
    const major = i % 20 === 0;
    const c = i === 0 ? [0.30, 0.18, 0.62] : major ? [0.16, 0.26, 0.55] : [0.055, 0.095, 0.24];
    put(i, -extent, i, extent, c);
    put(-extent, i, extent, i, i === 0 ? [0.10, 0.32, 0.46] : c);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col), count: pos.length / 3 };
}
