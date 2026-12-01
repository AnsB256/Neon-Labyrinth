import {
  BASE_SPEED_TILES_PER_SEC,
  DIRECTION_VECTORS,
  GRID_COLS,
  OPPOSITE_DIRECTION,
  PLAYER_START_TILE,
  WARP_ROW,
} from '../constants';
import { isWalkableForPlayer, wrapCol } from '../mapData';
import { Direction, TileCoord, TileType } from '../types';

const CORNER_SNAP_WINDOW = 0.42;
const AXIS_EPSILON = 0.0001;

/**
 * Spark — the player-controlled autonomous prism drone.
 * Uses continuous tile coordinates (tile center = col + 0.5, row + 0.5)
 * with instant lane reversal and buffered corner-assist steering.
 */
export class PlayerDrone {
  public x: number = PLAYER_START_TILE.col + 0.5;
  public y: number = PLAYER_START_TILE.row + 0.5;
  public dir: Direction = Direction.LEFT;
  public queuedDir: Direction = Direction.LEFT;
  public facingDir: Direction = Direction.LEFT;
  public isMoving = false;
  public pulsePhase = 0;
  public shatterProgress = 0;
  public pickupPauseFrames = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.x = PLAYER_START_TILE.col + 0.5;
    this.y = PLAYER_START_TILE.row + 0.5;
    this.dir = Direction.LEFT;
    this.queuedDir = Direction.LEFT;
    this.facingDir = Direction.LEFT;
    this.isMoving = false;
    this.pulsePhase = 0;
    this.shatterProgress = 0;
    this.pickupPauseFrames = 0;
  }

  public queueDirection(direction: Direction): void {
    if (direction !== Direction.NONE) {
      this.queuedDir = direction;
    }
  }

  public getTile(): TileCoord {
    return {
      col: wrapCol(Math.floor(this.x)),
      row: Math.floor(this.y),
    };
  }

  public addPickupPause(frames: number): void {
    this.pickupPauseFrames = Math.max(this.pickupPauseFrames, frames);
  }

  private canMoveInDirection(
    grid: readonly (readonly TileType[])[],
    col: number,
    row: number,
    direction: Direction
  ): boolean {
    const vec = DIRECTION_VECTORS[direction];
    const nextRow = row + vec.dy;
    const rawNextCol = col + vec.dx;
    const nextCol = nextRow === WARP_ROW ? wrapCol(rawNextCol) : rawNextCol;
    return isWalkableForPlayer(grid, nextCol, nextRow);
  }

  private isHorizontal(direction: Direction): boolean {
    return direction === Direction.LEFT || direction === Direction.RIGHT;
  }

  public update(
    dtMs: number,
    speedRatio: number,
    grid: readonly (readonly TileType[])[]
  ): void {
    this.pulsePhase = (this.pulsePhase + dtMs * 0.006) % 1;

    if (this.pickupPauseFrames > 0) {
      this.pickupPauseFrames--;
      return;
    }

    const step = (BASE_SPEED_TILES_PER_SEC * speedRatio * dtMs) / 1000;
    const curCol = Math.floor(this.x);
    const curRow = Math.floor(this.y);
    const centerX = curCol + 0.5;
    const centerY = curRow + 0.5;

    // 1. Instant 180-degree lane reversal
    if (
      this.queuedDir !== Direction.NONE &&
      this.queuedDir === OPPOSITE_DIRECTION[this.dir]
    ) {
      this.dir = this.queuedDir;
      this.facingDir = this.dir;
    }

    // 2. Buffered perpendicular turn with corner-assist window
    if (
      this.queuedDir !== Direction.NONE &&
      this.queuedDir !== this.dir &&
      this.canMoveInDirection(grid, wrapCol(curCol), curRow, this.queuedDir)
    ) {
      const wantHorizontal = this.isHorizontal(this.queuedDir);
      const distFromAxis = wantHorizontal
        ? Math.abs(this.y - centerY)
        : Math.abs(this.x - centerX);

      if (distFromAxis <= CORNER_SNAP_WINDOW) {
        this.dir = this.queuedDir;
        this.facingDir = this.dir;
      }
    }

    // 3. Resume from standstill if queued path opens
    if (
      this.dir === Direction.NONE &&
      this.queuedDir !== Direction.NONE &&
      this.canMoveInDirection(grid, wrapCol(curCol), curRow, this.queuedDir)
    ) {
      this.dir = this.queuedDir;
      this.facingDir = this.dir;
    }

    if (this.dir === Direction.NONE) {
      this.isMoving = false;
      return;
    }

    const vec = DIRECTION_VECTORS[this.dir];
    const movingHorizontal = this.isHorizontal(this.dir);
    const prevX = this.x;
    const prevY = this.y;

    // Smooth perpendicular alignment toward lane centerline
    if (movingHorizontal) {
      const dy = centerY - this.y;
      if (Math.abs(dy) > AXIS_EPSILON) {
        this.y += Math.sign(dy) * Math.min(Math.abs(dy), step);
      } else {
        this.y = centerY;
      }
    } else {
      const dx = centerX - this.x;
      if (Math.abs(dx) > AXIS_EPSILON) {
        this.x += Math.sign(dx) * Math.min(Math.abs(dx), step);
      } else {
        this.x = centerX;
      }
    }

    // Forward advance with clean wall clamp at tile center
    const canContinue = this.canMoveInDirection(grid, wrapCol(curCol), curRow, this.dir);
    if (movingHorizontal) {
      const nextX = this.x + vec.dx * step;
      if (!canContinue && ((vec.dx > 0 && nextX >= centerX) || (vec.dx < 0 && nextX <= centerX))) {
        this.x = centerX;
      } else {
        this.x = nextX;
      }
    } else {
      const nextY = this.y + vec.dy * step;
      if (!canContinue && ((vec.dy > 0 && nextY >= centerY) || (vec.dy < 0 && nextY <= centerY))) {
        this.y = centerY;
      } else {
        this.y = nextY;
      }
    }

    // Horizontal warp portal wrap on WARP_ROW
    if (Math.floor(this.y) === WARP_ROW) {
      if (this.x < 0) {
        this.x += GRID_COLS;
      } else if (this.x >= GRID_COLS) {
        this.x -= GRID_COLS;
      }
    }

    this.isMoving =
      Math.abs(this.x - prevX) > AXIS_EPSILON || Math.abs(this.y - prevY) > AXIS_EPSILON;
    if (this.isMoving) {
      this.facingDir = this.dir;
    }
  }
}
