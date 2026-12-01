import {
  chooseNextSentinelDirection,
  computeSentinelTargetTile,
} from '../ai/SentinelAI';
import {
  BASE_SPEED_TILES_PER_SEC,
  DIRECTION_VECTORS,
  GRID_COLS,
  HUB_CENTER_TILE,
  HUB_EXIT_TILE,
  HUB_SPEED_RATIO,
  OPPOSITE_DIRECTION,
  RETURN_SPEED_RATIO,
  SENTINEL_START_TILES,
  WARP_ROW,
} from '../constants';
import { isWalkableForSentinel, isWarpTile, wrapCol } from '../mapData';
import {
  Direction,
  HubState,
  SectorConfig,
  SentinelId,
  SentinelMode,
  TileCoord,
  TileType,
} from '../types';

const HUB_CENTER_X = HUB_CENTER_TILE.col + 0.5; // 10.5
const HUB_CENTER_Y = HUB_CENTER_TILE.row + 0.5; // 10.5
const HUB_EXIT_Y = HUB_EXIT_TILE.row + 0.5; // 8.5
const HUB_BOB_TOP = 10.18;
const HUB_BOB_BOTTOM = 10.82;

export interface SentinelUpdateContext {
  readonly dtMs: number;
  readonly grid: readonly (readonly TileType[])[];
  readonly sectorConfig: SectorConfig;
  readonly globalWaveMode: SentinelMode.PATROL | SentinelMode.PURSUE;
  readonly playerTile: TileCoord;
  readonly playerDir: Direction;
  readonly vectorTile: TileCoord;
  readonly alertTier: 0 | 1 | 2;
  readonly randomFn?: () => number;
}

export class SentinelDrone {
  public readonly id: SentinelId;
  public x = HUB_CENTER_X;
  public y = HUB_CENTER_Y;
  public dir: Direction = Direction.LEFT;
  public mode: SentinelMode = SentinelMode.PATROL;
  public hubState: HubState = HubState.DOCKED;
  public reversePending = false;
  public animPhase = 0;

  private lastDecisionKey = '';

  constructor(id: SentinelId) {
    this.id = id;
    this.reset(SentinelMode.PATROL);
  }

  public reset(initialWaveMode: SentinelMode.PATROL | SentinelMode.PURSUE): void {
    const start = SENTINEL_START_TILES[this.id];
    this.x = start.col + 0.5;
    this.y = start.row + 0.5;
    this.mode = initialWaveMode;
    this.reversePending = false;
    this.animPhase = 0;
    this.lastDecisionKey = '';

    if (this.id === 'vector') {
      this.hubState = HubState.ACTIVE;
      this.dir = Direction.LEFT;
    } else {
      this.hubState = HubState.DOCKED;
      this.dir = this.id === 'mirage' ? Direction.DOWN : Direction.UP;
    }
  }

  public getTile(): TileCoord {
    return {
      col: wrapCol(Math.floor(this.x)),
      row: Math.floor(this.y),
    };
  }

  public launchFromHub(): void {
    if (this.hubState === HubState.DOCKED) {
      this.hubState = HubState.LAUNCHING;
    }
  }

  public setGlobalWaveMode(
    waveMode: SentinelMode.PATROL | SentinelMode.PURSUE,
    triggerReverse: boolean
  ): void {
    if (this.mode === SentinelMode.PATROL || this.mode === SentinelMode.PURSUE) {
      this.mode = waveMode;
      if (triggerReverse) {
        this.reversePending = true;
      }
    }
  }

  public triggerGlitched(durationMs: number): void {
    if (this.mode === SentinelMode.RETURNING) {
      return;
    }
    if (this.hubState === HubState.ACTIVE) {
      this.reversePending = true;
    }
    if (durationMs > 0) {
      this.mode = SentinelMode.GLITCHED;
    }
  }

  public endGlitched(globalWaveMode: SentinelMode.PATROL | SentinelMode.PURSUE): void {
    if (this.mode === SentinelMode.GLITCHED) {
      this.mode = globalWaveMode;
    }
  }

  public markNeutralized(): void {
    this.mode = SentinelMode.RETURNING;
    this.reversePending = false;
    this.lastDecisionKey = '';
  }

