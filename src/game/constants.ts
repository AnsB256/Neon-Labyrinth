import {
  Direction,
  RelicSpec,
  SectorConfig,
  SentinelId,
  SentinelMode,
  TileCoord,
  WavePhase,
} from './types';

export const APP_TITLE = 'NEON LABYRINTH';
export const APP_SUBTITLE = 'SECTOR CIRCUIT';

export const GRID_COLS = 21;
export const GRID_ROWS = 23;
export const TILE_SIZE = 20;

export const CANVAS_WIDTH = GRID_COLS * TILE_SIZE; // 420
export const CANVAS_HEIGHT = GRID_ROWS * TILE_SIZE; // 460

export const FIXED_DT = 1000 / 60;
export const MAX_FRAME_DT = 100;
export const MAX_RENDER_DPR = 2.5;

/** Base 100% speed in tiles per second tailored to the 21x23 circuit grid. */
export const BASE_SPEED_TILES_PER_SEC = 7.4;
export const RETURN_SPEED_RATIO = 1.9;
export const HUB_SPEED_RATIO = 0.45;

export const SCORE_SHARD = 15;
export const SCORE_OVERDRIVE_CORE = 75;
export const SENTINEL_COMBO_SCORES = [250, 500, 1000, 2000] as const;
export const BONUS_CORE_SCORE = 15_000;
export const INITIAL_LIVES = 3;
export const MAX_DISPLAY_LIVES = 5;

export const RELIC_SPAWN_PROGRESS = [0.35, 0.72] as const;
export const RELIC_DURATION_MS = 10_000;

export const PLAYER_START_TILE: TileCoord = { col: 10, row: 17 };
export const RELIC_SPAWN_TILE: TileCoord = { col: 10, row: 12 };
export const HUB_EXIT_TILE: TileCoord = { col: 10, row: 8 };
export const HUB_CENTER_TILE: TileCoord = { col: 10, row: 10 };

export const SENTINEL_START_TILES: Readonly<Record<SentinelId, TileCoord>> = {
  vector: { col: 10, row: 8 },
  mirage: { col: 10, row: 10 },
  orbit: { col: 9, row: 10 },
  drift: { col: 11, row: 10 },
};

/** Home sector patrol anchors for each original Sentinel Drone. */
export const PATROL_ANCHORS: Readonly<Record<SentinelId, TileCoord>> = {
  vector: { col: 19, row: 1 },
  mirage: { col: 1, row: 1 },
  orbit: { col: 19, row: 21 },
  drift: { col: 1, row: 21 },
};

export const WARP_ROW = 10;
export const WARP_LEFT_MAX_COL = 3;
export const WARP_RIGHT_MIN_COL = 17;

export const READY_FIRST_MS = 2_400;
export const READY_RETRY_MS = 1_650;
export const CAPTURE_FREEZE_MS = 650;
export const SHATTER_PAUSE_MS = 450;
export const SHATTER_ANIM_MS = 1_150;
export const SECTOR_CLEAR_PAUSE_MS = 900;
export const SECTOR_CLEAR_FLASH_MS = 1_600;
export const FLOATING_SCORE_MS = 950;

export const DIRECTION_VECTORS: Readonly<Record<Direction, { readonly dx: number; readonly dy: number }>> = {
  [Direction.NONE]: { dx: 0, dy: 0 },
  [Direction.UP]: { dx: 0, dy: -1 },
  [Direction.LEFT]: { dx: -1, dy: 0 },
  [Direction.DOWN]: { dx: 0, dy: 1 },
  [Direction.RIGHT]: { dx: 1, dy: 0 },
};

export const OPPOSITE_DIRECTION: Readonly<Record<Direction, Direction>> = {
  [Direction.NONE]: Direction.NONE,
  [Direction.UP]: Direction.DOWN,
  [Direction.DOWN]: Direction.UP,
  [Direction.LEFT]: Direction.RIGHT,
  [Direction.RIGHT]: Direction.LEFT,
};

