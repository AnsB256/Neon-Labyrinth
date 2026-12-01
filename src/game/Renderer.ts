import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  GRID_COLS,
  GRID_ROWS,
  MAX_RENDER_DPR,
  PALETTE,
  SENTINEL_COLORS,
  TILE_SIZE,
} from './constants';
import { PlayerDrone } from './entities/PlayerDrone';
import { SentinelDrone } from './entities/SentinelDrone';
import { createSectorGrid, getTile } from './mapData';
import {
  ActiveRelic,
  Direction,
  FloatingScore,
  GameState,
  RelicType,
  SentinelId,
  SentinelMode,
  TileType,
} from './types';

export interface RenderState {
  readonly layoutIndex: number;
  readonly sectorName: string;
  readonly grid: readonly (readonly TileType[])[];
  readonly player: PlayerDrone;
  readonly sentinels: readonly SentinelDrone[];
  readonly activeRelic: ActiveRelic | null;
  readonly floatingScores: readonly FloatingScore[];
  readonly gameState: GameState;
  readonly isInitialStart: boolean;
  readonly mazeFlash: boolean;
  readonly overdriveFlash: boolean;
  readonly capturedSentinelId: SentinelId | null;
  readonly clockMs: number;
}

interface MazeBufferPair {
  readonly normal: HTMLCanvasElement;
  readonly flash: HTMLCanvasElement;
}

