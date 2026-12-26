import { generateTerrain } from './terrain.js';

const generated = generateTerrain({ half: 130, cell: 3, bumps: 24, obstacles: 34, spawnCount: 12, pickups: 7 });

export const MISSIONS = [
  {
    id: 'escarmouche', order: '01', name: 'Escarmouche néon', kind: 'ÉLIMINATION', type: 'eliminate',
    accent: '#2df3ff', difficulty: 1, half: 38, target: 6, activeMax: 3,
    description: 'Une arène ouverte, six hostiles, aucun répit. Éliminez la meute avant qu’elle ne vous encercle.',
    objective: 'Détruire les 6 tanks ennemis.',
    playerStart: { x: 0, z: -26, yaw: 0 }, repairKits: 2,
    pool: ['drone', 'hunter', 'drone', 'hunter', 'heavy', 'hunter'],
    spawnPoints: [[-33, 30], [33, 28], [0, 35], [-35, 4], [35, 0], [-30, -6], [30, -8]],
    obstacles: [
      { x: -12, z: 8, hx: 4, hz: 1.3, h: 2.6 }, { x: 12, z: 2, hx: 1.3, hz: 4, h: 2.8 },
      { x: 0, z: -6, hx: 4.5, hz: 1.2, h: 2.2 }, { x: -22, z: -12, hx: 3, hz: 3, h: 3.2 },
      { x: 22, z: -14, hx: 3.5, hz: 1.5, h: 2.5 }, { x: 18, z: 22, hx: 3, hz: 3, h: 3.4 },
      { x: -20, z: 24, hx: 3.5, hz: 2, h: 2.8 }, { x: 0, z: 22, hx: 5, hz: 1.2, h: 2.4 }
    ],
    pickups: [{ x: -28, z: -22, type: 'motor' }, { x: 27, z: -21, type: 'repair' }],
    spawnInterval: 1.2, dropChance: 0.5, repairDropFallback: 0.3
  },
  {
    id: 'defense', order: '02', name: 'Défense du réacteur', kind: 'SIÈGE · 80 S', type: 'defend',
    accent: '#9dff3a', difficulty: 2, half: 42, duration: 80, relayHp: 320, relay: { x: 0, z: 0 },
    description: 'Tenez la position. Les vagues ennemies convergent vers le réacteur central : interceptez-les avant qu’il ne cède.',
    objective: 'Protéger le réacteur pendant 80 secondes.',
    playerStart: { x: 0, z: -27, yaw: 0 }, repairKits: 2,
    pool: ['drone', 'drone', 'hunter', 'drone', 'hunter', 'drone', 'heavy', 'hunter', 'drone', 'hunter', 'heavy', 'hunter', 'drone', 'hunter', 'heavy', 'hunter'],
    spawnPoints: [[-37, 28], [37, 28], [0, 37], [-38, 8], [38, 8]],
    obstacles: [
      { x: -14, z: 11, hx: 5, hz: 1.4, h: 2.8 }, { x: 14, z: 11, hx: 5, hz: 1.4, h: 2.8 },
      { x: -18, z: -10, hx: 3, hz: 3, h: 3.0 }, { x: 18, z: -10, hx: 3, hz: 3, h: 3.0 },
      { x: 0, z: -16, hx: 4, hz: 1.3, h: 2.4 }, { x: -28, z: 24, hx: 3, hz: 3, h: 3.2 },
      { x: 28, z: 24, hx: 3, hz: 3, h: 3.2 }, { x: 0, z: 26, hx: 5, hz: 1.4, h: 2.8 }
    ],
    pickups: [{ x: -11, z: -21, type: 'armor' }, { x: 11, z: -21, type: 'motor' }],
    spawnInterval: 4.2, dropChance: 0.38, repairDropFallback: 0.3
  },
  {
    id: 'forteresse', order: '03', name: 'Assaut de la forteresse', kind: 'ASSaut · BOSS', type: 'assault',
    accent: '#ff2bd6', difficulty: 3, half: 52,
    description: 'Une citadelle néon barre l’horizon. Abattez ses trois pylônes, faites céder le bouclier du cœur, puis détruisez le cœur.',
    objective: 'Détruire les 3 pylônes, puis le cœur de la forteresse.',
    playerStart: { x: 0, z: -36, yaw: 0 }, repairKits: 3,
    pool: ['drone', 'hunter', 'drone', 'hunter', 'heavy', 'hunter', 'drone'],
    spawnPoints: [[-42, -4], [42, -4], [-42, -22], [42, -22], [-40, 34], [40, 34]],
    obstacles: [
      { x: -26, z: -10, hx: 4.5, hz: 1.5, h: 2.8 }, { x: 26, z: -10, hx: 4.5, hz: 1.5, h: 2.8 },
      { x: -30, z: 8, hx: 3, hz: 4, h: 3.2 }, { x: 30, z: 8, hx: 3, hz: 4, h: 3.2 },
      { x: -14, z: -20, hx: 3, hz: 1.5, h: 2.4 }, { x: 14, z: -20, hx: 3, hz: 1.5, h: 2.4 }
    ],
    pickups: [{ x: -34, z: -27, type: 'motor' }, { x: 34, z: -27, type: 'repair' }, { x: -32, z: 17, type: 'cannon' }, { x: 32, z: 17, type: 'armor' }],
    pylons: [{ x: -16, z: 19.5 }, { x: 0, z: 12.5 }, { x: 16, z: 19.5 }], pylonHp: 160,
    core: { x: 0, z: 36.5, y: 3.6, hp: 520 },
    turrets: [{ x: -12, z: 24.6 }, { x: 12, z: 24.6 }],
    spawnInterval: 12, dropChance: 0.45, repairDropFallback: 0.3
  },
  {
    id: 'terrain', order: '04', name: 'Terrain généré', kind: 'ÉLIMINATION', type: 'eliminate',
    accent: '#ffb52d', difficulty: 2, half: generated.terrain.half, target: 8, activeMax: 3,
    description: 'Un relief généré à chaque partie : collines, obstacles et points d’apparition changent. Éliminez la meute sur ce terrain accidenté.',
    objective: 'Détruire les 8 tanks ennemis sur le terrain généré.',
    playerStart: generated.playerStart, repairKits: 2,
    pool: ['drone', 'hunter', 'drone', 'hunter', 'heavy', 'hunter', 'drone', 'hunter'],
    spawnPoints: generated.spawnPoints, obstacles: generated.obstacles, pickups: generated.pickups,
    terrain: generated.terrain,
    spawnInterval: 1.2, dropChance: 0.5, repairDropFallback: 0.3
  }
];
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
