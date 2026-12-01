import {
  DIRECTION_PRIORITY,
  DIRECTION_VECTORS,
  HUB_EXIT_TILE,
  OPPOSITE_DIRECTION,
  PATROL_ANCHORS,
  WARP_ROW,
} from '../constants';
import { isWalkableForSentinel, wrapCol } from '../mapData';
import {
  Direction,
  SentinelMode,
  SentinelTargetingInput,
  TileCoord,
  TileType,
} from '../types';

export function squaredDistance(a: TileCoord, b: TileCoord): number {
  const dc = a.col - b.col;
  const dr = a.row - b.row;
  return dc * dc + dr * dr;
}

/**
 * Original deterministic targeting rules for Neon Labyrinth's four Sentinel Drones:
 * - VECTOR: direct pursuit of Spark's current node.
 * - MIRAGE: clean lead intercept 3 tiles ahead of Spark's heading.
 * - ORBIT: flanking pincher projecting across Spark relative to Vector.
 * - DRIFT: zone sentinel — pursues beyond 6 tiles, retreats to patrol anchor inside 6 tiles.
 */
export function computeSentinelTargetTile(input: SentinelTargetingInput): TileCoord {
  const { sentinelId, sentinelTile, mode, playerTile, playerDir, vectorTile } = input;

  if (mode === SentinelMode.RETURNING) {
    return HUB_EXIT_TILE;
  }

  if (mode === SentinelMode.PATROL) {
    return PATROL_ANCHORS[sentinelId];
  }

  if (mode === SentinelMode.GLITCHED) {
    return sentinelTile;
  }

  switch (sentinelId) {
    case 'vector':
      return { col: playerTile.col, row: playerTile.row };

    case 'mirage': {
      const vec = DIRECTION_VECTORS[playerDir];
      return {
        col: playerTile.col + vec.dx * 3,
        row: playerTile.row + vec.dy * 3,
      };
    }

    case 'orbit': {
      const vec = DIRECTION_VECTORS[playerDir];
      const leadCol = playerTile.col + vec.dx * 2;
      const leadRow = playerTile.row + vec.dy * 2;
      return {
        col: leadCol + (leadCol - vectorTile.col),
        row: leadRow + (leadRow - vectorTile.row),
      };
    }

    case 'drift': {
      const distSq = squaredDistance(sentinelTile, playerTile);
      if (distSq >= 36) {
        return { col: playerTile.col, row: playerTile.row };
      }
      return PATROL_ANCHORS.drift;
    }
  }
}

export interface SentinelDirectionOptions {
  readonly grid: readonly (readonly TileType[])[];
  readonly tile: TileCoord;
  readonly currentDir: Direction;
  readonly mode: SentinelMode;
  readonly targetTile: TileCoord;
  readonly allowHubGate: boolean;
  readonly randomFn?: () => number;
}

/**
 * Selects the next direction at a corridor node:
 * - Avoids 180-degree reversals unless at a dead end
 * - Picks deterministically by minimum squared Euclidean distance
 * - Breaks ties in strict UP > RIGHT > DOWN > LEFT priority
 * - Chooses a random valid continuation while GLITCHED
 */
export function chooseNextSentinelDirection(
  options: SentinelDirectionOptions
): Direction {
  const {
    grid,
    tile,
    currentDir,
    mode,
    targetTile,
    allowHubGate,
    randomFn = Math.random,
  } = options;

  const reverseDir = OPPOSITE_DIRECTION[currentDir];
  const validCandidates: Direction[] = [];

  for (const candidate of DIRECTION_PRIORITY) {
    if (candidate === reverseDir && currentDir !== Direction.NONE) {
      continue;
    }

    const vec = DIRECTION_VECTORS[candidate];
    const nextRow = tile.row + vec.dy;
    const rawNextCol = tile.col + vec.dx;
    const nextCol = nextRow === WARP_ROW ? wrapCol(rawNextCol) : rawNextCol;

    if (isWalkableForSentinel(grid, nextCol, nextRow, allowHubGate)) {
      validCandidates.push(candidate);
    }
  }

  if (validCandidates.length === 0) {
    if (reverseDir !== Direction.NONE) {
      const vec = DIRECTION_VECTORS[reverseDir];
      const nextRow = tile.row + vec.dy;
      const rawNextCol = tile.col + vec.dx;
      const nextCol = nextRow === WARP_ROW ? wrapCol(rawNextCol) : rawNextCol;
      if (isWalkableForSentinel(grid, nextCol, nextRow, allowHubGate)) {
        return reverseDir;
      }
    }
    return currentDir;
  }

  if (mode === SentinelMode.GLITCHED) {
    const idx = Math.floor(randomFn() * validCandidates.length);
    return validCandidates[idx] ?? validCandidates[0]!;
  }

  let bestDir = validCandidates[0]!;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const candidate of validCandidates) {
    const vec = DIRECTION_VECTORS[candidate];
    const candidateCoord: TileCoord = {
      col: tile.col + vec.dx,
      row: tile.row + vec.dy,
    };
    const distSq = squaredDistance(candidateCoord, targetTile);
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestDir = candidate;
    }
  }

  return bestDir;
}