/**
 * Original Neon Labyrinth layered Canvas 2D renderer.
 * Caps backing-store DPR at MAX_RENDER_DPR for smooth Android phone frame rates
 * and caches offscreen conduit wall buffers per sector layout.
 */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly mazeCache = new Map<number, MazeBufferPair>();
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to acquire 2D canvas context');
    }
    this.ctx = context;
    this.resize();
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_RENDER_DPR);
    this.canvas.width = Math.round(CANVAS_WIDTH * this.dpr);
    this.canvas.height = Math.round(CANVAS_HEIGHT * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  private getMazeBuffers(layoutIndex: number): MazeBufferPair {
    const existing = this.mazeCache.get(layoutIndex);
    if (existing) return existing;

    const staticGrid = createSectorGrid(layoutIndex);
    const pair: MazeBufferPair = {
      normal: this.createOffscreenMaze(staticGrid, PALETTE.wallOuter, PALETTE.wallInner),
      flash: this.createOffscreenMaze(staticGrid, PALETTE.wallFlash, '#ffffff'),
    };
    this.mazeCache.set(layoutIndex, pair);
    return pair;
  }

  private createOffscreenMaze(
    staticGrid: readonly (readonly TileType[])[],
    outerColor: string,
    innerColor: string
  ): HTMLCanvasElement {
    const offscreen = document.createElement('canvas');
    offscreen.width = CANVAS_WIDTH;
    offscreen.height = CANVAS_HEIGHT;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return offscreen;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.background;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle circuit-board floor grid dots
    ctx.fillStyle = PALETTE.gridDot;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        ctx.fillRect(c * TILE_SIZE + 9, r * TILE_SIZE + 9, 2, 2);
      }
    }

    const isSolid = (c: number, r: number): boolean => {
      if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return true;
      const t = getTile(staticGrid, c, r);
      return t === TileType.WALL || t === TileType.VOID;
    };

    const isOpen = (c: number, r: number): boolean => !isSolid(c, r);

    // Fill wall blocks with dark emerald circuit fill for high contrast
    ctx.fillStyle = '#09181d';
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (getTile(staticGrid, c, r) === TileType.WALL) {
          ctx.fillRect(c * TILE_SIZE + 2, r * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }
      }
    }

    const drawConduitPass = (lineWidth: number, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'square';
      ctx.lineJoin = 'bevel';

      const pad = 4;
      const half = TILE_SIZE / 2;

      ctx.beginPath();
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          if (getTile(staticGrid, c, r) !== TileType.WALL) continue;

          const x0 = c * TILE_SIZE;
          const y0 = r * TILE_SIZE;
          const x1 = x0 + TILE_SIZE;
          const y1 = y0 + TILE_SIZE;

          const openN = isOpen(c, r - 1);
          const openS = isOpen(c, r + 1);
          const openW = isOpen(c - 1, r);
          const openE = isOpen(c + 1, r);

          if (openN) {
            ctx.moveTo(openW ? x0 + pad : x0, y0 + pad);
            ctx.lineTo(openE ? x1 - pad : x1, y0 + pad);
          }
          if (openS) {
            ctx.moveTo(openW ? x0 + pad : x0, y1 - pad);
            ctx.lineTo(openE ? x1 - pad : x1, y1 - pad);
          }
          if (openW) {
            ctx.moveTo(x0 + pad, openN ? y0 + pad : y0);
            ctx.lineTo(x0 + pad, openS ? y1 - pad : y1);
          }
          if (openE) {
            ctx.moveTo(x1 - pad, openN ? y0 + pad : y0);
            ctx.lineTo(x1 - pad, openS ? y1 - pad : y1);
          }

          // Chamfered sci-fi inner corners
          if (!openN && !openW && isOpen(c - 1, r - 1)) {
            ctx.moveTo(x0, y0 + pad);
            ctx.lineTo(x0 + pad, y0);
          }
          if (!openN && !openE && isOpen(c + 1, r - 1)) {
            ctx.moveTo(x1 - pad, y0);
            ctx.lineTo(x1, y0 + pad);
          }
          if (!openS && !openW && isOpen(c - 1, r + 1)) {
            ctx.moveTo(x0, y1 - pad);
            ctx.lineTo(x0 + pad, y1);
          }
          if (!openS && !openE && isOpen(c + 1, r + 1)) {
            ctx.moveTo(x1 - pad, y1);
            ctx.lineTo(x1, y1 - pad);
          }

          // Beveled outer corners
          if (openN && openW) {
            ctx.moveTo(x0 + pad, y0 + half);
            ctx.lineTo(x0 + pad, y0 + pad + 2);
            ctx.lineTo(x0 + pad + 2, y0 + pad);
          }
          if (openN && openE) {
            ctx.moveTo(x1 - half, y0 + pad);
            ctx.lineTo(x1 - pad - 2, y0 + pad);
            ctx.lineTo(x1 - pad, y0 + pad + 2);
          }
          if (openS && openW) {
            ctx.moveTo(x0 + pad, y1 - half);
            ctx.lineTo(x0 + pad, y1 - pad - 2);
            ctx.lineTo(x0 + pad + 2, y1 - pad);
          }
          if (openS && openE) {
            ctx.moveTo(x1 - half, y1 - pad);
            ctx.lineTo(x1 - pad - 2, y1 - pad);
            ctx.lineTo(x1 - pad, y1 - pad - 2);
          }
        }
      }
      ctx.stroke();
    };

    drawConduitPass(4.2, outerColor);
    drawConduitPass(1.4, innerColor);

    // Docking hub energy barrier gate (row 9, col 10)
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (getTile(staticGrid, c, r) === TileType.HUB_GATE) {
          ctx.fillStyle = PALETTE.hubGate;
          ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE + 8, TILE_SIZE, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(c * TILE_SIZE + 2, r * TILE_SIZE + 9, TILE_SIZE - 4, 2);
        }
      }
    }

    return offscreen;
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const buffers = this.getMazeBuffers(state.layoutIndex);
    ctx.drawImage(state.mazeFlash ? buffers.flash : buffers.normal, 0, 0);

    this.drawCollectibles(ctx, state.grid, state.clockMs, state.gameState);

    if (state.activeRelic) {
      this.drawRelic(
        ctx,
        state.activeRelic.type,
        Math.round((state.activeRelic.col + 0.5) * TILE_SIZE),
        Math.round((state.activeRelic.row + 0.5) * TILE_SIZE),
        state.clockMs
      );
    }

    this.drawInMazeBanners(ctx, state);

    if (state.gameState === GameState.SHATTERED) {
      if (state.player.shatterProgress <= 0.001) {
        this.drawSentinels(ctx, state);
      }
      this.drawPlayerShatter(ctx, state.player);
    } else if (state.gameState === GameState.SECTOR_CLEAR) {
      this.drawPlayerDrone(ctx, state.player, state.clockMs);
    } else if (state.gameState !== GameState.GAME_OVER) {
      if (state.gameState !== GameState.CAPTURE_FREEZE) {
        this.drawPlayerDrone(ctx, state.player, state.clockMs);
      }
      this.drawSentinels(ctx, state);
    }

    this.drawFloatingScores(ctx, state.floatingScores);
  }

  private drawCollectibles(
    ctx: CanvasRenderingContext2D,
    grid: readonly (readonly TileType[])[],
    clockMs: number,
    gameState: GameState
  ): void {
    const pulse = 0.78 + 0.22 * Math.sin(clockMs * 0.009);
    const showPulseRing =
      gameState === GameState.READY ||
      gameState === GameState.ATTRACT ||
      Math.floor(clockMs / 180) % 2 === 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      const rowData = grid[r];
      if (!rowData) continue;
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = rowData[c];
        const cx = c * TILE_SIZE + TILE_SIZE / 2;
        const cy = r * TILE_SIZE + TILE_SIZE / 2;

        if (tile === TileType.SHARD) {
          // Crystalline cyan diamond Data Shard
          ctx.fillStyle = PALETTE.shard;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 3);
          ctx.lineTo(cx + 3, cy);
          ctx.lineTo(cx, cy + 3);
          ctx.lineTo(cx - 3, cy);
          ctx.closePath();
          ctx.fill();
        } else if (tile === TileType.OVERDRIVE_CORE) {
          // Pulsing hexagonal magenta Overdrive Core
          const radius = 5.5 * pulse;
          ctx.save();
          if (showPulseRing) {
            ctx.strokeStyle = PALETTE.overdriveCore;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, radius + 2.2, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = PALETTE.overdriveCore;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const px = cx + Math.cos(angle) * radius;
            const py = cy + Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = PALETTE.overdriveGlow;
          ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
          ctx.restore();
        }
      }
    }
  }

  /**
   * Original protagonist "SPARK": luminous amber-gold diamond prism drone
   * with rotating plasma core and directional thruster chevrons.
   */
  private drawPlayerDrone(
    ctx: CanvasRenderingContext2D,
    player: PlayerDrone,
    clockMs: number
  ): void {
    const cx = Math.round(player.x * TILE_SIZE);
    const cy = Math.round(player.y * TILE_SIZE);

    let angle = Math.PI;
    switch (player.facingDir) {
      case Direction.RIGHT:
        angle = 0;
        break;
      case Direction.DOWN:
        angle = Math.PI * 0.5;
        break;
      case Direction.LEFT:
        angle = Math.PI;
        break;
      case Direction.UP:
        angle = Math.PI * 1.5;
        break;
      default:
        angle = Math.PI;
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Thruster tail glow while moving
    if (player.isMoving) {
      const flicker = 4 + ((Math.floor(clockMs / 60) % 3) * 1.8);
      ctx.fillStyle = PALETTE.playerTrail;
      ctx.beginPath();
      ctx.moveTo(-6, -3.5);
      ctx.lineTo(-6 - flicker, 0);
      ctx.lineTo(-6, 3.5);
      ctx.closePath();
      ctx.fill();
    }

    // Outer sleek arrow-prism chassis
    ctx.fillStyle = PALETTE.playerShell;
    ctx.beginPath();
    ctx.moveTo(9.5, 0);
    ctx.lineTo(1, -7.5);
    ctx.lineTo(-8, -5.5);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 5.5);
    ctx.lineTo(1, 7.5);
    ctx.closePath();
    ctx.fill();

    // Inner bright plasma prism core
    const pulse = 3.2 + Math.sin(clockMs * 0.015) * 0.6;
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath();
    ctx.moveTo(pulse + 1.5, 0);
    ctx.lineTo(0, -pulse);
    ctx.lineTo(-pulse, 0);
    ctx.lineTo(0, pulse);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawPlayerShatter(ctx: CanvasRenderingContext2D, player: PlayerDrone): void {
    const cx = Math.round(player.x * TILE_SIZE);
    const cy = Math.round(player.y * TILE_SIZE);
    const p = Math.max(0, Math.min(1, player.shatterProgress));

    ctx.save();
    const shards = 8;
    const dist = 3 + p * 18;
    const size = Math.max(1.5, (1 - p) * 5.5);
    ctx.globalAlpha = Math.max(0, 1 - p * 0.9);

    for (let i = 0; i < shards; i++) {
      const a = (i * Math.PI * 2) / shards + p * 1.4;
      const sx = cx + Math.cos(a) * dist;
      const sy = cy + Math.sin(a) * dist;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.playerShell : PALETTE.playerTrail;
      ctx.fillRect(Math.round(sx - size / 2), Math.round(sy - size / 2), size, size);
    }

    if (p < 0.6) {
      ctx.strokeStyle = PALETTE.playerCore;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 4 + p * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSentinels(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const sentinel of state.sentinels) {
      if (
        state.gameState === GameState.CAPTURE_FREEZE &&
        state.capturedSentinelId === sentinel.id
      ) {
        continue;
      }

      const cx = Math.round(sentinel.x * TILE_SIZE);
      const cy = Math.round(sentinel.y * TILE_SIZE);

      if (sentinel.mode === SentinelMode.RETURNING) {
        this.drawReturningBeacon(ctx, cx, cy, sentinel.dir, state.clockMs);
        continue;
      }

      if (sentinel.mode === SentinelMode.GLITCHED) {
        const body = state.overdriveFlash
          ? PALETTE.glitchedFlashBody
          : PALETTE.glitchedBody;
        const trim = state.overdriveFlash
          ? PALETTE.glitchedFlashTrim
          : PALETTE.glitchedTrim;
        this.drawGlitchedDrone(ctx, cx, cy, body, trim, state.clockMs);
        continue;
      }

      this.drawSentinelChassis(
        ctx,
        sentinel.id,
        cx,
        cy,
        SENTINEL_COLORS[sentinel.id],
        sentinel.dir,
        state.clockMs
      );
    }
  }

  /**
   * Four distinct geometric sci-fi Sentinel Drone designs:
   * - vector: Crimson diamond interceptor with directional laser slit
   * - mirage: Violet twin-fin chevron flanker with dual optics
   * - orbit: Sky-blue hexagonal ring drone with cross reticle
   * - drift: Acid-lime armored octagonal patrol turret with radar optic
   */
  private drawSentinelChassis(
    ctx: CanvasRenderingContext2D,
    id: SentinelId,
    cx: number,
    cy: number,
    color: string,
    dir: Direction,
    clockMs: number
  ): void {
    let ox = 0;
    let oy = 0;
    if (dir === Direction.LEFT) ox = -2;
    else if (dir === Direction.RIGHT) ox = 2;
    else if (dir === Direction.UP) oy = -2;
    else if (dir === Direction.DOWN) oy = 2;

    const bob = Math.sin(clockMs * 0.012) * 0.7;

    ctx.save();
    ctx.translate(cx, cy + bob);

    switch (id) {
      case 'vector': {
        // Angular crimson diamond interceptor
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -9.5);
        ctx.lineTo(9.5, 0);
        ctx.lineTo(0, 9.5);
        ctx.lineTo(-9.5, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ffd0db';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Dark visor & glowing directional scanner bar
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(-5, -2.5, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2 + ox, -1.5 + oy * 0.4, 4, 3);
        break;
      }

      case 'mirage': {
        // Twin-fin violet stealth drone
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(9, -3);
        ctx.lineTo(7, 8);
        ctx.lineTo(2.5, 5);
        ctx.lineTo(0, 8.5);
        ctx.lineTo(-2.5, 5);
        ctx.lineTo(-7, 8);
        ctx.lineTo(-9, -3);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Twin angled optic pods
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(-5.5, -3.5, 4, 4);
        ctx.fillRect(1.5, -3.5, 4, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-4 + ox * 0.6, -2 + oy * 0.6, 2, 2);
        ctx.fillRect(3 + ox * 0.6, -2 + oy * 0.6, 2, 2);
        break;
      }

      case 'orbit': {
        // Hexagonal tactical ring unit
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = Math.cos(a) * 9;
          const py = Math.sin(a) * 9;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Inner dark core + directional targeting eye
        ctx.fillStyle = '#090d1a';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1.5 + ox * 0.9, -1.5 + oy * 0.9, 3, 3);
        break;
      }

      case 'drift': {
        // Armored lime octagonal patrol block
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-5, -8.5);
        ctx.lineTo(5, -8.5);
        ctx.lineTo(8.5, -5);
        ctx.lineTo(8.5, 5);
        ctx.lineTo(5, 8.5);
        ctx.lineTo(-5, 8.5);
        ctx.lineTo(-8.5, 5);
        ctx.lineTo(-8.5, -5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ecfccb';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Central visor lens
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(-5, -4, 10, 8);
        ctx.fillStyle = '#bef264';
        ctx.fillRect(-2 + ox * 0.8, -2 + oy * 0.8, 4, 4);
        break;
      }
    }

    ctx.restore();
  }

  private drawGlitchedDrone(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    bodyColor: string,
    trimColor: string,
    clockMs: number
  ): void {
    const jitter = Math.floor(clockMs / 90) % 2 === 0 ? -0.6 : 0.6;
    ctx.save();
    ctx.translate(cx + jitter, cy);

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.rect(-8, -8, 16, 16);
    ctx.fill();
    ctx.stroke();

    // Glitched X-optics + static waveform bar
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.lineTo(-2, -1);
    ctx.moveTo(-2, -4);
    ctx.lineTo(-5, -1);
    ctx.moveTo(2, -4);
    ctx.lineTo(5, -1);
    ctx.moveTo(5, -4);
    ctx.lineTo(2, -1);
    ctx.stroke();

    ctx.fillStyle = trimColor;
    ctx.fillRect(-5, 3, 10, 2);
    ctx.restore();
  }

  private drawReturningBeacon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    dir: Direction,
    clockMs: number
  ): void {
    const spin = clockMs * 0.015;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = PALETTE.beaconCore;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, spin, spin + Math.PI * 1.4);
    ctx.stroke();

    let ox = 0;
    let oy = 0;
    if (dir === Direction.LEFT) ox = -1.5;
    else if (dir === Direction.RIGHT) ox = 1.5;
    else if (dir === Direction.UP) oy = -1.5;
    else if (dir === Direction.DOWN) oy = 1.5;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2 + ox, -2 + oy, 4, 4);
    ctx.restore();
  }

  private drawRelic(
    ctx: CanvasRenderingContext2D,
    type: RelicType,
    cx: number,
    cy: number,
    clockMs: number
  ): void {
    const bob = Math.sin(clockMs * 0.008) * 1.5;
    ctx.save();
    ctx.translate(cx, cy + bob);

    switch (type) {
      case 'prism':
        ctx.fillStyle = '#ff4fd8';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(7, 6);
        ctx.lineTo(-7, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1.5, -1, 3, 4);
        break;

      case 'flux':
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-6, -7, 12, 14);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-3, -4, 6, 8);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-2, -9, 4, 2);
        break;

      case 'nova':
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? 8.5 : 4;
          const a = (i * Math.PI) / 4;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, -2, 4, 4);
        break;

      case 'chrono':
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#5effd6';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -4.5);
        ctx.moveTo(0, 0);
        ctx.lineTo(3.5, 2);
        ctx.stroke();
        break;

      case 'quantum':
        ctx.fillStyle = '#5effd6';
        ctx.fillRect(-4, -8, 8, 6);
        ctx.fillStyle = PALETTE.background;
        ctx.fillRect(-2, -6, 4, 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-1.5, -2, 3, 10);
        ctx.fillRect(1.5, 2, 4, 2);
        ctx.fillRect(1.5, 5.5, 3, 2);
        break;

      case 'aether':
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(-7, 6);
        ctx.lineTo(-7, -4);
        ctx.lineTo(-3, 0);
        ctx.lineTo(0, -7);
        ctx.lineTo(3, 0);
        ctx.lineTo(7, -4);
        ctx.lineTo(7, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff4fd8';
        ctx.fillRect(-2, 1, 4, 3);
        break;
    }
    ctx.restore();
  }

  private drawInMazeBanners(ctx: CanvasRenderingContext2D, state: RenderState): void {
    ctx.save();
    ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (state.gameState === GameState.READY) {
      if (state.isInitialStart) {
        ctx.fillStyle = PALETTE.bannerAccent;
        ctx.fillText(state.sectorName, CANVAS_WIDTH / 2, 8.5 * TILE_SIZE);
      }
      ctx.fillStyle = PALETTE.bannerPrimary;
      ctx.fillText('SYSTEM READY', CANVAS_WIDTH / 2, 12.5 * TILE_SIZE);
    } else if (state.gameState === GameState.SECTOR_CLEAR) {
      ctx.fillStyle = PALETTE.bannerAccent;
      ctx.fillText('SECTOR CLEARED', CANVAS_WIDTH / 2, 12.5 * TILE_SIZE);
    } else if (state.gameState === GameState.GAME_OVER) {
      ctx.fillStyle = PALETTE.bannerDanger;
      ctx.fillText('SIGNAL LOST', CANVAS_WIDTH / 2, 12.5 * TILE_SIZE);
    }
    ctx.restore();
  }

  private drawFloatingScores(
    ctx: CanvasRenderingContext2D,
    scores: readonly FloatingScore[]
  ): void {
    if (scores.length === 0) return;
    ctx.save();
    ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of scores) {
      const px = Math.round(item.x * TILE_SIZE);
      const py = Math.round(item.y * TILE_SIZE);
      ctx.fillStyle = '#060913';
      ctx.fillText(item.text, px + 1, py + 1);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, px, py);
    }
    ctx.restore();
  }
}