/** Deterministic tie-breaking order when candidate tiles tie in distance. */
export const DIRECTION_PRIORITY: readonly Direction[] = [
  Direction.UP,
  Direction.RIGHT,
  Direction.DOWN,
  Direction.LEFT,
];

/** Distinct Neon Labyrinth emerald-obsidian & plasma visual palette. */
export const PALETTE = {
  background: '#060913',
  gridDot: 'rgba(0, 200, 150, 0.08)',
  wallOuter: '#00b88d',
  wallInner: '#5effd6',
  wallFlash: '#e2fff8',
  hubGate: '#ff4fd8',
  shard: '#7ef9ff',
  overdriveCore: '#ff4fd8',
  overdriveGlow: '#ffd1f7',
  playerShell: '#ffd166',
  playerCore: '#ffffff',
  playerTrail: '#f97316',
  vector: '#ff3864',
  mirage: '#a855f7',
  orbit: '#38bdf8',
  drift: '#a3e635',
  glitchedBody: '#312e81',
  glitchedTrim: '#818cf8',
  glitchedFlashBody: '#f8fafc',
  glitchedFlashTrim: '#f43f5e',
  beaconCore: '#e0f2fe',
  scoreCapture: '#7ef9ff',
  scoreRelic: '#ff8fe8',
  bannerPrimary: '#ffd166',
  bannerAccent: '#5effd6',
  bannerDanger: '#ff3864',
} as const;

export const SENTINEL_COLORS: Readonly<Record<SentinelId, string>> = {
  vector: PALETTE.vector,
  mirage: PALETTE.mirage,
  orbit: PALETTE.orbit,
  drift: PALETTE.drift,
};

export const SENTINEL_PROFILES: ReadonlyArray<{
  readonly id: SentinelId;
  readonly name: string;
  readonly role: string;
  readonly color: string;
}> = [
  { id: 'vector', name: 'VECTOR', role: 'DIRECT HUNTER', color: PALETTE.vector },
  { id: 'mirage', name: 'MIRAGE', role: 'LEAD FLANKER', color: PALETTE.mirage },
  { id: 'orbit', name: 'ORBIT', role: 'PINCHER UNIT', color: PALETTE.orbit },
  { id: 'drift', name: 'DRIFT', role: 'ZONE SENTINEL', color: PALETTE.drift },
];

export const RELICS: readonly RelicSpec[] = [
  { type: 'prism', points: 150, label: 'PRISM CHIP' },
  { type: 'flux', points: 350, label: 'FLUX CELL' },
  { type: 'nova', points: 600, label: 'NOVA CORE' },
  { type: 'chrono', points: 1000, label: 'CHRONO COIL' },
  { type: 'quantum', points: 1800, label: 'QUANTUM KEY' },
  { type: 'aether', points: 3000, label: 'AETHER CROWN' },
];

export const SECTOR_LAYOUT_NAMES = [
  'CIRCUIT GRID',
  'CROSSLINK VAULT',
  'HEXA NEXUS',
] as const;

const WAVE_SECTOR_1: readonly WavePhase[] = [
  { mode: SentinelMode.PATROL, durationMs: 6_500 },
  { mode: SentinelMode.PURSUE, durationMs: 18_000 },
  { mode: SentinelMode.PATROL, durationMs: 6_000 },
  { mode: SentinelMode.PURSUE, durationMs: 20_000 },
  { mode: SentinelMode.PATROL, durationMs: 4_500 },
  { mode: SentinelMode.PURSUE, durationMs: Number.POSITIVE_INFINITY },
];

const WAVE_SECTOR_2_4: readonly WavePhase[] = [
  { mode: SentinelMode.PATROL, durationMs: 5_500 },
  { mode: SentinelMode.PURSUE, durationMs: 20_000 },
  { mode: SentinelMode.PATROL, durationMs: 5_000 },
  { mode: SentinelMode.PURSUE, durationMs: 24_000 },
  { mode: SentinelMode.PATROL, durationMs: 3_500 },
  { mode: SentinelMode.PURSUE, durationMs: Number.POSITIVE_INFINITY },
];

