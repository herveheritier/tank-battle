import {
  Mat4, TAU, clamp, damp, dampAngle, normAngle, angleDiff, turnToward, rand,
  segmentAABB, segmentCircle, transform4, pointInAABB
} from './math.js';
import {
  COL, PICKUP_COLORS, buildPlayerHull, buildPlayerTurret, buildEnemyHull, buildEnemyTurret,
  buildPickupMesh, buildPylonMesh, buildCoreMesh, buildCoreRingsMesh, buildShieldMesh, buildCoreShieldMesh,
  buildRelayMesh, buildObstacleField, buildFortressMesh, buildTerrainMesh, buildStarData, buildGridData
} from './mesh.js';
import { MISSIONS, MISSION_BY_ID } from './missions.js';
import { terrainHeight, terrainPose } from './terrain.js';

const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const ENEMY_DEFS = {
  drone: { name: 'DRONE', hp: 65, speed: 6.6, turn: 2.5, turretSpeed: 2.8, damage: 8, fireCooldown: 2.3, range: 32, shellSpeed: 38, scale: 0.82, radius: 1.2, pivot: 1.45, barrelY: 0.28, score: 100, color: [1.0, 0.36, 0.28], spread: 0.12, lead: 0.25, explode: 0.9 },
  hunter: { name: 'CHASSEUR', hp: 105, speed: 5.2, turn: 1.9, turretSpeed: 2.1, damage: 13, fireCooldown: 2.6, range: 40, shellSpeed: 40, scale: 1.0, radius: 1.45, pivot: 1.85, barrelY: 0.33, score: 160, color: [1.0, 0.6, 0.2], spread: 0.075, lead: 0.55, explode: 1.15 },
  heavy: { name: 'TITAN', hp: 175, speed: 3.9, turn: 1.4, turretSpeed: 1.6, damage: 20, fireCooldown: 3.1, range: 42, shellSpeed: 36, scale: 1.25, radius: 1.85, pivot: 1.85, barrelY: 0.34, score: 260, color: [1.0, 0.3, 0.75], spread: 0.065, lead: 0.5, explode: 1.4 },
  turret: { name: 'TOURELLE', hp: 130, speed: 0, turn: 0, turretSpeed: 2.2, damage: 11, fireCooldown: 2.7, range: 64, shellSpeed: 38, scale: 1.25, radius: 1.65, pivot: 0, barrelY: 0.56, score: 200, color: [1.0, 0.42, 0.42], spread: 0.085, lead: 0.35, explode: 1.2 }
};
const PICKUP_LABEL = { cannon: 'CANON', armor: 'BLINDAGE', motor: 'MOTEUR', repair: 'KIT' };
export const CAMERA_INFO = {
  poursuite: { name: 'POURSUITE', short: 'Derrière le tank', help: 'Vue classique : la caméra suit le char.' },
  embarquee: { name: 'EMBARQUÉE', short: 'Dans le tourelleau', help: 'Vue à la première personne, dans l’axe du canon.' },
  eloignee: { name: 'ÉLOIGNÉE', short: 'Vue large', help: 'Caméra reculée pour voir arriver les ennemis.' },
  plongee: { name: 'PLONGÉE', short: 'Vue du dessus', help: 'Vue presque verticale, l’avant du tank vers le haut.' },
  orbitale: { name: 'ORBITALE', short: 'Panorama tournant', help: 'Caméra qui tourne autour du tank.' }
};
export const CAMERA_MODES = Object.keys(CAMERA_INFO).map(id => ({ id, ...CAMERA_INFO[id] }));

