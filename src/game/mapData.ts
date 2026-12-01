import {
  GRID_COLS,
  GRID_ROWS,
  WARP_LEFT_MAX_COL,
  WARP_RIGHT_MIN_COL,
  WARP_ROW,
} from './constants';
import { TileType } from './types';

/**
 * Three original, symmetric 21x23 Neon Labyrinth circuit layouts.
 * Legend:
 *  '#' = Conduit Wall
 *  'V' = Exterior Void (warp bay cutout)
 *  '.' = Data Shard
 *  'o' = Overdrive Core
 *  ' ' = Open Corridor
 *  '-' = Docking Hub Energy Gate
 *  '=' = Docking Hub Interior
 */
export const SECTOR_LAYOUTS: readonly (readonly string[])[] = [
  // Sector Alpha — Circuit Grid
  [
    '#####################', // 00
    '#.........#.........#', // 01
    '#o###.###.#.###.###o#', // 02
    '#...................#', // 03
    '#.###.#.#####.#.###.#', // 04
    '#.....#...#...#.....#', // 05
    '#####.###.#.###.#####', // 06
    'VVVV#.#.......#.#VVVV', // 07
    'VVVV#.#       #.#VVVV', // 08
    '#####.# ##-## #.#####', // 09
    '     .  #===#  .     ', // 10 (Warp row)
    '#####.# ##### #.#####', // 11
    'VVVV#.#       #.#VVVV', // 12
    'VVVV#.#.#####.#.#VVVV', // 13
    '#####.#...#...#.#####', // 14
    '#.........#.........#', // 15
    '#.###.###.#.###.###.#', // 16
    '#o..#....   ....#..o#', // 17
    '###.#.#.#####.#.#.###', // 18
    '#.....#...#...#.....#', // 19
    '#.#######.#.#######.#', // 20
    '#...................#', // 21
    '#####################', // 22
  ],

  // Sector Beta — Crosslink Vault
  [
    '#####################', // 00
    '#o....#.......#....o#', // 01
    '#.###.#.#####.#.###.#', // 02
    '#.#...#...#...#...#.#', // 03
    '#.#.#####.#.#####.#.#', // 04
    '#.........#.........#', // 05
    '#####.#.#####.#.#####', // 06
    'VVVV#.#.......#.#VVVV', // 07
    'VVVV#.#       #.#VVVV', // 08
    '#####.# ##-## #.#####', // 09
    '     .  #===#  .     ', // 10 (Warp row)
    '#####.# ##### #.#####', // 11
    'VVVV#.#       #.#VVVV', // 12
    'VVVV#.##.###.##.#VVVV', // 13
    '#####.##.....##.#####', // 14
    '#........###........#', // 15
    '#.###.##.###.##.###.#', // 16
    '#.#.....     .....#.#', // 17
    '#.#.###.#####.###.#.#', // 18
    '#o..#.....#.....#..o#', // 19
    '###.#.###.#.###.#.###', // 20
    '#.........#.........#', // 21
    '#####################', // 22
  ],

  // Sector Gamma — Hexa Nexus
  [
    '#####################', // 00
    '#...................#', // 01
    '#.###.####.####.###.#', // 02
    '#o..#....#.#....#..o#', // 03
    '###.#.##.#.#.##.#.###', // 04
    '#...................#', // 05
    '#####.#.#####.#.#####', // 06
    'VVVV#.#.......#.#VVVV', // 07
    'VVVV#.#       #.#VVVV', // 08
    '#####.# ##-## #.#####', // 09
    '     .  #===#  .     ', // 10 (Warp row)
    '#####.# ##### #.#####', // 11
    'VVVV#.#       #.#VVVV', // 12
    'VVVV#.#.......#.#VVVV', // 13
    '#####.#.#####.#.#####', // 14
    '#...................#', // 15
    '###.#.##.###.##.#.###', // 16
    '#o..#....   ....#..o#', // 17
    '#.###.###.#.###.###.#', // 18
    '#.....#...#...#.....#', // 19
    '#.###.#.#####.#.###.#', // 20
    '#...................#', // 21
    '#####################', // 22
  ],
];

function charToTile(ch: string): TileType {
  switch (ch) {
    case '#':
      return TileType.WALL;
    case 'V':
      return TileType.VOID;
    case '.':
      return TileType.SHARD;
    case 'o':
      return TileType.OVERDRIVE_CORE;
    case '-':
      return TileType.HUB_GATE;
    case '=':
      return TileType.HUB_INTERIOR;
    case ' ':
      return TileType.EMPTY;
    default:
      throw new Error(`Unexpected sector tile character: "${ch}"`);
  }
}

export function createSectorGrid(layoutIndex = 0): TileType[][] {
  const safeIndex =
    ((layoutIndex % SECTOR_LAYOUTS.length) + SECTOR_LAYOUTS.length) %
    SECTOR_LAYOUTS.length;
  const raw = SECTOR_LAYOUTS[safeIndex]!;
  return raw.map((row) => Array.from(row, charToTile));
}

export function wrapCol(col: number): number {
  const mod = col % GRID_COLS;
  return mod < 0 ? mod + GRID_COLS : mod;
}

export function getTile(
  grid: readonly (readonly TileType[])[],
  col: number,
  row: number
): TileType {
  if (row < 0 || row >= GRID_ROWS) {
    return TileType.WALL;
  }
  if (row === WARP_ROW && (col < 0 || col >= GRID_COLS)) {
    return TileType.EMPTY;
  }
  if (col < 0 || col >= GRID_COLS) {
    return TileType.WALL;
  }
  const rowData = grid[row];
  if (!rowData) {
    return TileType.WALL;
  }
  return rowData[col] ?? TileType.WALL;
}

export function isWalkableForPlayer(
  grid: readonly (readonly TileType[])[],
  col: number,
  row: number
): boolean {
  const tile = getTile(grid, col, row);
  return (
    tile === TileType.EMPTY ||
    tile === TileType.SHARD ||
    tile === TileType.OVERDRIVE_CORE
  );
}

export function isWalkableForSentinel(
  grid: readonly (readonly TileType[])[],
  col: number,
  row: number,
  allowHubGate: boolean
): boolean {
  const tile = getTile(grid, col, row);
  if (
    tile === TileType.EMPTY ||
    tile === TileType.SHARD ||
    tile === TileType.OVERDRIVE_CORE
  ) {
    return true;
  }
  if (allowHubGate && (tile === TileType.HUB_GATE || tile === TileType.HUB_INTERIOR)) {
    return true;
  }
  return false;
}

export function isWarpTile(col: number, row: number): boolean {
  if (row !== WARP_ROW) {
    return false;
  }
  return col <= WARP_LEFT_MAX_COL || col >= WARP_RIGHT_MIN_COL;
}

export function countCollectibles(grid: readonly (readonly TileType[])[]): {
  shards: number;
  overdriveCores: number;
  total: number;
} {
  let shards = 0;
  let overdriveCores = 0;
  for (let r = 0; r < GRID_ROWS; r++) {
    const rowData = grid[r];
    if (!rowData) continue;
    for (let c = 0; c < GRID_COLS; c++) {
      const tile = rowData[c];
      if (tile === TileType.SHARD) shards++;
      else if (tile === TileType.OVERDRIVE_CORE) overdriveCores++;
    }
  }
  return { shards, overdriveCores, total: shards + overdriveCores };
}