const WAVE_SECTOR_5_PLUS: readonly WavePhase[] = [
  { mode: SentinelMode.PATROL, durationMs: 4_000 },
  { mode: SentinelMode.PURSUE, durationMs: 22_000 },
  { mode: SentinelMode.PATROL, durationMs: 3_500 },
  { mode: SentinelMode.PURSUE, durationMs: Number.POSITIVE_INFINITY },
];

function getRelicForSector(sector: number): RelicSpec {
  const index = Math.min(Math.max(0, sector - 1), RELICS.length - 1);
  return RELICS[index]!;
}

export function getSectorConfig(sector: number): SectorConfig {
  const safeSector = Math.max(1, Math.floor(sector));
  const layoutIndex = (safeSector - 1) % SECTOR_LAYOUT_NAMES.length;
  const layoutName = SECTOR_LAYOUT_NAMES[layoutIndex] ?? SECTOR_LAYOUT_NAMES[0];
  const relic = getRelicForSector(safeSector);

  if (safeSector === 1) {
    return {
      sector: safeSector,
      layoutIndex,
      layoutName,
      relic,
      playerSpeed: 0.84,
      playerOverdriveSpeed: 0.94,
      sentinelSpeed: 0.74,
      sentinelWarpSpeed: 0.44,
      sentinelGlitchedSpeed: 0.52,
      alert1ShardsLeft: 24,
      alert1Speed: 0.8,
      alert2ShardsLeft: 10,
      alert2Speed: 0.86,
      overdriveDurationMs: 6_500,
      overdriveFlashes: 5,
      waveSchedule: WAVE_SECTOR_1,
      shardLimitOrbit: 18,
      shardLimitDrift: 40,
      inactivityLaunchMs: 4_000,
    };
  }

  if (safeSector <= 4) {
    const overdriveSec = Math.max(3, 6 - safeSector * 0.75);
    return {
      sector: safeSector,
      layoutIndex,
      layoutName,
      relic,
      playerSpeed: 0.92,
      playerOverdriveSpeed: 0.98,
      sentinelSpeed: 0.84,
      sentinelWarpSpeed: 0.48,
      sentinelGlitchedSpeed: 0.56,
      alert1ShardsLeft: 30,
      alert1Speed: 0.9,
      alert2ShardsLeft: 14,
      alert2Speed: 0.95,
      overdriveDurationMs: Math.round(overdriveSec * 1000),
      overdriveFlashes: 5,
      waveSchedule: WAVE_SECTOR_2_4,
      shardLimitOrbit: 8,
      shardLimitDrift: 22,
      inactivityLaunchMs: 3_500,
    };
  }

  const highOverdriveMs = Math.max(1_500, 3_500 - (safeSector - 4) * 350);
  return {
    sector: safeSector,
    layoutIndex,
    layoutName,
    relic,
    playerSpeed: 1.0,
    playerOverdriveSpeed: 1.04,
    sentinelSpeed: Math.min(0.98, 0.9 + (safeSector - 5) * 0.02),
    sentinelWarpSpeed: 0.52,
    sentinelGlitchedSpeed: 0.62,
    alert1ShardsLeft: 36,
    alert1Speed: 0.98,
    alert2ShardsLeft: 16,
    alert2Speed: 1.04,
    overdriveDurationMs: highOverdriveMs,
    overdriveFlashes: 4,
    waveSchedule: WAVE_SECTOR_5_PLUS,
    shardLimitOrbit: 0,
    shardLimitDrift: 8,
    inactivityLaunchMs: 3_000,
  };
}

export const STORAGE_KEY = 'neon_labyrinth_prefs_v1';