  private getSpeedRatio(config: SectorConfig, alertTier: 0 | 1 | 2): number {
    if (this.mode === SentinelMode.RETURNING) {
      return RETURN_SPEED_RATIO;
    }
    if (this.hubState === HubState.DOCKED || this.hubState === HubState.LAUNCHING) {
      return HUB_SPEED_RATIO;
    }

    const tile = this.getTile();
    if (isWarpTile(tile.col, tile.row)) {
      return config.sentinelWarpSpeed;
    }
    if (this.mode === SentinelMode.GLITCHED) {
      return config.sentinelGlitchedSpeed;
    }
    if (this.id === 'vector' && alertTier === 2) {
      return config.alert2Speed;
    }
    if (this.id === 'vector' && alertTier === 1) {
      return config.alert1Speed;
    }
    return config.sentinelSpeed;
  }

  public update(ctx: SentinelUpdateContext): void {
    this.animPhase = (this.animPhase + ctx.dtMs * 0.004) % 1;

    const speedRatio = this.getSpeedRatio(ctx.sectorConfig, ctx.alertTier);
    const step = (BASE_SPEED_TILES_PER_SEC * speedRatio * ctx.dtMs) / 1000;

    switch (this.hubState) {
      case HubState.DOCKED:
        this.updateDocked(step);
        return;

      case HubState.LAUNCHING:
        this.updateLaunching(step);
        return;

      case HubState.REBOOTING:
        this.updateRebooting(step, ctx.globalWaveMode);
        return;

      case HubState.ACTIVE:
        this.updateActive(step, ctx);
        return;
    }
  }

  private updateDocked(step: number): void {
    if (this.dir !== Direction.UP && this.dir !== Direction.DOWN) {
      this.dir = Direction.UP;
    }
    this.y += this.dir === Direction.UP ? -step * 0.65 : step * 0.65;
    if (this.y <= HUB_BOB_TOP) {
      this.y = HUB_BOB_TOP;
      this.dir = Direction.DOWN;
    } else if (this.y >= HUB_BOB_BOTTOM) {
      this.y = HUB_BOB_BOTTOM;
      this.dir = Direction.UP;
    }
  }

