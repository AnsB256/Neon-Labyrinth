import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  PLAYER_START_TILE,
  WARP_ROW,
} from '../constants';
import { PlayerDrone } from '../entities/PlayerDrone';
import {
  SECTOR_LAYOUTS,
  countCollectibles,
  createSectorGrid,
  getTile,
  isWalkableForPlayer,
  isWalkableForSentinel,
  isWarpTile,
  wrapCol,
} from '../mapData';
import { Direction, TileType } from '../types';

describe('Neon Labyrinth Original 21x23 Sector Layouts', () => {
  it('provides 3 distinct layouts, each exactly 21x23 with perfect horizontal symmetry', () => {
    expect(SECTOR_LAYOUTS.length).toBe(3);

    SECTOR_LAYOUTS.forEach((raw, idx) => {
      expect(raw, `Sector ${idx} row count`).toHaveLength(GRID_ROWS);
      const grid = createSectorGrid(idx);
      expect(grid).toHaveLength(GRID_ROWS);

      for (let row = 0; row < GRID_ROWS; row++) {
        expect(raw[row], `Sector ${idx} row ${row} width`).toHaveLength(GRID_COLS);
        for (let col = 0; col < Math.floor(GRID_COLS / 2); col++) {
          const left = getTile(grid, col, row);
          const right = getTile(grid, GRID_COLS - 1 - col, row);
          expect(
            left,
            `Symmetry mismatch in sector ${idx} row ${row} col ${col} vs ${GRID_COLS - 1 - col}`
          ).toBe(right);
        }
      }
    });
  });

  it('connects 100% of Data Shards, Overdrive Cores, and warp openings in every sector', () => {
    const dirs = [
      { dc: 0, dr: -1 },
      { dc: 0, dr: 1 },
      { dc: -1, dr: 0 },
      { dc: 1, dr: 0 },
    ];

    SECTOR_LAYOUTS.forEach((_, idx) => {
      const grid = createSectorGrid(idx);
      const counts = countCollectibles(grid);
      expect(counts.overdriveCores).toBe(4);
      expect(counts.shards).toBeGreaterThan(100);

      const visited = new Set<string>();
      const startKey = `${PLAYER_START_TILE.col},${PLAYER_START_TILE.row}`;
      visited.add(startKey);
      const queue: Array<{ col: number; row: number }> = [
        { col: PLAYER_START_TILE.col, row: PLAYER_START_TILE.row },
      ];

      let reachableCollectibles = 0;

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const tile = getTile(grid, cur.col, cur.row);
        if (tile === TileType.SHARD || tile === TileType.OVERDRIVE_CORE) {
          reachableCollectibles++;
        }

        for (const d of dirs) {
          const nr = cur.row + d.dr;
          const rawNc = cur.col + d.dc;
          const nc = nr === WARP_ROW ? wrapCol(rawNc) : rawNc;
          if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) continue;
          if (!isWalkableForPlayer(grid, nc, nr)) continue;

          const key = `${nc},${nr}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ col: nc, row: nr });
          }
        }
      }

      expect(reachableCollectibles, `Unreachable collectible in sector ${idx}`).toBe(counts.total);
      expect(visited.has(`0,${WARP_ROW}`)).toBe(true);
      expect(visited.has(`${GRID_COLS - 1},${WARP_ROW}`)).toBe(true);
    });
  });

  it('enforces Docking Hub gate access (blocked for player, passable for launching Sentinels)', () => {
    const grid = createSectorGrid(0);
    expect(getTile(grid, 10, 9)).toBe(TileType.HUB_GATE);
    expect(isWalkableForPlayer(grid, 10, 9)).toBe(false);
    expect(isWalkableForSentinel(grid, 10, 9, false)).toBe(false);
    expect(isWalkableForSentinel(grid, 10, 9, true)).toBe(true);
  });

  it('wraps warp-row coordinates and Spark drone movement seamlessly across row 10', () => {
    expect(wrapCol(-1)).toBe(GRID_COLS - 1);
    expect(wrapCol(GRID_COLS)).toBe(0);
    expect(isWarpTile(0, WARP_ROW)).toBe(true);
    expect(isWarpTile(GRID_COLS - 1, WARP_ROW)).toBe(true);
    expect(isWarpTile(10, WARP_ROW)).toBe(false);

    const grid = createSectorGrid(0);
    const player = new PlayerDrone();
    player.x = 0.2;
    player.y = WARP_ROW + 0.5;
    player.dir = Direction.LEFT;
    player.queuedDir = Direction.LEFT;

    for (let i = 0; i < 6; i++) {
      player.update(FIXED_DT, 0.84, grid);
    }
    expect(player.x).toBeGreaterThan(GRID_COLS - 2);
    expect(player.x).toBeLessThan(GRID_COLS);

    player.x = GRID_COLS - 0.15;
    player.dir = Direction.RIGHT;
    player.queuedDir = Direction.RIGHT;
    for (let i = 0; i < 6; i++) {
      player.update(FIXED_DT, 0.84, grid);
    }
    expect(player.x).toBeGreaterThan(0);
    expect(player.x).toBeLessThan(2);
  });
});
