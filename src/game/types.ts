export enum Direction {
  NONE = 'NONE',
  UP = 'UP',
  LEFT = 'LEFT',
  DOWN = 'DOWN',
  RIGHT = 'RIGHT',
}

export enum TileType {
  VOID = 0,
  WALL = 1,
  EMPTY = 2,
  SHARD = 3,
  OVERDRIVE_CORE = 4,
  HUB_GATE = 5,
  HUB_INTERIOR = 6,
}

export type SentinelId = 'vector' | 'mirage' | 'orbit' | 'drift';

export enum SentinelMode {
  PATROL = 'PATROL',
  PURSUE = 'PURSUE',
  GLITCHED = 'GLITCHED',
  RETURNING = 'RETURNING',
}

export enum HubState {
  ACTIVE = 'ACTIVE',
  DOCKED = 'DOCKED',
  LAUNCHING = 'LAUNCHING',
  REBOOTING = 'REBOOTING',
}

export enum GameState {
  ATTRACT = 'ATTRACT',
  READY = 'READY',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  CAPTURE_FREEZE = 'CAPTURE_FREEZE',
  SHATTERED = 'SHATTERED',
  SECTOR_CLEAR = 'SECTOR_CLEAR',
  GAME_OVER = 'GAME_OVER',
}

export type RelicType =
  | 'prism'
  | 'flux'
  | 'nova'
  | 'chrono'
  | 'quantum'
  | 'aether';

export interface TileCoord {
  readonly col: number;
  readonly row: number;
}

export interface RelicSpec {
  readonly type: RelicType;
  readonly points: number;
  readonly label: string;
}

export interface ActiveRelic {
  readonly type: RelicType;
  readonly points: number;
  readonly col: number;
  readonly row: number;
  remainingMs: number;
}

export interface FloatingScore {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  remainingMs: number;
}

export interface WavePhase {
  readonly mode: SentinelMode.PATROL | SentinelMode.PURSUE;
  readonly durationMs: number;
}

export interface SectorConfig {
  readonly sector: number;
  readonly layoutIndex: number;
  readonly layoutName: string;
  readonly relic: RelicSpec;
  readonly playerSpeed: number;
  readonly playerOverdriveSpeed: number;
  readonly sentinelSpeed: number;
  readonly sentinelWarpSpeed: number;
  readonly sentinelGlitchedSpeed: number;
  readonly alert1ShardsLeft: number;
  readonly alert1Speed: number;
  readonly alert2ShardsLeft: number;
  readonly alert2Speed: number;
  readonly overdriveDurationMs: number;
  readonly overdriveFlashes: number;
  readonly waveSchedule: readonly WavePhase[];
  readonly shardLimitOrbit: number;
  readonly shardLimitDrift: number;
  readonly inactivityLaunchMs: number;
}

export type PauseReason = 'manual' | 'background' | 'blur' | null;

export interface HudSnapshot {
  readonly score: number;
  readonly highScore: number;
  readonly lives: number;
  readonly sector: number;
  readonly sectorName: string;
  readonly gameState: GameState;
  readonly pauseReason: PauseReason;
  readonly queuedDirection: Direction;
  readonly activeRelic: RelicType | null;
  readonly collectedRelics: readonly RelicType[];
  readonly isMuted: boolean;
  readonly crtEnabled: boolean;
  readonly showTouchPad: boolean;
}

export interface PersistedPrefs {
  readonly highScore: number;
  readonly isMuted: boolean;
  readonly crtEnabled: boolean;
  readonly showTouchPad: boolean;
}

export interface SentinelTargetingInput {
  readonly sentinelId: SentinelId;
  readonly sentinelTile: TileCoord;
  readonly mode: SentinelMode;
  readonly playerTile: TileCoord;
  readonly playerDir: Direction;
  readonly vectorTile: TileCoord;
}