  private updateLaunching(step: number): void {
    const dx = HUB_CENTER_X - this.x;
    if (Math.abs(dx) > 0.02) {
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), step);
      this.dir = dx > 0 ? Direction.RIGHT : Direction.LEFT;
      return;
    }
    this.x = HUB_CENTER_X;

    const dy = HUB_EXIT_Y - this.y;
    if (Math.abs(dy) > 0.02) {
      this.y += Math.sign(dy) * Math.min(Math.abs(dy), step);
      this.dir = Direction.UP;
      return;
    }

    this.y = HUB_EXIT_Y;
    this.hubState = HubState.ACTIVE;
    this.dir = this.reversePending ? Direction.RIGHT : Direction.LEFT;
    this.reversePending = false;
    this.lastDecisionKey = '';
  }

  private updateRebooting(
    step: number,
    globalWaveMode: SentinelMode.PATROL | SentinelMode.PURSUE
  ): void {
    const startX = SENTINEL_START_TILES[this.id].col + 0.5;
    const dockX = this.id === 'vector' ? HUB_CENTER_X : startX;

    if (this.y < HUB_CENTER_Y - 0.02) {
      this.x = HUB_CENTER_X;
      this.dir = Direction.DOWN;
      this.y = Math.min(HUB_CENTER_Y, this.y + step);
      return;
    }
    this.y = HUB_CENTER_Y;

    const dx = dockX - this.x;
    if (Math.abs(dx) > 0.02) {
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), step);
      this.dir = dx > 0 ? Direction.RIGHT : Direction.LEFT;
      return;
    }
    this.x = dockX;

    this.mode = globalWaveMode;
    this.hubState = HubState.LAUNCHING;
    this.dir = Direction.UP;
    this.reversePending = false;
    this.lastDecisionKey = '';
  }

  private updateActive(step: number, ctx: SentinelUpdateContext): void {
    // Check if returning beacon has reached the docking bay entry above the gate
    if (
      this.mode === SentinelMode.RETURNING &&
      Math.abs(this.x - HUB_CENTER_X) <= step + 0.14 &&
      Math.abs(this.y - HUB_EXIT_Y) <= 0.25
    ) {
      this.x = HUB_CENTER_X;
      this.y = HUB_EXIT_Y;
      this.hubState = HubState.REBOOTING;
      this.dir = Direction.DOWN;
      this.lastDecisionKey = '';
      return;
    }

    // Immediate in-lane reversal on mode shift / overdrive pulse
    if (this.reversePending) {
      const rev = OPPOSITE_DIRECTION[this.dir];
      if (rev !== Direction.NONE) {
        const curTile = this.getTile();
        const revVec = DIRECTION_VECTORS[rev];
        const revRow = curTile.row + revVec.dy;
        const revCol =
          revRow === WARP_ROW ? wrapCol(curTile.col + revVec.dx) : curTile.col + revVec.dx;

        const aligned =
          rev === Direction.LEFT || rev === Direction.RIGHT
            ? Math.abs(this.y - (curTile.row + 0.5)) < 0.15
            : Math.abs(this.x - (curTile.col + 0.5)) < 0.15;

        if (aligned && isWalkableForSentinel(ctx.grid, revCol, revRow, false)) {
          this.dir = rev;
          this.reversePending = false;
          this.lastDecisionKey = '';
        }
      }
    }

    let remaining = step;
    let guard = 0;

    while (remaining > 0.0001 && guard < 3) {
      guard++;
      const vec = DIRECTION_VECTORS[this.dir];
      const curCol = Math.floor(this.x);
      const curRow = Math.floor(this.y);
      const centerX = curCol + 0.5;
      const centerY = curRow + 0.5;
      const tileKey = `${wrapCol(curCol)},${curRow}`;

      let distToCenter = -1;
      if (vec.dx > 0) distToCenter = centerX - this.x;
      else if (vec.dx < 0) distToCenter = this.x - centerX;
      else if (vec.dy > 0) distToCenter = centerY - this.y;
      else if (vec.dy < 0) distToCenter = this.y - centerY;

      if (distToCenter >= -0.0001 && distToCenter <= remaining && this.lastDecisionKey !== tileKey) {
        this.x = centerX;
        this.y = centerY;
        remaining = Math.max(0, remaining - Math.max(0, distToCenter));
        this.lastDecisionKey = tileKey;

        const decisionTile: TileCoord = { col: wrapCol(curCol), row: curRow };
        const effectiveMode =
          this.id === 'vector' && ctx.alertTier > 0 && this.mode === SentinelMode.PATROL
            ? SentinelMode.PURSUE
            : this.mode;

        const targetTile = computeSentinelTargetTile({
          sentinelId: this.id,
          sentinelTile: decisionTile,
          mode: effectiveMode,
          playerTile: ctx.playerTile,
          playerDir: ctx.playerDir,
          vectorTile: ctx.vectorTile,
        });

        this.dir = chooseNextSentinelDirection({
          grid: ctx.grid,
          tile: decisionTile,
          currentDir: this.dir,
          mode: effectiveMode,
          targetTile,
          allowHubGate: false,
          randomFn: ctx.randomFn,
        });
      } else {
        const moveVec = DIRECTION_VECTORS[this.dir];
        const nextX = this.x + moveVec.dx * remaining;
        const nextY = this.y + moveVec.dy * remaining;

        const nextCol = Math.floor(nextX);
        const nextRow = Math.floor(nextY);
        const wrappedNextCol = nextRow === WARP_ROW ? wrapCol(nextCol) : nextCol;

        if (
          (nextCol !== curCol || nextRow !== curRow) &&
          !isWalkableForSentinel(ctx.grid, wrappedNextCol, nextRow, false)
        ) {
          this.x = centerX;
          this.y = centerY;
          this.lastDecisionKey = '';
          break;
        }

        this.x = nextX;
        this.y = nextY;
        remaining = 0;

        if (Math.floor(this.y) === WARP_ROW) {
          if (this.x < 0) {
            this.x += GRID_COLS;
            this.lastDecisionKey = '';
          } else if (this.x >= GRID_COLS) {
            this.x -= GRID_COLS;
            this.lastDecisionKey = '';
          }
        }
      }
    }
  }
}