function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class Game {
  constructor(renderer, input, audio, hud) {
    this.renderer = renderer; this.input = input; this.audio = audio; this.hud = hud;
    this.state = 'menu'; this.mission = null; this.missionId = null; this.clock = 0; this.time = 0; this.role = 'pilote'; this.commandMode = null;
    this.viewW = innerWidth; this.viewH = innerHeight;
    this.cam = { eye: [0, 4, 14], target: [0, 2, 0] };
    this.camMode = 'poursuite'; this.camOrbit = 0; this.camUp = [0, 1, 0]; this._camFrom = null; this._camBlend = 0;
    this.proj = Mat4.identity(); this.view = Mat4.identity(); this.viewProj = Mat4.identity(); this.invViewProj = Mat4.identity();
    this.camYaw = 0; this.camFocus = { x: 0, z: 0 }; this.camReady = false; this.trauma = 0;
    this.post = { hurt: 0, shield: 0, flash: 0 };
    this.enemies = []; this.bullets = []; this.pickups = []; this.particles = [];
    this.emberTimer = 0; this.ending = null; this.stats = this._blankStats();
    this.ms = {}; this.relay = null; this.fortress = null; this.staticMeshes = []; this.baseColliders = []; this.frameColliders = [];
    this._collidersDirty = true; this.dynPos = new Float32Array(6000 * 3); this.dynCol = new Float32Array(6000 * 3); this.partData = new Float32Array(800 * 8);
    this._tmpA = [0, 0, 0, 0]; this._tmpB = [0, 0, 0, 0];
    this._matA = new Float32Array(16); this._matB = new Float32Array(16); this._up = [0, 1, 0];
    this._buildTemplates();
    this._resetPlayer(MISSIONS[0], true);
    this.resetPreview();
  }
  _blankStats() { return { kills: 0, score: 0, damageDealt: 0, damageTaken: 0, shots: 0, pickups: 0, healed: 0, time: 0 }; }
  _buildTemplates() {
    const r = this.renderer, m = this.meshes = {};
    m.playerHull = r.createMesh(buildPlayerHull(0)); m.playerTurret = r.createMesh(buildPlayerTurret(0));
    m.enemy = {};
    for (const kind of ['drone', 'hunter', 'heavy', 'turret']) m.enemy[kind] = { hull: kind === 'turret' ? null : r.createMesh(buildEnemyHull(kind)), turret: r.createMesh(buildEnemyTurret(kind)) };
    m.pickups = {}; for (const t of Object.keys(PICKUP_COLORS)) m.pickups[t] = r.createMesh(buildPickupMesh(t));
    m.pylon = r.createMesh(buildPylonMesh()); m.core = r.createMesh(buildCoreMesh()); m.coreRings = r.createMesh(buildCoreRingsMesh());
    m.coreShield = r.createMesh(buildCoreShieldMesh()); m.shield = r.createMesh(buildShieldMesh()); m.relay = r.createMesh(buildRelayMesh());
    m.stars = r.createPoints(buildStarData(380)); m.grid = r.createGrid(buildGridData(224, 4));
  }
  rebuildGraphics() {
    this._buildTemplates();
    if (this.player) {
      const u = this.player.upgrades;
      this.meshes.playerHull = this.renderer.createMesh(buildPlayerHull(u.armor));
      this.meshes.playerTurret = this.renderer.createMesh(buildPlayerTurret(u.cannon));
    }
    this.staticMeshes = [];
    if (this.mission) {
      if (this.mission.terrain) this.staticMeshes.push(this.renderer.createMesh(buildTerrainMesh(this.mission.terrain)));
      this.staticMeshes.push(this.renderer.createMesh(buildObstacleField(this.mission.obstacles)));
      if (this.mission.type === 'assault') this.staticMeshes.push(this.renderer.createMesh(buildFortressMesh(this.mission.turrets)));
    }
  }
  _resetPlayer(mission, preview = false) {
    const s = mission.playerStart, old = this.player;
    this.player = {
      x: preview ? 0 : s.x, z: preview ? 0 : s.z, y: 0, normal: this._up,
      yaw: preview ? 0.55 : s.yaw, turretYaw: preview ? 0.2 : 0, speed: 0, throttle: 0, steer: 0, aim: 0,
      hp: 100, maxHp: 100, baseMaxHp: 100, radius: 1.45, baseDamage: 34, damage: 34, speedBase: 11.5, speedMax: 11.5,
      turnRate: 2.15, turretRate: 3.15, fireCooldown: 0, fireInterval: 0.68, baseInterval: 0.68,
      shieldTime: 0, shieldCooldown: 0, shieldDuration: 3.5, shieldMaxCooldown: 14,
      repairKits: mission.repairKits, repairRemaining: 0, repairing: false,
      upgrades: { cannon: 0, armor: 0, motor: 0 }, hitFlash: 0, recoil: 0, alive: true, invuln: 0,
      aiOrbitDir: Math.random() < 0.5 ? -1 : 1, aiOrbitTimer: 0, order: null, target: null
    };
    this.commandMode = null;
    if (old) {
      this.renderer.deleteMesh(this.meshes.playerHull); this.renderer.deleteMesh(this.meshes.playerTurret);
      this.meshes.playerHull = this.renderer.createMesh(buildPlayerHull(0));
      this.meshes.playerTurret = this.renderer.createMesh(buildPlayerTurret(0));
    }
    if (mission.terrain && !preview) {
      const pose = terrainPose(mission.terrain, this.player.x, this.player.z, this.player.yaw, 1.9, 1.55);
      this.player.y = pose.y; this.player.normal = pose.normal;
    }
    this._recalcPlayer();
  }
  _recalcPlayer() {
    const p = this.player, u = p.upgrades;
    p.speedMax = p.speedBase * (1 + 0.13 * u.motor);
    p.turnRate = 2.15 * (1 + 0.12 * u.motor);
    p.damage = p.baseDamage * (1 + 0.22 * u.cannon);
    p.fireInterval = Math.max(0.46, p.baseInterval * (1 - 0.055 * u.cannon));
    p.maxHp = p.baseMaxHp + 20 * u.armor;
  }
  _rebuildHull() { this.renderer.deleteMesh(this.meshes.playerHull); this.meshes.playerHull = this.renderer.createMesh(buildPlayerHull(this.player.upgrades.armor)); }
  _rebuildTurret() { this.renderer.deleteMesh(this.meshes.playerTurret); this.meshes.playerTurret = this.renderer.createMesh(buildPlayerTurret(this.player.upgrades.cannon)); }

  resetPreview() {
    this.state = 'menu'; this.ending = null; this.mission = null; this.missionId = null; this.time = 0;
    this.enemies = []; this.bullets = []; this.pickups = []; this.particles = [];
    this.relay = null; this.fortress = null; this.ms = {}; this.stats = this._blankStats(); this.ending = null;
    this.trauma = 0; this.post.hurt = 0; this.post.shield = 0; this.post.flash = 0;
    this._clearStatic(); this.baseColliders = []; this._collidersDirty = true; this.refreshColliders();
    this._resetPlayer(MISSIONS[0], true); this.camYaw = 0; this.camFocus = { x: 0, z: 0 };
    this.updateCamera(0, true); this.audio.setIdle(false);
  }
  _clearStatic() { for (const m of this.staticMeshes) this.renderer.deleteMesh(m); this.staticMeshes = []; }
  _groundAt(x, z) { return this.mission && this.mission.terrain ? terrainHeight(this.mission.terrain, x, z) : 0; }
  _tankPose(x, z, yaw, halfL, halfW) {
    if (this.mission && this.mission.terrain) return terrainPose(this.mission.terrain, x, z, yaw, halfL, halfW);
    return { y: 0, normal: this._up };
  }
  setCamera(mode) {
    if (!CAMERA_INFO[mode]) return false;
    if (mode === this.camMode) return true;
    if (this.camReady && this.state !== 'menu') {
      this._camFrom = { eye: this.cam.eye.slice(), target: this.cam.target.slice(), up: this.camUp.slice() };
      this._camBlend = 1;
    }
    this.camMode = mode;
    return true;
  }

  setRole(role) {
    if (role === 'pilote' || role === 'canonnier' || role === 'equipage' || role === 'operateur') {
      if (this.role !== role) this.commandMode = null;
      this.role = role;
    }
    return this.role;
  }
  // Rôle OPÉRATEUR : le bouton arme un ordre, le clic suivant sur l'arène le désigne.
  setCommand(kind) {
    this.commandMode = this.commandMode === kind ? null : kind;
    return this.commandMode;
  }

  startMission(id) {
    const mission = MISSION_BY_ID[id] || MISSIONS[0];
    this.mission = mission; this.missionId = mission.id; this.state = 'playing'; this.ending = null;
    this.clock = 0; this.time = 0; this.enemies = []; this.bullets = []; this.pickups = []; this.particles = [];
    this.trauma = 0; this.post.hurt = 0; this.post.shield = 0; this.post.flash = 0; this.stats = this._blankStats();
    this.relay = null; this.fortress = null; this.ms = { spawned: 0, spawnTimer: 0, elapsed: 0, timeLeft: 0, wave: 1, pylonsAlive: 0 };
    this._clearStatic(); this.baseColliders = [];
    for (const o of mission.obstacles) this.baseColliders.push({ ...o, y0: o.y || 0, kind: 'cover' });
    if (mission.type === 'assault') this._addFortressColliders(mission);
    this._collidersDirty = true;
    // Static geometry
    if (mission.terrain) this.staticMeshes.push(this.renderer.createMesh(buildTerrainMesh(mission.terrain)));
    const b = buildObstacleField(mission.obstacles); this.staticMeshes.push(this.renderer.createMesh(b));
    if (mission.type === 'assault') this.staticMeshes.push(this.renderer.createMesh(buildFortressMesh(mission.turrets)));
    this._resetPlayer(mission); this.camYaw = this.player.yaw; this.camFocus = { x: this.player.x, z: this.player.z };
    for (const pk of mission.pickups) this._makePickup(pk.x, pk.z, pk.type);
    if (mission.type === 'defend') {
      this.relay = { ...mission.relay, hp: mission.relayHp, maxHp: mission.relayHp, alive: true, flash: 0 };
      this.ms.timeLeft = mission.duration; this.ms.spawnTimer = 1.6;
    } else if (mission.type === 'assault') {
      this.fortress = {
        pylons: mission.pylons.map((p, i) => ({ x: p.x, z: p.z, hp: mission.pylonHp, maxHp: mission.pylonHp, alive: true, flash: 0, phase: i * 1.1 })),
        core: { ...mission.core, hp: mission.core.hp, maxHp: mission.core.hp, alive: true, flash: 0, shieldFlash: 0 }
      };
      this.ms.pylonsAlive = this.fortress.pylons.length; this.ms.spawnTimer = 3.0;
      for (const t of mission.turrets) this._spawnEnemy('turret', t.x, t.z, true);
    }
    this.refreshColliders();
    if (mission.type === 'eliminate') {
      while (this.activeTanks() < mission.activeMax && this.ms.spawned < mission.target) {
        if (!this._spawnAtPoint(mission.pool[this.ms.spawned % mission.pool.length])) break;
        this.ms.spawned++;
      }
      this.ms.spawnTimer = 0.7;
    }
    this.updateCamera(0, true);
    this.audio.setIdle(true);
    this.audio.setPaused(false);
    const kinds = { eliminate: 'ESCARMOUCHE', defend: 'SIÈGE', assault: 'ASSaut' };
    this.hud.banner(mission.name.toUpperCase(), 'start', 2300);
    this.hud.feed(mission.objective, 'info');
    if (mission.type === 'defend') this.hud.feed('Les hostiles ciblent le réacteur. Restez entre eux et lui.', 'info');
  }
  _addFortressColliders(m) {
    const add = (x, z, hx, hz, h = 8, kind = 'cover') => this.baseColliders.push({ x, z, hx, hz, h, kind });
    add(0, 43, 22.7, 1.2, 8, 'wall');
    for (const s of [-1, 1]) {
      add(s * 21.5, 33.5, 1.2, 11, 8, 'wall');
      add(s * 15, 28, 6.5, 1.2, 5, 'wall');
      add(s * 8.5, 28, 1.1, 1.5, 9.6, 'wall');
      add(s * 21.5, 24.5, 2.4, 2.4, 11, 'wall');
      add(s * 21.5, 42.5, 2.4, 2.4, 11, 'wall');
    }
    add(0, 36.5, 4.7, 4.7, 1.25, 'cover');
    for (const t of m.turrets) add(t.x, t.z, 1.9, 1.9, 5, 'cover');
  }
  refreshColliders() {
    const list = this.baseColliders.slice();
    if (this.relay && this.relay.alive) list.push({ x: this.relay.x, z: this.relay.z, hx: 2.7, hz: 2.7, h: 5, kind: 'relay', ref: this.relay });
    if (this.fortress) for (const p of this.fortress.pylons) if (p.alive) list.push({ x: p.x, z: p.z, hx: 1.8, hz: 1.8, h: 7, kind: 'pylon', ref: p });
    this.frameColliders = list; this._collidersDirty = false;
  }

  /* ---------------- Pickups ---------------- */
  _makePickup(x, z, type) {
    this.pickups.push({ x, y: this._groundAt(x, z), z, type, age: rand(0, 3), phase: rand(0, TAU), r: 1.9 });
    this._ringBurst(x, z, PICKUP_COLORS[type], 10, 2.5, 0.5);
  }
  _randomPickupType() { const r = Math.random(); return r < 0.30 ? 'repair' : r < 0.56 ? 'cannon' : r < 0.78 ? 'armor' : 'motor'; }
  _dropPickup(e) {
    if (Math.random() > this.mission.dropChance) return;
    const type = this._randomPickupType();
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * TAU, d = i === 0 ? 0 : rand(2.5, 5.5), x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d;
      if (this._isFreeSpot(x, z, 1.5, true)) { this._makePickup(x, z, type); return; }
    }
  }
  _isFreeSpot(x, z, r, avoidTanks = true) {
    if (Math.abs(x) > this.mission.half - r || Math.abs(z) > this.mission.half - r) return false;
    for (const c of this.frameColliders) if (pointInAABB(x, z, c, r)) return false;
    if (avoidTanks) {
      if (this.player.alive && Math.hypot(x - this.player.x, z - this.player.z) < r + this.player.radius + 1.5) return false;
      for (const e of this.enemies) if (e.alive && Math.hypot(x - e.x, z - e.z) < r + e.radius + 0.6) return false;
      for (const pk of this.pickups) if (Math.hypot(x - pk.x, z - pk.z) < 2.5) return false;
    }
    return true;
  }
  _applyPickup(type) {
    const p = this.player, u = p.upgrades, C = PICKUP_COLORS[type]; let msg = '', tone = 'pickup';
    if (type === 'cannon') {
      if (u.cannon < 3) { u.cannon++; this._rebuildTurret(); msg = `CANON AMÉLIORÉ · MK ${u.cannon + 1}`; } else { this.stats.score += 150; msg = 'CANON AU MAX · +150'; }
    } else if (type === 'armor') {
      if (u.armor < 3) { u.armor++; this._rebuildHull(); p.hp = Math.min(p.maxHp, p.hp + 28); msg = `BLINDAGE RENFORCÉ · MK ${u.armor + 1}`; } else { this.stats.score += 150; msg = 'BLINDAGE AU MAX · +150'; }
    } else if (type === 'motor') {
      if (u.motor < 3) { u.motor++; msg = `MOTEUR SURVOLTÉ · MK ${u.motor + 1}`; } else { this.stats.score += 150; msg = 'MOTEUR AU MAX · +150'; }
    } else {
      if (p.repairKits < 4) { p.repairKits++; msg = `KIT DE NANITES +1 · ${p.repairKits}/4`; }
      else if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + 30); msg = 'KIT PLEIN · +30 PV'; }
      else { this.stats.score += 100; msg = 'BLINDAGE INTACT · +100'; }
    }
    this._recalcPlayer(); this.stats.pickups++; this.stats.score += 25;
    this.audio.pickup(); this.hud.feed(msg, 'bonus'); this.hud.addFloat(p.x, p.y + 3.6, p.z, 'BONUS ' + PICKUP_LABEL[type], 'pickup');
    this._ringBurst(p.x, p.z, C, 20, 4.5, 0.5); this._burst(p.x, 1.6, p.z, C, 16, 5, 0.28, 0.5, 1);
    this.input?.rumble(0.2, 0.05, 45);
  }

  /* ---------------- Enemies ---------------- */
  activeTanks() { let n = 0; for (const e of this.enemies) if (e.alive && !e.isTurret) n++; return n; }
  _spawnEnemy(kind, x, z, isTurret = false) {
    const d = ENEMY_DEFS[kind], target = this.relay && this.mission.type === 'defend' ? this.relay : this.player;
    const yaw = Math.atan2(target.x - x, target.z - z);
    const e = {
      kind, name: d.name, x, z, y: isTurret ? 1.36 : this._groundAt(x, z), yaw, turretWorld: yaw, hp: d.hp, maxHp: d.hp, alive: true, isTurret,
      scale: d.scale, radius: d.radius, pivot: d.pivot, barrelY: d.barrelY, speed: d.speed, turnSpeed: d.turn, turretSpeed: d.turretSpeed,
      damage: d.damage, fireCooldown: d.fireCooldown, fireTimer: rand(0.9, 2.2), range: d.range, shellSpeed: d.shellSpeed,
      score: d.score, color: d.color, spread: d.spread, lead: d.lead, explode: d.explode,
      hitFlash: 0, aggro: 0, orbitDir: Math.random() < 0.5 ? -1 : 1, orbitTimer: rand(3, 6), moveSpeed: 0, stuck: 0, moveAngle: yaw, normal: this._up
    };
    if (!isTurret) {
      const pose = this._tankPose(x, z, yaw, 2.0 * d.scale, 1.5 * d.scale);
      e.y = pose.y; e.normal = pose.normal;
    }
    this.enemies.push(e);
    this._ringBurst(x, z, d.color, 14, 3.2, 0.4); this.audio.spawn();
    return e;
  }
  _spawnAtPoint(kind, avoidPlayer = 24) {
    const m = this.mission, pts = m.spawnPoints, r = ENEMY_DEFS[kind].radius;
    const order = []; for (let i = 0; i < pts.length; i++) order.push((this.ms.spawned + i) % pts.length);
    if (Math.random() < 0.45) order.sort(() => Math.random() - 0.5);
    const far = [], any = [];
    for (const idx of order) {
      const [x, z] = pts[idx];
      if (!this._isFreeSpot(x, z, r + 0.5, true)) continue;
      any.push([x, z]);
      if (Math.hypot(x - this.player.x, z - this.player.z) >= avoidPlayer) far.push([x, z]);
    }
    const pool = far.length ? far : any; if (!pool.length) return false;
    const [x, z] = pool[(Math.random() * pool.length) | 0];
    this._spawnEnemy(kind, x, z, false); return true;
  }
  _fillEnemies(dt) {
    const m = this.mission, ms = this.ms; ms.spawnTimer -= dt;
    if (m.type === 'eliminate') {
      if (ms.spawned >= m.target) return;
      if (this.activeTanks() < m.activeMax && ms.spawnTimer <= 0) {
        if (this._spawnAtPoint(m.pool[ms.spawned % m.pool.length])) { ms.spawned++; ms.spawnTimer = m.spawnInterval; } else ms.spawnTimer = 0.4;
      }
    } else if (m.type === 'defend') {
      const cap = 2 + Math.min(2, Math.floor(ms.elapsed / 26));
      if (ms.timeLeft > 4 && ms.spawned < 24 && this.activeTanks() < cap && ms.spawnTimer <= 0) {
        const kind = m.pool[ms.spawned % m.pool.length];
        if (this._spawnAtPoint(kind, 20)) { ms.spawned++; ms.spawnTimer = Math.max(2.3, m.spawnInterval - ms.elapsed * 0.022); } else ms.spawnTimer = 0.5;
      }
    } else {
      if (ms.spawned < 30 && this.activeTanks() < 2 && ms.spawnTimer <= 0) {
        const kind = m.pool[ms.spawned % m.pool.length];
        if (this._spawnAtPoint(kind, 26)) { ms.spawned++; ms.spawnTimer = m.spawnInterval; } else ms.spawnTimer = 1.0;
      }
    }
  }
  _updateEnemy(e, dt) {
    const p = this.player, m = this.mission, def = ENEMY_DEFS[e.kind];
    let targetPlayer = true;
    if (m.type === 'defend') {
      targetPlayer = e.aggro > 0 || Math.hypot(p.x - e.x, p.z - e.z) < 12.5;
      if (!this.relay || !this.relay.alive) targetPlayer = true;
    }
    const target = targetPlayer ? p : this.relay;
    if (!target) return;
    const tx = target.x, tz = target.z, ty = targetPlayer ? p.y + 1.8 : 2.0;
    const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz) || 0.001;
    const leadT = (dist / e.shellSpeed) * e.lead;
    const aimX = tx + (targetPlayer ? Math.sin(p.yaw) * p.speed * leadT : 0);
    const aimZ = tz + (targetPlayer ? Math.cos(p.yaw) * p.speed * leadT : 0);
    const aimAngle = Math.atan2(aimX - e.x, aimZ - e.z);
    e.turretWorld = turnToward(e.turretWorld, aimAngle, e.turretSpeed * dt);
    const muzzleY = e.y + (e.pivot + e.barrelY) * e.scale;
    if (!e.isTurret) {
      // Orbital positioning around the target
      const orbit = targetPlayer ? 20 : 17;
      let mx = 0, mz = 0;
      if (dist > orbit + 4) { mx += dx / dist; mz += dz / dist; }
      else if (dist < orbit - 7) { mx -= dx / dist; mz -= dz / dist; }
      mx += (-dz / dist) * e.orbitDir * 0.7; mz += (dx / dist) * e.orbitDir * 0.7;
      // Avoid obstacles
      for (const c of this.frameColliders) {
        const cx = clamp(e.x, c.x - c.hx, c.x + c.hx), cz = clamp(e.z, c.z - c.hz, c.z + c.hz);
        let ox = e.x - cx, oz = e.z - cz; const margin = e.radius + 3.4, d = Math.hypot(ox, oz);
        if (d < margin) {
          if (d < 1e-3) { ox = dx / dist; oz = dz / dist; }
          const w = (margin - Math.max(d, 0.001)) / margin, len = Math.max(d, 0.001);
          mx += ox / len * w * 2.4; mz += oz / len * w * 2.4;
        }
      }
      const ml = Math.hypot(mx, mz); if (ml < 1e-4) { mx = dx / dist; mz = dz / dist; } else { mx /= ml; mz /= ml; }
      const desiredYaw = Math.atan2(mx, mz);
      e.yaw = turnToward(e.yaw, desiredYaw, e.turnSpeed * dt);
      const align = Math.cos(angleDiff(desiredYaw, e.yaw));
      const wantSpeed = Math.pow(Math.max(0, align), 1.4) * e.speed;
      e.moveSpeed = damp(e.moveSpeed, wantSpeed, 3.0, dt);
      e.x += Math.sin(e.yaw) * e.moveSpeed * dt; e.z += Math.cos(e.yaw) * e.moveSpeed * dt;
      if (this._resolveTank(e, e.radius)) { e.moveSpeed *= 0.55; e.stuck += dt; if (e.stuck > 2.0) { e.orbitDir *= -1; e.stuck = 0; } }
      else e.stuck = Math.max(0, e.stuck - dt);
      const pose = this._tankPose(e.x, e.z, e.yaw, 2.0 * e.scale, 1.5 * e.scale);
      e.y = pose.y; e.normal = pose.normal;
    }
    e.fireTimer -= dt;
    if (this.ending || !p.alive) return;
    if (e.fireTimer <= 0 && dist <= e.range && Math.abs(angleDiff(aimAngle, e.turretWorld)) < 0.13) {
      if (this._hasLineOfSight(e.x, muzzleY, e.z, aimX, ty, aimZ, targetPlayer ? 'player' : 'relay', e)) this._enemyFire(e, target, aimX, aimZ, muzzleY);
    }
  }
  _hasLineOfSight(sx, sy, sz, tx, ty, tz, targetKind, shooter) {
    const p0 = [sx, sy, sz], p1 = [tx, ty, tz];
    for (const c of this.frameColliders) {
      if (c.kind === 'relay' && targetKind === 'relay') continue;
      if (shooter && pointInAABB(shooter.x, shooter.z, c, 2.9)) continue;
      const t = segmentAABB(p0, p1, c);
      if (t >= 0 && t < 0.985) return false;
    }
    return true;
  }
  _enemyFire(e, target, aimX, aimZ, muzzleY) {
    const ty = target === this.player ? target.y + 1.8 : 2.0, tx = aimX, tz = aimZ;
    let dx = tx - e.x, dy = ty - muzzleY, dz = tz - e.z; const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
    const err = (Math.random() - 0.5) * e.spread * (1 + len / 60);
    const cs = Math.cos(err), sn = Math.sin(err), nx = dx * cs + dz * sn, nz = dz * cs - dx * sn;
    const sp = e.shellSpeed, ox = e.x + dx * 2.5, oy = muzzleY, oz = e.z + dz * 2.5;
    this.bullets.push({ fromPlayer: false, owner: e, x: ox, y: oy, z: oz, px: ox, py: oy, pz: oz, vx: nx * sp, vy: dy * sp, vz: nz * sp, life: e.range / sp + 0.5, damage: e.damage, color: e.color, dead: false, trail: 1.35 });
    e.fireTimer = e.fireCooldown * rand(0.86, 1.18);
    this._burst(ox, oy, oz, e.color, 6, 5, 0.24, 0.16, 0);
    this.audio.enemyFire(clamp(1 - Math.hypot(e.x - this.player.x, e.z - this.player.z) / 65, 0.15, 1));
  }
  _updateEnemies(dt) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5.5);
      if (this.ending) continue;
      this._updateEnemy(e, dt);
    }
  }
  _separateTanks() {
    const tanks = [];
    if (this.player.alive) tanks.push(this.player);
    for (const e of this.enemies) if (e.alive && !e.isTurret) tanks.push(e);
    for (let i = 0; i < tanks.length; i++) for (let j = i + 1; j < tanks.length; j++) {
      const a = tanks[i], b = tanks[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.radius + b.radius;
      if (d > 1e-4 && d < min) { const push = (min - d) / 2, ux = dx / d, uz = dz / d; a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push; a.speed *= 0.8; if (b.moveSpeed !== undefined) b.moveSpeed *= 0.8; }
    }
    for (const t of tanks) this._resolveTank(t, t.radius);
  }
  _resolveTank(ent, r) {
    const half = this.mission ? this.mission.half : 38; let hit = false;
    for (let iter = 0; iter < 2; iter++) {
      for (const c of this.frameColliders) {
        const cx = clamp(ent.x, c.x - c.hx, c.x + c.hx), cz = clamp(ent.z, c.z - c.hz, c.z + c.hz);
        let dx = ent.x - cx, dz = ent.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          hit = true;
          if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; ent.x += dx / d * push; ent.z += dz / d * push; }
          else {
            const px = (c.hx + r) - Math.abs(ent.x - c.x), pz = (c.hz + r) - Math.abs(ent.z - c.z);
            if (px < pz) ent.x += (ent.x >= c.x ? 1 : -1) * px; else ent.z += (ent.z >= c.z ? 1 : -1) * pz;
          }
        }
      }
    }
    const lim = half - r - 0.3;
    if (ent.x < -lim) { ent.x = -lim; hit = true; } else if (ent.x > lim) { ent.x = lim; hit = true; }
    if (ent.z < -lim) { ent.z = -lim; hit = true; } else if (ent.z > lim) { ent.z = lim; hit = true; }
    return hit;
  }

  /* ---------------- Player ---------------- */
  _updatePlayer(dt, ctrl) {
    const p = this.player; if (!p.alive) return;
    if (this.role !== 'operateur') this.commandMode = null;
    p.fireCooldown = Math.max(0, p.fireCooldown - dt); p.shieldCooldown = Math.max(0, p.shieldCooldown - dt);
    p.invuln = Math.max(0, p.invuln - dt); p.shieldTime = Math.max(0, p.shieldTime - dt);
    p.recoil = damp(p.recoil, 0, 15, dt); p.hitFlash = damp(p.hitFlash, 0, 11, dt);
    if (ctrl.shield && p.shieldCooldown <= 0) {
      p.shieldTime = p.shieldDuration; p.shieldCooldown = p.shieldMaxCooldown; this.audio.shieldOn();
      this._ringBurst(p.x, p.z, COL.shield, 22, 3.6, 0.7); this.hud.feed('PHASE ACTIVÉE · 3,5 S D’INVULNÉRABILITÉ', 'shield');
      this.input?.rumble(0.3, 0.1, 80);
    }
    // Trois rôles : pilote (IA tourelle), canonnier (IA pilote), équipage (aucune IA).
    const isPilot = this.role === 'pilote';
    const turretInput = ctrl.turret || 0;
    let moveInput = 0, turnInput = 0, wantFire = false;
    // Commandes progressives : le moteur, la direction et la tourelle montent et redescendent en douceur.
    const curve = (v) => { v = clamp(v || 0, -1, 1); return Math.sign(v) * Math.pow(Math.abs(v), 1.35); };
    const ramp = (cur, target, up, down) => {
      cur = cur || 0;
      const rising = target !== 0 && (cur === 0 || Math.sign(target) !== Math.sign(cur) || Math.abs(target) > Math.abs(cur));
      return damp(cur, target, rising ? up : down, dt);
    };
    const aimHit = ctrl.aim ? this.screenToGround(ctrl.aim.x, ctrl.aim.y, p.y) : null;
    if (this.role === 'operateur') {
      // Souris uniquement : ordre de déplacement, puis cible à tirer.
      if (ctrl.click && this.commandMode) {
        const pt = ctrl.aim || { x: this.input ? this.input.mouse.x : this.viewW / 2, y: this.input ? this.input.mouse.y : this.viewH / 2 };
        if (this.commandMode === 'move') {
          const hit = this.screenToGround(pt.x, pt.y, p.y), lim = (this.mission ? this.mission.half : 38) - 4;
          if (hit && Math.abs(hit.x) < lim && Math.abs(hit.z) < lim) {
            p.order = { x: hit.x, z: hit.z };
            this.hud.feed('DESTINATION DÉSIGNÉE', 'info'); this.audio.uiClick();
          }
        } else {
          const pick = this._pickTarget(pt.x, pt.y);
          if (pick) { p.target = pick; this.hud.feed('CIBLE DÉSIGNÉE · ' + pick.label, 'info'); this.audio.uiClick(); }
          else this.hud.feed('AUCUNE CIBLE SOUS LE CURSEUR', 'info');
        }
        this.commandMode = null;
      }
      if (p.target && !this._targetAlive(p.target)) p.target = null;
      if (p.order) {
        const dx = p.order.x - p.x, dz = p.order.z - p.z;
        if (Math.hypot(dx, dz) < 2.8) { p.order = null; this.hud.feed('POSITION ATTEINTE', 'info'); }
        else { const st = this._steerOrder(p, p.order.x, p.order.z); moveInput = st.move; turnInput = st.turn; }
      }
      p.aim = ramp(p.aim, 0, 6.0, 6.0);
      wantFire = this._operatorTurret(dt, p).fire;
    } else if (isPilot) {
      // Le joueur conduit ; le canonnier IA vise et tire.
      moveInput = ctrl.move; turnInput = ctrl.turn;
      if (aimHit) {
        // Pilotage à la souris : le tank pivote vers le curseur et avance dès qu'il est aligné.
        const dx = aimHit.x - p.x, dz = aimHit.z - p.z, dist = Math.hypot(dx, dz), err = angleDiff(Math.atan2(dx, dz), p.yaw);
        turnInput = clamp(err * 2.6, -1, 1);
        moveInput = dist > 4.2 && Math.abs(err) < 1.2 ? clamp(dist / 8, 0.35, 1) * Math.max(0.25, Math.cos(err)) : 0;
      }
      p.aim = ramp(p.aim, 0, 6.0, 6.0);
      wantFire = this._aiTurret(dt, p).fire;
    } else {
      // Le joueur vise et tire. La tourelle suit le char : elle tourne avec lui.
      if (aimHit) {
        const desired = angleDiff(Math.atan2(aimHit.x - p.x, aimHit.z - p.z), p.yaw);
        p.turretYaw = normAngle(turnToward(p.turretYaw, desired, p.turretRate * dt));
        p.aim = ramp(p.aim, 0, 6.0, 6.0);
      } else {
        p.aim = ramp(p.aim, curve(turretInput), 4.4, 6.0);
        if (Math.abs(p.aim) > 0.002) p.turretYaw = normAngle(p.turretYaw + p.aim * p.turretRate * 0.82 * dt);
      }
      if (this.role === 'canonnier') {
        // Le pilote IA conduit.
        const drive = this._aiDrive(dt, p);
        moveInput = drive.move; turnInput = drive.turn;
      } else {
        // Équipage : le joueur conduit aussi le char.
        moveInput = ctrl.move; turnInput = ctrl.turn;
        if (aimHit) {
          const dx = aimHit.x - p.x, dz = aimHit.z - p.z, dist = Math.hypot(dx, dz), err = angleDiff(Math.atan2(dx, dz), p.yaw);
          turnInput = clamp(err * 2.6, -1, 1);
          moveInput = dist > 4.2 && Math.abs(err) < 1.2 ? clamp(dist / 8, 0.35, 1) * Math.max(0.25, Math.cos(err)) : 0;
        }
      }
      wantFire = !!ctrl.fire;
    }
    p.throttle = ramp(p.throttle, curve(moveInput), 2.0 + 0.4 * Math.abs(moveInput), 3.0);
    p.steer = ramp(p.steer, curve(turnInput), 3.0 + 0.4 * Math.abs(turnInput), 4.6);
    let fired = false;
    if (wantFire && p.fireCooldown <= 0) { p.repairing = false; this._firePlayerShell(); fired = true; }
    if (ctrl.repairHeld && !fired && p.hp < p.maxHp && (p.repairRemaining > 0 || p.repairKits > 0)) {
      if (!p.repairing) { if (p.repairRemaining <= 0) { p.repairKits--; p.repairRemaining = 40; this.audio.repairStart(); } p.repairing = true; }
      const heal = Math.min(38 * dt, p.repairRemaining, p.maxHp - p.hp);
      p.hp = Math.min(p.maxHp, p.hp + heal); p.repairRemaining -= heal; this.stats.healed += heal;
      if (p.hp >= p.maxHp - 0.02) { p.hp = p.maxHp; p.repairRemaining = 0; p.repairing = false; this.hud.feed('BLINDAGE AU MAXIMUM', 'heal'); }
      else if (p.repairRemaining <= 0.02) { p.repairRemaining = 0; p.repairing = false; }
      if (Math.random() < dt * 26) this._addParticle(p.x + rand(-1.4, 1.4), p.y + rand(0.3, 2.3), p.z + rand(-1.4, 1.4), rand(-0.3, 0.3), rand(1.6, 3.2), rand(-0.3, 0.3), 0.55, 0.26, COL.pickupRepair, 0, 1);
    } else p.repairing = false;
    const slow = p.repairing ? 0.4 : 1;
    const throttle = p.throttle;
    const targetSpeed = (throttle >= 0 ? throttle * p.speedMax : throttle * p.speedMax * 0.62) * slow;
    p.speed = damp(p.speed, targetSpeed, Math.abs(throttle) > 0.02 ? 2.6 : 3.6, dt);
    p.yaw = normAngle(p.yaw + p.steer * p.turnRate * dt * (p.repairing ? 0.7 : 1));
    p.lastMoveInput = throttle;
    p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt;
    if (this._resolveTank(p, p.radius)) p.speed *= 0.7;
    const pose = this._tankPose(p.x, p.z, p.yaw, 1.9, 1.55);
    p.y = pose.y; p.normal = pose.normal;
    if (Math.abs(p.speed) > 3 && Math.random() < dt * 24) {
      this._addParticle(p.x - Math.sin(p.yaw) * 1.9 + rand(-1.2, 1.2), p.y + 0.16, p.z - Math.cos(p.yaw) * 1.9 + rand(-1.0, 1.0), rand(-0.5, 0.5), rand(0.5, 1.4), rand(-0.5, 0.5) - Math.cos(p.yaw), 0.55, 0.18, [0.1, 0.45, 0.85], 0, 1.4);
    }
  }
  // IA canonnier (joueur pilote) : choisit une cible, oriente la tourelle et tire.
  _aiTurret(dt, p) {
    let tx = 0, tz = 0, ty = 1.8, bestScore = Infinity, found = false;
    const pick = (x, z, y, boost) => {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 2 || d > 58) return;
      const s = d * boost;
      if (s < bestScore) { bestScore = s; tx = x; tz = z; ty = y; found = true; }
    };
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z), lt = d / 74 * 0.9;
      pick(e.x + Math.sin(e.yaw) * e.moveSpeed * lt, e.z + Math.cos(e.yaw) * e.moveSpeed * lt, e.isTurret ? e.y + 2.2 : e.y + 1.7 * e.scale + 0.3, 0.85);
    }
    if (this.fortress) {
      const f = this.fortress;
      if (f.pylons.some(py => py.alive)) for (const py of f.pylons) if (py.alive) pick(py.x, py.z, 3.4, 1.0);
      else if (f.core.alive) pick(f.core.x, f.core.z, f.core.y, 0.95);
    }
    if (!found) { p.aim = 0; return { fire: false }; }
    const worldAim = Math.atan2(tx - p.x, tz - p.z);
    p.turretYaw = normAngle(turnToward(p.turretYaw, angleDiff(worldAim, p.yaw), p.turretRate * dt));
    const dist = Math.hypot(tx - p.x, tz - p.z);
    const aligned = Math.abs(angleDiff(worldAim, p.yaw + p.turretYaw)) < 0.055;
    if (!aligned || dist > 52 || dist < 3) return { fire: false };
    const p0 = [p.x, p.y + 2.13, p.z], p1 = [tx, ty, tz];
    for (const c of this.frameColliders) {
      if (pointInAABB(tx, tz, c, 2.2) || pointInAABB(p.x, p.z, c, 2.9)) continue;
      const t = segmentAABB(p0, p1, c);
      if (t >= 0 && t < 0.985) return { fire: false };
    }
    return { fire: true };
  }

  // Cible désignée à la souris : ennemi, pylône ou cœur de la forteresse.
  _pickTarget(sx, sy) {
    let best = null, bestD = 46;
    const test = (kind, ref, x, y, z, label) => {
      const pr = this.project(x, y, z); if (!pr.visible) return;
      const d = Math.hypot(pr.x - sx, pr.y - sy);
      if (d < bestD) { bestD = d; best = { kind, ref, label }; }
    };
    for (const e of this.enemies) if (e.alive) test('enemy', e, e.x, e.isTurret ? e.y + 1.0 : e.y + 1.6 * e.scale, e.z, e.name);
    if (this.fortress) {
      for (const py of this.fortress.pylons) if (py.alive) test('pylon', py, py.x, 3.4, py.z, 'PYLÔNE');
      const c = this.fortress.core;
      if (c.alive && !this.fortress.pylons.some(py => py.alive)) test('core', c, c.x, c.y, c.z, 'CŒUR');
    }
    return best;
  }
  _targetAlive(t) {
    if (t.kind === 'core') return !!(this.fortress && this.fortress.core.alive && this.fortress.core === t.ref && !this.fortress.pylons.some(py => py.alive));
    return !!(t.ref && t.ref.alive);
  }
  // Tourelle de l'opérateur : oriente et tire sur la cible désignée, avec anticipation.
  _operatorTurret(dt, p) {
    const t = p.target;
    if (!t || !this._targetAlive(t)) { p.target = null; p.aim = 0; return { fire: false }; }
    let tx, ty, tz;
    if (t.kind === 'enemy') {
      const e = t.ref, d = Math.hypot(e.x - p.x, e.z - p.z), lt = d / 74 * 0.9;
      tx = e.x + Math.sin(e.yaw) * (e.moveSpeed || 0) * lt; tz = e.z + Math.cos(e.yaw) * (e.moveSpeed || 0) * lt;
      ty = e.isTurret ? e.y + 2.2 : e.y + 1.7 * e.scale + 0.3;
    } else if (t.kind === 'pylon') { tx = t.ref.x; tz = t.ref.z; ty = 3.4; }
    else { tx = t.ref.x; tz = t.ref.z; ty = t.ref.y !== undefined ? t.ref.y : 3.6; }
    const worldAim = Math.atan2(tx - p.x, tz - p.z);
    p.turretYaw = normAngle(turnToward(p.turretYaw, angleDiff(worldAim, p.yaw), p.turretRate * dt));
    const dist = Math.hypot(tx - p.x, tz - p.z);
    if (Math.abs(angleDiff(worldAim, p.yaw + p.turretYaw)) >= 0.055 || dist > 78 || dist < 3) return { fire: false };
    const p0 = [p.x, p.y + 2.13, p.z], p1 = [tx, ty, tz];
    for (const c of this.frameColliders) {
      if (pointInAABB(tx, tz, c, 2.2) || pointInAABB(p.x, p.z, c, 2.9)) continue;
      const hit = segmentAABB(p0, p1, c); if (hit >= 0 && hit < 0.985) return { fire: false };
    }
    return { fire: true };
  }
  // Pilotage automatique vers un point désigné, avec contournement des obstacles.
  _steerOrder(p, gx, gz) {
    const dx = gx - p.x, dz = gz - p.z, dist = Math.hypot(dx, dz) || 0.001, dirX = dx / dist, dirZ = dz / dist;
    let mx = dirX, mz = dirZ;
    for (const c of this.frameColliders) {
      const cx = clamp(p.x, c.x - c.hx, c.x + c.hx), cz = clamp(p.z, c.z - c.hz, c.z + c.hz);
      let ox = p.x - cx, oz = p.z - cz; const margin = p.radius + 3.6, d = Math.hypot(ox, oz);
      if (d < margin) {
        if (d < 1e-3) { ox = -dirZ; oz = dirX; }
        const w = (margin - Math.max(d, 0.001)) / margin, len = Math.max(d, 0.001);
        mx += ox / len * w * 2.6; mz += oz / len * w * 2.6;
      }
    }
    const lim = (this.mission ? this.mission.half : 38) - 6;
    if (Math.abs(p.x) > lim) mx -= Math.sign(p.x) * (Math.abs(p.x) - lim) * 0.4;
    if (Math.abs(p.z) > lim) mz -= Math.sign(p.z) * (Math.abs(p.z) - lim) * 0.4;
    const ml = Math.hypot(mx, mz); if (ml < 1e-4) { mx = dirX; mz = dirZ; } else { mx /= ml; mz /= ml; }
    const err = angleDiff(Math.atan2(mx, mz), p.yaw);
    return { move: Math.abs(err) < 1.4 ? clamp(Math.cos(err) * 1.15, 0, 1) : 0, turn: clamp(err * 2.4, -1, 1) };
  }

  // IA pilote (joueur canonnier) : conduit le char vers l'ennemi ou l'objectif, en évitant les obstacles.
  _aiDrive(dt, p) {
    let gx = null, gz = null, orbit = 20, near = null, nearScore = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.isTurret) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      const score = this.mission?.type === 'defend' && this.relay?.alive ? d + 0.7 * Math.hypot(e.x - this.relay.x, e.z - this.relay.z) : d;
      if (score < nearScore) { nearScore = score; near = e; }
    }
    if (near && nearScore < 42) { gx = near.x; gz = near.z; orbit = 19; }
    else if (this.fortress) {
      const f = this.fortress, py = f.pylons.find(x => x.alive);
      if (py) { gx = py.x; gz = py.z; orbit = 26; }
      else if (f.core.alive) { gx = f.core.x; gz = f.core.z; orbit = 24; }
      else if (near) { gx = near.x; gz = near.z; orbit = 19; }
    } else if (near) { gx = near.x; gz = near.z; orbit = 19; }
    else if (this.relay?.alive) { gx = this.relay.x; gz = this.relay.z; orbit = 12; }
    if (gx === null) return { move: 0, turn: 0 };
    const dx = gx - p.x, dz = gz - p.z, dist = Math.hypot(dx, dz) || 0.001, dirX = dx / dist, dirZ = dz / dist;
    let mx = 0, mz = 0;
    if (dist > orbit + 4) { mx += dirX; mz += dirZ; }
    else if (dist < orbit - 6) { mx -= dirX; mz -= dirZ; }
    mx += -dirZ * p.aiOrbitDir * 0.8; mz += dirX * p.aiOrbitDir * 0.8;
    // Éviter les obstacles et les structures.
    for (const c of this.frameColliders) {
      const cx = clamp(p.x, c.x - c.hx, c.x + c.hx), cz = clamp(p.z, c.z - c.hz, c.z + c.hz);
      let ox = p.x - cx, oz = p.z - cz; const margin = p.radius + 3.6, d = Math.hypot(ox, oz);
      if (d < margin) {
        if (d < 1e-3) { ox = dirX; oz = dirZ; }
        const w = (margin - Math.max(d, 0.001)) / margin, len = Math.max(d, 0.001);
        mx += ox / len * w * 2.6; mz += oz / len * w * 2.6;
      }
    }
    // Rester à l'intérieur de l'arène.
    const lim = (this.mission ? this.mission.half : 38) - 6;
    if (Math.abs(p.x) > lim) mx -= Math.sign(p.x) * (Math.abs(p.x) - lim) * 0.4;
    if (Math.abs(p.z) > lim) mz -= Math.sign(p.z) * (Math.abs(p.z) - lim) * 0.4;
    const ml = Math.hypot(mx, mz); if (ml < 1e-4) { mx = dirX; mz = dirZ; } else { mx /= ml; mz /= ml; }
    const err = angleDiff(Math.atan2(mx, mz), p.yaw);
    p.aiOrbitTimer -= dt;
    if (p.aiOrbitTimer <= 0) { p.aiOrbitTimer = rand(3, 6); if (Math.random() < 0.45) p.aiOrbitDir *= -1; }
    return { move: Math.abs(err) < 1.5 ? clamp(Math.cos(err) * 1.15, 0, 1) : 0, turn: clamp(err * 2.4, -1, 1) };
  }

  _firePlayerShell() {
    const p = this.player, tw = p.yaw + p.turretYaw, dx = Math.sin(tw), dz = Math.cos(tw);
    const tip = 3.42 + 0.35 * p.upgrades.cannon, ox = p.x + dx * tip, oy = p.y + 2.13, oz = p.z + dz * tip, sp = 74;
    this.bullets.push({ fromPlayer: true, owner: p, x: ox, y: oy, z: oz, px: ox, py: oy, pz: oz, vx: dx * sp, vy: 0, vz: dz * sp, life: 1.42, damage: p.damage, color: [0.35, 0.95, 1.0], dead: false, trail: 1.9 });
    p.fireCooldown = p.fireInterval; p.recoil = 0.28; this.stats.shots++;
    this._burst(ox, oy, oz, [0.6, 0.95, 1.0], 10, 8, 0.28, 0.18, 0);
    this.audio.cannon(1); this.trauma = Math.min(1, this.trauma + 0.2); this.input?.rumble(0.45, 0.12, 65);
  }
  damagePlayer(raw) {
    if (this.state !== 'playing' || this.ending || !this.player.alive) return;
    const p = this.player;
    if (p.shieldTime > 0) {
      this.post.shield = Math.min(1, this.post.shield + 0.4); this._burst(p.x, 1.8, p.z, COL.shield, 10, 6, 0.3, 0.32, 0);
      this.audio.shieldBlock();     this.hud.addFloat(p.x, p.y + 3.3, p.z, 'BLOQUÉ', 'shield'); this.trauma = Math.min(1, this.trauma + 0.07); return;
    }
    if (p.invuln > 0) return;
    const dmg = raw * (1 - 0.10 * p.upgrades.armor);
    p.hp = Math.max(0, p.hp - dmg); p.invuln = 0.07; this.stats.damageTaken += dmg; p.hitFlash = 1;
    this.post.hurt = Math.min(1, this.post.hurt + 0.65); this.trauma = Math.min(1, this.trauma + 0.38);
    this.audio.playerHit(); this.input?.rumble(0.85, 0.7, 170);
    this.hud.addFloat(p.x, p.y + 3.3, p.z, '-' + Math.round(dmg), 'hurt');
    this._burst(p.x, 1.8, p.z, [1, 0.3, 0.35], 9, 6, 0.26, 0.3, 4);
    if (p.hp <= 0) { p.alive = false; this._explode(p.x, 1.4, p.z, COL.player, true); this._explode(p.x, 1.0, p.z, [1, 0.55, 0.25], false); this.audio.explosion(true, 1); this.triggerEnd('defeat', 'Tank détruit'); }
  }

  /* ---------------- Damage & destruction ---------------- */
  damageEnemy(e, raw, hx, hy, hz) {
    if (!e.alive) return;
    e.hp = Math.max(0, e.hp - raw); e.hitFlash = 1; e.aggro = 9; this.stats.damageDealt += raw;
    this.hud.addFloat(e.x, (e.isTurret ? e.y + 3.3 : e.y + 3.5 * e.scale + 0.4), e.z, String(Math.round(raw)), 'hit');
    this._burst(hx, hy, hz, [1, 0.86, 0.42], 8, 9, 0.25, 0.24, 5);
    this.audio.hitEnemy(clamp(1 - Math.hypot(e.x - this.player.x, e.z - this.player.z) / 55, 0.2, 1));
    if (e.hp <= 0) this._killEnemy(e);
  }
  _killEnemy(e) {
    if (!e.alive) return; e.alive = false; e.hp = 0; this.stats.kills++; this.stats.score += e.score;
    const big = e.kind === 'heavy' || e.isTurret, cy = e.isTurret ? e.y + 1.0 : 1.4;
    this._explode(e.x, cy, e.z, e.color, big); this._explode(e.x, cy, e.z, [1, 0.75, 0.3], false);
    const dist = Math.hypot(e.x - this.player.x, e.z - this.player.z);
    this.audio.explosion(big, clamp(1 - dist / 80, 0.3, 1)); this.trauma = Math.min(1, this.trauma + clamp(0.35 - dist / 180, 0.08, 0.3));
    this.hud.feed(`${e.name} DÉTRUIT · +${e.score}`, 'kill');
    if (!e.isTurret || Math.random() < 0.65) this._dropPickup(e);
    this.input?.rumble(0.3, 0.08, 55);
    if (this.mission.type === 'eliminate' && this.stats.kills >= this.mission.target) this.triggerEnd('victory', 'Tous les hostiles neutralisés');
  }
  damageRelay(raw, hx, hy, hz) {
    const r = this.relay; if (!r || !r.alive || this.ending) return;
    r.hp = Math.max(0, r.hp - raw); r.flash = 1; this.audio.relayHit(); this.trauma = Math.min(1, this.trauma + 0.1);
    this._burst(hx, hy, hz, COL.relay, 10, 8, 0.28, 0.3, 4); this.hud.addFloat(r.x, 5.4, r.z, '-' + Math.round(raw), 'danger');
    if (r.hp <= 0) { r.alive = false; this._explode(r.x, 2.0, r.z, COL.relay, true); this.audio.explosion(true, 1); this._collidersDirty = true; this.triggerEnd('defeat', 'Réacteur détruit'); }
  }
  damagePylon(pylon, raw, hx, hy, hz) {
    if (!pylon.alive) return;
    pylon.hp = Math.max(0, pylon.hp - raw); pylon.flash = 1; this.stats.damageDealt += raw;
    this.audio.hitEnemy(clamp(1 - Math.hypot(pylon.x - this.player.x, pylon.z - this.player.z) / 70, 0.25, 1));
    this.hud.addFloat(pylon.x, 7.5, pylon.z, String(Math.round(raw)), 'hit');
    this._burst(hx, hy, hz, COL.core, 10, 9, 0.3, 0.28, 4);
    if (pylon.hp <= 0) {
      pylon.alive = false; this.stats.score += 250; this._collidersDirty = true; this.refreshColliders();
      this._explode(pylon.x, 3.4, pylon.z, COL.fortressAccent, true); this._explode(pylon.x, 1.2, pylon.z, COL.fortress, false); this._explode(pylon.x, 6.0, pylon.z, COL.coreAccent, false);
      this.audio.explosion(true, 0.95); this.trauma = Math.min(1, this.trauma + 0.5); this.post.flash = Math.min(1, this.post.flash + 0.22);
      this.hud.feed('PYLÔNE DÉTRUIT · +250', 'kill');
      const alive = this.fortress.pylons.filter(x => x.alive).length; this.ms.pylonsAlive = alive;
      if (alive === 0) {
        this.fortress.core.shieldFlash = 1; this.audio.shieldBreak(); this._ringBurst(this.fortress.core.x, this.fortress.core.z, COL.coreAccent, 46, 6.5, 1.2);
        this.hud.banner('BOUCLIER DU CŒUR DISSIPÉ', 'boss', 2400); this.hud.feed('LE CŒUR EST EXPOSÉ · OUVREZ LE FEU', 'boss');
      } else this.hud.banner(`PYLÔNE DÉTRUIT · ${alive} RESTANT${alive > 1 ? 'S' : ''}`, 'boss', 1700);
    }
  }
  attackCore(raw, hx, hy, hz) {
    const f = this.fortress, c = f.core; if (!c.alive || this.ending) return;
    const shielded = f.pylons.some(p => p.alive);
    if (shielded) {
      c.shieldFlash = 1; this.audio.shieldBlock(); this._burst(hx, hy, hz, COL.coreAccent, 9, 8, 0.3, 0.28, 0);
      this.hud.addFloat(c.x, c.y + 2.9, c.z, 'BOUCLIER', 'shield'); return;
    }
    c.hp = Math.max(0, c.hp - raw); c.flash = 1; this.stats.damageDealt += raw; this.audio.hitEnemy(0.85);
    this._burst(hx, hy, hz, COL.core, 11, 9, 0.3, 0.3, 4); this.hud.addFloat(c.x, c.y + 2.9, c.z, String(Math.round(raw)), 'corehit');
    if (c.hp <= 0) {
      c.alive = false; this._explode(c.x, c.y, c.z, COL.core, true); this._explode(c.x, c.y, c.z, COL.coreAccent, true); this._explode(c.x, 1.4, c.z, COL.fortressAccent, true);
      this.audio.explosion(true, 1); this.triggerEnd('victory', 'Cœur de la forteresse détruit');
    }
  }
  triggerEnd(outcome, reason) {
    if (this.ending) return;
    this.ending = { outcome, reason, timer: outcome === 'victory' ? 1.5 : 1.8 };
    this.bullets = []; this.trauma = Math.min(1, this.trauma + 0.55); this.post.flash = Math.min(1, this.post.flash + (outcome === 'victory' ? 0.35 : 0.5));
    if (outcome === 'defeat' && this.player.alive && reason !== 'Tank détruit') { this.post.hurt = 1; }
    this.input?.rumble(outcome === 'victory' ? 0.4 : 0.9, outcome === 'victory' ? 0.2 : 0.8, 300);
  }
  finishEnd() {
    const end = this.ending; if (!end) return;
    if (end.outcome === 'victory') this.stats.score += 500;
    this.stats.time = this.clock; this.state = 'ended';
    const idx = MISSIONS.findIndex(m => m.id === this.missionId), next = idx >= 0 && idx < MISSIONS.length - 1 ? MISSIONS[idx + 1].id : null;
    const data = { outcome: end.outcome, reason: end.reason, mission: this.mission, stats: { ...this.stats }, next };
    this.ending = null; this.audio.setIdle(false); this.audio[end.outcome === 'victory' ? 'victory' : 'defeat']();
    this.hud.showEnd(data);
  }

  /* ---------------- Bullets ---------------- */
  _updateBullets(dt) {
    const half = this.mission.half;
    for (const b of this.bullets) {
      b.life -= dt; if (b.life <= 0) { b.dead = true; continue; }
      b.px = b.x; b.py = b.y; b.pz = b.z;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (Math.abs(b.x) > half + 10 || Math.abs(b.z) > half + 10 || b.y > 30) { b.dead = true; continue; }
      const ground = this._groundAt(b.x, b.z);
      if (b.y < ground + 0.05) {
        b.dead = true;
        this._burst(b.x, ground + 0.12, b.z, b.fromPlayer ? [0.6, 0.75, 1.0] : [0.85, 0.5, 1.0], 5, 5, 0.2, 0.2, 5);
        continue;
      }
      const p0 = [b.px, b.py, b.pz], p1 = [b.x, b.y, b.z];
      let bestT = 2, best = null;
      if (b.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const t = segmentCircle(p0, p1, e.x, e.z, e.radius);
          if (t < 0 || t >= bestT) continue;
          const y = p0[1] + (p1[1] - p0[1]) * t, hi = e.isTurret ? 5.4 : 3.9 * e.scale;
          if (y >= e.y && y <= e.y + hi) { bestT = t; best = { type: 'enemy', e }; }
        }
      } else if (this.player.alive) {
        const t = segmentCircle(p0, p1, this.player.x, this.player.z, this.player.radius);
        if (t >= 0) { const y = p0[1] + (p1[1] - p0[1]) * t; if (y >= this.player.y && y <= this.player.y + 4.2) { bestT = t; best = { type: 'player' }; } }
      }
      if (this.fortress && this.fortress.core.alive) {
        const c = this.fortress.core, t = segmentCircle(p0, p1, c.x, c.z, 2.25);
        if (t >= 0 && t < bestT) { const y = p0[1] + (p1[1] - p0[1]) * t; if (y >= c.y - 2.4 && y <= c.y + 2.6) { bestT = t; best = { type: 'core' }; } }
      }
      for (const c of this.frameColliders) {
        if (b.fromPlayer && c.kind === 'relay') continue;
        const t = segmentAABB(p0, p1, c);
        if (t >= 0 && t < bestT) { bestT = t; best = { type: c.kind, c }; }
      }
      if (best) {
        const hx = p0[0] + (p1[0] - p0[0]) * bestT, hy = p0[1] + (p1[1] - p0[1]) * bestT, hz = p0[2] + (p1[2] - p0[2]) * bestT;
        b.dead = true; b.x = hx; b.y = hy; b.z = hz;
        if (best.type === 'player') { this._burst(hx, hy, hz, [1, 0.45, 0.3], 8, 7, 0.26, 0.3, 4); this.damagePlayer(b.damage); }
        else if (best.type === 'enemy') this.damageEnemy(best.e, b.damage, hx, hy, hz);
        else if (best.type === 'relay') this.damageRelay(b.damage, hx, hy, hz);
        else if (best.type === 'pylon') this.damagePylon(best.c.ref, b.damage, hx, hy, hz);
        else if (best.type === 'core') this.attackCore(b.damage, hx, hy, hz);
        else { this._burst(hx, hy, hz, b.fromPlayer ? [0.6, 0.75, 1.0] : [0.85, 0.5, 1.0], 5, 6, 0.22, 0.22, 5); if (b.fromPlayer) this.audio.hitEnemy(0.25); }
      }
      if (Math.random() < dt * 28 && !b.dead) {
        this._addParticle(b.x, b.y, b.z, rand(-0.3, 0.3), rand(-0.1, 0.4), rand(-0.3, 0.3), 0.26, 0.2, b.color, 0, 2);
      }
    }
    this.bullets = this.bullets.filter(b => !b.dead);
  }

  /* ---------------- Effects ---------------- */
  _addParticle(x, y, z, vx, vy, vz, life, size, color, gravity = 0, drag = 1) {
    if (this.particles.length >= 800) return;
    this.particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, c: color, g: gravity, drag });
  }
  _burst(x, y, z, color, count, speed = 8, size = 0.3, life = 0.5, gravity = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI / 2, s = speed * (0.25 + Math.random() * 0.85);
      const ce = Math.cos(e), col = Math.random() < 0.3 ? [1, 0.95, 0.85] : color;
      this._addParticle(x, y, z, Math.cos(a) * ce * s, Math.sin(e) * s + speed * 0.15, Math.sin(a) * ce * s, life * (0.6 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), col, gravity, 1.7);
    }
  }
  _ringBurst(x, z, color, count = 18, speed = 5, y = 0.4) {
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU + Math.random() * 0.25, s = speed * (0.75 + Math.random() * 0.4), c = Math.random() < 0.3 ? [0.95, 0.97, 1] : color;
      this._addParticle(x + Math.cos(a) * 0.5, y + rand(0, 0.3), z + Math.sin(a) * 0.5, Math.cos(a) * s, rand(0.3, 1.8), Math.sin(a) * s, rand(0.4, 0.8), rand(0.2, 0.38), c, 1.5, 2.0);
    }
  }
  _explode(x, y, z, color, big = false) {
    this._burst(x, y, z, color, big ? 58 : 30, big ? 16 : 11, big ? 0.5 : 0.36, big ? 0.95 : 0.65, 8);
    this._burst(x, y, z, [1, 0.92, 0.8], big ? 24 : 12, big ? 19 : 13, big ? 0.34 : 0.26, big ? 0.55 : 0.4, 4);
    this._ringBurst(x, z, color, big ? 34 : 18, big ? 11 : 7, 0.5);
    this.post.flash = Math.min(1, this.post.flash + (big ? 0.28 : 0.1) * clamp(1 - Math.hypot(x - this.player.x, z - this.player.z) / 70, 0.15, 1));
  }
  _updateParticles(dt) {
    const arr = this.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i]; p.life -= dt; if (p.life <= 0) { arr.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }
  _updateEmbers(dt) {
    this.emberTimer -= dt; if (this.emberTimer > 0) return; this.emberTimer = 0.055;
    const a = Math.random() * TAU, rr = 3 + Math.random() * 27, p = this.player;
    const c = Math.random() < 0.55 ? [0.1, 0.55, 0.95] : Math.random() < 0.6 ? [0.6, 0.2, 0.9] : [0.9, 0.35, 0.75];
    this._addParticle(p.x + Math.cos(a) * rr, p.y + rand(0.1, 0.5), p.z + Math.sin(a) * rr, rand(-0.25, 0.25) + 0.18, rand(0.45, 1.15), rand(-0.25, 0.25), rand(1.6, 3.2), rand(0.08, 0.17), c, 0, 0.6);
  }

  /* ---------------- Pickups / mission ---------------- */
  _updatePickups(dt) {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]; pk.age += dt;
      if (p.alive && Math.hypot(pk.x - p.x, pk.z - p.z) < pk.r + p.radius * 0.55) { this.pickups.splice(i, 1); this._applyPickup(pk.type); }
    }
  }
  _updateMission(dt) {
    const m = this.mission, ms = this.ms;
    if (m.type === 'defend') {
      ms.elapsed += dt; ms.timeLeft = Math.max(0, ms.timeLeft - dt);
      const wave = 1 + Math.min(2, Math.floor(ms.elapsed / 26));
      if (wave > ms.wave) { ms.wave = wave; this.hud.banner(wave === 3 ? 'VAGUE 3 · ASSAUT MAXIMAL' : 'VAGUE 2 · ÇA S’ACCÉLÈRE', 'wave', 1900); this.audio.alarm(); }
      if (ms.timeLeft <= 0) { this.triggerEnd('victory', 'Secteur tenu'); return; }
    }
    if (this.ending) return;
    this._fillEnemies(dt);
  }
  _updateFortressVisuals(dt) {
    if (this.relay) this.relay.flash = Math.max(0, this.relay.flash - dt * 4.5);
    if (this.fortress) {
      for (const p of this.fortress.pylons) p.flash = Math.max(0, p.flash - dt * 5);
      const c = this.fortress.core; c.flash = Math.max(0, c.flash - dt * 5); c.shieldFlash = Math.max(0, c.shieldFlash - dt * 3.5);
    }
    for (const e of this.enemies) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
  }

  /* ---------------- Main update ---------------- */
  update(dt, ctrl) {
    if (this.state === 'paused') return;
    this.clock += dt;
    this.post.hurt = damp(this.post.hurt, 0, 2.9, dt); this.post.shield = damp(this.post.shield, 0, 3.4, dt); this.post.flash = damp(this.post.flash, 0, 5.5, dt);
    this._updateParticles(dt); this._updateEmbers(dt);
    if (this.state === 'menu') {
      this.player.turretYaw = 0.2 + Math.sin(this.clock * 0.55) * 0.3;
      this.updateCamera(dt, false); this.audio.updateEngine(0, 0, false, false); return;
    }
    if (this.state === 'ended') { this.updateCamera(dt, false); this.audio.updateEngine(0, 0, false, false); return; }
    if (this.state !== 'playing') return;
    if (this.ending) {
      this.ending.timer -= dt;
      if (this._collidersDirty) this.refreshColliders();
      this._updateFortressVisuals(dt); this.updateCamera(dt, false); this.audio.updateEngine(0, 0, false, false);
      if (this.ending.timer <= 0) this.finishEnd();
      return;
    }
    this.time += dt; this.stats.time = this.time;
    if (this._collidersDirty) this.refreshColliders();
    this._updatePlayer(dt, ctrl);
    this._updateEnemies(dt);
    this._separateTanks();
    this._updateBullets(dt);
    this._updatePickups(dt);
    if (!this.ending) this._updateMission(dt);
    this._updateFortressVisuals(dt);
    this.enemies = this.enemies.filter(e => e.alive);
    if (this._collidersDirty) this.refreshColliders();
    this.updateCamera(dt, false);
    const p = this.player;
    this.audio.updateEngine(p.lastMoveInput || 0, Math.min(1, Math.abs(p.speed) / Math.max(1, p.speedMax)), p.repairing, p.alive && !this.ending);
  }

  /* ---------------- Camera ---------------- */
  updateCamera(dt, snap = false) {
    const w = this.viewW, h = this.viewH, aspect = w / Math.max(1, h), portrait = aspect < 0.78;
    let eye, target, up = [0, 1, 0], fovDeg = portrait ? 60 : 55;
    if (this.state === 'menu') {
      const a = this.clock * 0.16 + 0.55, r = portrait ? 16.2 : 13.4, hgt = portrait ? 5.4 : 3.7;
      eye = [Math.sin(a) * r, hgt + Math.sin(this.clock * 0.3) * 0.25, Math.cos(a) * r]; target = [0, 1.65, 0];
      this._camBlend = 0; this._camFrom = null;
    } else {
      const p = this.player, mode = CAMERA_INFO[this.camMode] ? this.camMode : 'poursuite';
      const desiredYaw = this.player.alive ? p.yaw : this.camYaw;
      this.camYaw = snap || !this.camReady ? desiredYaw : dampAngle(this.camYaw, desiredYaw, 2.6, dt);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      if (snap || !this.camReady) { this.camFocus.x = p.x; this.camFocus.z = p.z; }
      else { this.camFocus.x = damp(this.camFocus.x, p.x, 7, dt); this.camFocus.z = damp(this.camFocus.z, p.z, 7, dt); }
      const cx = this.camFocus.x, cz = this.camFocus.z, tw = p.yaw + p.turretYaw, tx = Math.sin(tw), tz = Math.cos(tw);
      if (mode === 'embarquee') {
        // Tourelleau : on regarde dans l'axe du canon, juste au-dessus de la tourelle.
        eye = [p.x - tx * 1.15, 2.95, p.z - tz * 1.15];
        target = [eye[0] + tx * 30, eye[1] - 1.9, eye[2] + tz * 30];
        fovDeg = portrait ? 68 : 62;
      } else if (mode === 'eloignee') {
        const dist = portrait ? 29 : 24, hgt = portrait ? 20 : 16;
        target = [cx + fx * (portrait ? 4.2 : 6.2), 1.2, cz + fz * (portrait ? 4.2 : 6.2)];
        eye = [cx - fx * dist, hgt, cz - fz * dist];
      } else if (mode === 'plongee') {
        // Vue quasi verticale : l'avant du tank reste en haut de l'écran.
        const hgt = portrait ? 68 : 48;
        eye = [cx, hgt, cz]; target = [cx, 0, cz]; up = [fx, 0, fz];
      } else if (mode === 'orbitale') {
        this.camOrbit += dt * 0.32;
        const a = this.camOrbit + p.yaw, r = portrait ? 25 : 21, hgt = portrait ? 14 : 11;
        eye = [cx + Math.sin(a) * r, hgt + Math.sin(this.clock * 0.35) * 0.8, cz + Math.cos(a) * r];
        target = [cx, 1.8, cz];
      } else {
        const dist = portrait ? 17.6 : 15.0, hgt = portrait ? 11.4 : 9.4;
        target = [cx + fx * (portrait ? 3.4 : 5.0), 1.7, cz + fz * (portrait ? 3.4 : 5.0)];
        eye = [cx - fx * dist, hgt, cz - fz * dist];
      }
      // Le relief soulève la caméra avec le char.
      const gy = p.y || 0; eye[1] += gy; target[1] += gy;
      // Transition douce entre deux caméras.
      if (!snap && this.camReady && this._camBlend > 0 && this._camFrom) {
        this._camBlend = Math.max(0, this._camBlend - dt * 2.8);
        const s = 1 - this._camBlend, k = s * s * (3 - 2 * s), f = this._camFrom;
        eye = [f.eye[0] + (eye[0] - f.eye[0]) * k, f.eye[1] + (eye[1] - f.eye[1]) * k, f.eye[2] + (eye[2] - f.eye[2]) * k];
        target = [f.target[0] + (target[0] - f.target[0]) * k, f.target[1] + (target[1] - f.target[1]) * k, f.target[2] + (target[2] - f.target[2]) * k];
        up = [f.up[0] + (up[0] - f.up[0]) * k, f.up[1] + (up[1] - f.up[1]) * k, f.up[2] + (up[2] - f.up[2]) * k];
        if (this._camBlend <= 0) this._camFrom = null;
      } else if (snap || !this.camReady) { this._camBlend = 0; this._camFrom = null; }
      // Secousse liée aux tirs et aux explosions.
      if (dt > 0) this.trauma = Math.max(0, this.trauma - dt * 1.5);
      const s = this.trauma * this.trauma;
      if (s > 0.0001) {
        const t = this.clock * 53, amp = mode === 'embarquee' ? 0.4 : 1;
        if (mode === 'plongee') {
          const sx = (Math.sin(t * 1.7) - 0.5) * s * 1.4 * amp, sz = (Math.sin(t * 2.3 + 1.3) - 0.5) * s * 1.4 * amp;
          eye[0] += sx; eye[2] += sz; target[0] += sx; target[2] += sz;
        } else {
          eye[0] += (Math.sin(t * 1.7) - 0.5) * s * 1.7 * amp; eye[1] += (Math.sin(t * 2.3 + 1.3) - 0.5) * s * 1.3 * amp;
          target[0] += (Math.sin(t * 1.9 + 2.1) - 0.5) * s * 0.9 * amp; target[2] += (Math.sin(t * 2.7 + 0.6) - 0.5) * s * 0.9 * amp;
        }
      }
    }
    const fov = fovDeg * Math.PI / 180;
    Mat4.perspective(fov, aspect, 0.1, 420, this.proj);
    Mat4.lookAt(eye, target, up, this.view);
    Mat4.multiply(this.proj, this.view, this.viewProj);
    Mat4.invert(this.viewProj, this.invViewProj);
    this.cam.eye = eye; this.cam.target = target; this.camUp = up; this.camReady = true;
  }
  resize(w, h) { this.viewW = Math.max(1, w); this.viewH = Math.max(1, h); this.updateCamera(0, this.state === 'menu' || !this.camReady); }
  project(x, y, z) {
    const c = transform4(this.viewProj, x, y, z, 1, this._tmpA);
    if (c[3] <= 0.02) return { visible: false, x: 0, y: 0 };
    const nx = c[0] / c[3], ny = c[1] / c[3], nz = c[2] / c[3];
    return { visible: nx >= -1.18 && nx <= 1.18 && ny >= -1.18 && ny <= 1.18 && nz >= -1 && nz <= 1, x: (nx * 0.5 + 0.5) * this.viewW, y: (1 - (ny * 0.5 + 0.5)) * this.viewH };
  }
  screenToGround(px, py, y = 0) {
    const nx = px / this.viewW * 2 - 1, ny = 1 - py / this.viewH * 2;
    const a = transform4(this.invViewProj, nx, ny, -1, 1, [0, 0, 0, 0]), b = transform4(this.invViewProj, nx, ny, 1, 1, [0, 0, 0, 0]);
    const ax = a[0] / a[3], ay = a[1] / a[3], az = a[2] / a[3], bx = b[0] / b[3], by = b[1] / b[3], bz = b[2] / b[3];
    const dy = by - ay; if (Math.abs(dy) < 1e-6) return null;
    const t = (y - ay) / dy; if (t <= 0) return null;
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t };
  }

  /* ---------------- Render ---------------- */
  _addDyn(x1, y1, z1, x2, y2, z2, c) {
    const i = this.dynN; if (i >= 5998) return; const o = i * 3;
    this.dynPos[o] = x1; this.dynPos[o + 1] = y1; this.dynPos[o + 2] = z1; this.dynPos[o + 3] = x2; this.dynPos[o + 4] = y2; this.dynPos[o + 5] = z2;
    for (let k = 0; k < 6; k += 3) { this.dynCol[o + k] = c[0]; this.dynCol[o + k + 1] = c[1]; this.dynCol[o + k + 2] = c[2]; }
    this.dynN += 2;
  }
  render(r) {
    const time = this.clock, p = this.player, m = this.meshes;
    const accent = this.mission ? hexRgb(this.mission.accent) : [0.12, 0.65, 0.9];
    r.beginScene(this.viewProj, this.cam.eye, time);
    r.drawStars(m.stars);
    r.drawGrid(m.grid, time, { x: p.x, z: p.z }, accent);
    for (const sm of this.staticMeshes) r.drawMesh(sm, IDENT);
    if (this.relay && this.relay.alive) r.drawMesh(m.relay, Mat4.compose(this.relay.x, 0, this.relay.z, 0, 1), { flash: this.relay.flash, pulse: 1 });
    if (this.fortress) {
      const f = this.fortress;
      for (const py of f.pylons) if (py.alive) r.drawMesh(m.pylon, Mat4.compose(py.x, 0, py.z, py.phase * 0.2 + Math.sin(time * 0.4 + py.phase) * 0.05, 1), { flash: py.flash, pulse: 1 });
      const c = f.core;
      if (c.alive) {
        const by = c.y + Math.sin(time * 1.25) * 0.18;
        r.drawMesh(m.core, Mat4.compose(c.x, by, c.z, time * 0.65, 1), { flash: c.flash, pulse: 1 });
        r.drawEnergy(m.coreRings, Mat4.compose(c.x, by, c.z, -time * 0.5, 1), { opacity: 0.8, pulse: 1 });
        if (f.pylons.some(py => py.alive)) {
          const op = 0.36 + 0.1 * Math.sin(time * 3.1) + c.shieldFlash * 0.5;
          r.drawEnergy(m.coreShield, Mat4.compose(c.x, by, c.z, time * 0.1, 3.25, 2.95, 3.25), { opacity: op, flash: c.shieldFlash * 0.5, pulse: 0.4 });
        }
      }
    }
    for (const pk of this.pickups) {
      const C = PICKUP_COLORS[pk.type], y = (pk.y || 0) + 1.45 + Math.sin(pk.age * 2.2 + pk.phase) * 0.28;
      r.drawMesh(m.pickups[pk.type], Mat4.compose(pk.x, y, pk.z, pk.age * 1.6 + pk.phase, 1), { pulse: 1 });
    }
    for (const e of this.enemies) {
      if (!e.alive) continue; const meshes = m.enemy[e.kind], n = e.normal || this._up;
      const py = e.y + n[1] * e.pivot * e.scale;
      if (meshes.hull) r.drawMesh(meshes.hull, Mat4.orient(this._matA, e.x, e.y, e.z, n, e.yaw, e.scale, e.scale, e.scale), { flash: e.hitFlash });
      r.drawMesh(meshes.turret, Mat4.orient(this._matB, e.x + n[0] * e.pivot * e.scale, py, e.z + n[2] * e.pivot * e.scale, n, e.turretWorld, e.scale), { flash: e.hitFlash });
    }
    if (p.alive) {
      const n = p.normal || this._up;
      r.drawMesh(m.playerHull, Mat4.orient(this._matA, p.x, p.y, p.z, n, p.yaw, 1), { flash: p.hitFlash });
      const tw = p.yaw + p.turretYaw, rec = p.recoil * 0.38;
      r.drawMesh(m.playerTurret, Mat4.orient(this._matB, p.x + n[0] * 1.85 - Math.sin(tw) * rec, p.y + n[1] * 1.85, p.z + n[2] * 1.85 - Math.cos(tw) * rec, n, tw, 1), { flash: p.hitFlash * 0.75 });
      if (p.shieldTime > 0) {
        const op = 0.29 + 0.22 * clamp(p.shieldTime / 0.6, 0, 1) + 0.06 * Math.sin(time * 9);
        r.drawEnergy(m.shield, Mat4.orient(this._matA, p.x + n[0] * 1.65, p.y + n[1] * 1.65, p.z + n[2] * 1.65, n, p.yaw, 3.05, 2.3, 3.05), { opacity: op, flash: p.hitFlash * 0.35, pulse: 0.35 });
      }
    }
    // Dynamic neon lines: pickup beacons and projectiles
    this.dynN = 0;
    for (const pk of this.pickups) {
      const C = PICKUP_COLORS[pk.type], dim = [C[0] * 0.45, C[1] * 0.45, C[2] * 0.45], gy = pk.y || 0;
      this._addDyn(pk.x, gy + 0.12, pk.z, pk.x, gy + 1.15 + Math.sin(pk.age * 2.2 + pk.phase) * 0.15, pk.z, dim);
      for (let i = 0; i < 10; i++) {
        const a1 = i / 10 * TAU, a2 = (i + 1) / 10 * TAU, rr = 1.65 + 0.12 * Math.sin(pk.age * 2 + i);
        this._addDyn(pk.x + Math.cos(a1) * rr, gy + 0.06, pk.z + Math.sin(a1) * rr, pk.x + Math.cos(a2) * rr, gy + 0.06, pk.z + Math.sin(a2) * rr, dim);
      }
    }
    if (p.alive && this.role === 'operateur') {
      const ordC = [1.0, 0.78, 0.28], tgC = [1.0, 0.3, 0.55];
      if (p.order) {
        const ox = p.order.x, oz = p.order.z, gy = this._groundAt(ox, oz), rr = 1.9 + 0.14 * Math.sin(time * 3.5);
        for (let i = 0; i < 16; i++) {
          const a1 = i / 16 * TAU, a2 = (i + 1) / 16 * TAU;
          this._addDyn(ox + Math.cos(a1) * rr, gy + 0.14, oz + Math.sin(a1) * rr, ox + Math.cos(a2) * rr, gy + 0.14, oz + Math.sin(a2) * rr, ordC);
        }
        this._addDyn(ox, gy, oz, ox, gy + 2.6 + 0.2 * Math.sin(time * 4), oz, ordC);
      }
      if (p.target && this._targetAlive(p.target)) {
        const t = p.target;
        let tx, ty, tz;
        if (t.kind === 'enemy') { tx = t.ref.x; tz = t.ref.z; ty = (t.ref.y || 0) + 0.18; }
        else if (t.kind === 'pylon') { tx = t.ref.x; tz = t.ref.z; ty = 0.18; }
        else { tx = t.ref.x; tz = t.ref.z; ty = (t.ref.y || 0) - 2.2; }
        const rr = 2.5 + 0.22 * Math.sin(time * 5);
        for (let i = 0; i < 18; i++) {
          const a1 = i / 18 * TAU, a2 = (i + 1) / 18 * TAU;
          this._addDyn(tx + Math.cos(a1) * rr, ty, tz + Math.sin(a1) * rr, tx + Math.cos(a2) * rr, ty, tz + Math.sin(a2) * rr, tgC);
        }
        this._addDyn(tx, ty, tz, tx, ty + 2.2, tz, tgC);
      }
    }
    for (const b of this.bullets) {
      const l = Math.hypot(b.vx, b.vy, b.vz) || 1, dx = b.vx / l, dy = b.vy / l, dz = b.vz / l, tl = b.trail || 1.4;
      const c = b.color, hi = [Math.min(1, c[0] + 0.25), Math.min(1, c[1] + 0.25), Math.min(1, c[2] + 0.25)];
      this._addDyn(b.x - dx * tl, b.y - dy * tl, b.z - dz * tl, b.x, b.y, b.z, c);
      this._addDyn(b.x - dx * 0.22, b.y + 0.2, b.z - dz * 0.22, b.x + dx * 0.22, b.y - 0.2, b.z + dz * 0.22, hi);
      this._addDyn(b.x - dx * 0.22, b.y - 0.2, b.z - dz * 0.22, b.x + dx * 0.22, b.y + 0.2, b.z + dz * 0.22, hi);
    }
    r.drawDynamicLines(this.dynPos, this.dynCol, this.dynN);
    // Particles
    let n = 0; const arr = this.particles, data = this.partData;
    for (const q of arr) {
      if (n >= 800) break; const t = clamp(q.life / q.maxLife, 0, 1), o = n * 8;
      data[o] = q.x; data[o + 1] = q.y; data[o + 2] = q.z; data[o + 3] = q.size * (0.45 + 0.55 * t);
      data[o + 4] = q.c[0]; data[o + 5] = q.c[1]; data[o + 6] = q.c[2]; data[o + 7] = Math.pow(t, 0.65); n++;
    }
    r.drawPoints(data, n);
    r.endScene({ bloom: 0.95, hurt: this.post.hurt, shield: this.post.shield, flash: this.post.flash });
  }
}
