import { AmbientPulseMode, SynthAudioEngine } from '../audio/SynthAudioEngine';
import {
  BONUS_CORE_SCORE,
  CAPTURE_FREEZE_MS,
  FIXED_DT,
  FLOATING_SCORE_MS,
  GRID_COLS,
  INITIAL_LIVES,
  MAX_FRAME_DT,
  PALETTE,
  READY_FIRST_MS,
  READY_RETRY_MS,
  RELIC_DURATION_MS,
  RELIC_SPAWN_PROGRESS,
  RELIC_SPAWN_TILE,
  SCORE_OVERDRIVE_CORE,
  SCORE_SHARD,
  SECTOR_CLEAR_FLASH_MS,
  SECTOR_CLEAR_PAUSE_MS,
  SENTINEL_COMBO_SCORES,
  SHATTER_ANIM_MS,
  SHATTER_PAUSE_MS,
  STORAGE_KEY,
  getSectorConfig,
} from './constants';
import { PlayerDrone } from './entities/PlayerDrone';
import { SentinelDrone } from './entities/SentinelDrone';
import { countCollectibles, createSectorGrid } from './mapData';
import { Renderer } from './Renderer';
import {
  ActiveRelic,
  Direction,
  FloatingScore,
  GameState,
  HubState,
  HudSnapshot,
  PauseReason,
  PersistedPrefs,
  RelicType,
  SectorConfig,
  SentinelId,
  SentinelMode,
  TileType,
} from './types';

export type HudListener = (snapshot: HudSnapshot) => void;

export interface GameEngineOptions {
  readonly canvas?: HTMLCanvasElement;
  readonly audio?: SynthAudioEngine;
  readonly randomFn?: () => number;
}

const DEFAULT_PREFS: PersistedPrefs = {
  highScore: 0,
  isMuted: false,
  crtEnabled: false,
  showTouchPad: true,
};

export function loadPersistedPrefs(): PersistedPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...DEFAULT_PREFS };
    }
    const obj = parsed as Record<string, unknown>;
    return {
      highScore:
        typeof obj.highScore === 'number' && Number.isFinite(obj.highScore) && obj.highScore >= 0
          ? Math.floor(obj.highScore)
          : 0,
      isMuted: typeof obj.isMuted === 'boolean' ? obj.isMuted : false,
      crtEnabled: typeof obj.crtEnabled === 'boolean' ? obj.crtEnabled : false,
      showTouchPad: typeof obj.showTouchPad === 'boolean' ? obj.showTouchPad : true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePersistedPrefs(prefs: PersistedPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Gracefully ignore restricted or full storage environments
  }
}

export class GameEngine {
  public grid: TileType[][] = createSectorGrid(0);
  public readonly player: PlayerDrone = new PlayerDrone();
  public readonly sentinels: readonly SentinelDrone[];
  public readonly vector: SentinelDrone;
  public readonly mirage: SentinelDrone;
  public readonly orbit: SentinelDrone;
  public readonly drift: SentinelDrone;

  private readonly renderer: Renderer | null;
  private readonly audio: SynthAudioEngine;
  private readonly randomFn: () => number;
  private readonly hudListeners = new Set<HudListener>();

  // Fixed-timestep loop state
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private clockMs = 0;

  // Discrete HUD & progression state
  private gameState: GameState = GameState.ATTRACT;
  private pauseReason: PauseReason = null;
  private readyElapsedMs = 0;
  private score = 0;
  private highScore = 0;
  private lives = INITIAL_LIVES;
  private sector = 1;
  private bonusCoreAwarded = false;
  private isMuted = false;
  private crtEnabled = false;
  private showTouchPad = true;
  private collectedRelics: RelicType[] = [];

  // Simulation timers & counters
  private sectorConfig: SectorConfig = getSectorConfig(1);
  private totalSectorCollectibles = 0;
  private collectiblesRemaining = 0;
  private collectiblesClearedSector = 0;
  private collectiblesClearedLife = 0;
  private inactivityMs = 0;
  private stateTimerMs = 0;
  private isInitialStart = true;
  private shatterSoundPlayed = false;

  // Sentinel wave & overdrive state
  private waveIndex = 0;
  private waveElapsedMs = 0;
  private globalWaveMode: SentinelMode.PATROL | SentinelMode.PURSUE = SentinelMode.PATROL;
  private overdriveTimerMs = 0;
  private captureCombo = 0;
  private capturedSentinelId: SentinelId | null = null;

  // Bonus relic & floating score state
  private activeRelic: ActiveRelic | null = null;
  private relicsSpawnedThisSector = 0;
  private floatingScores: FloatingScore[] = [];
  private nextFloatingId = 1;

  constructor(options: GameEngineOptions = {}) {
    const prefs = loadPersistedPrefs();
    this.highScore = prefs.highScore;
    this.isMuted = prefs.isMuted;
    this.crtEnabled = prefs.crtEnabled;
    this.showTouchPad = prefs.showTouchPad;

    this.randomFn = options.randomFn ?? Math.random;
    this.audio = options.audio ?? new SynthAudioEngine(this.isMuted);
    this.renderer = options.canvas ? new Renderer(options.canvas) : null;

    this.vector = new SentinelDrone('vector');
    this.mirage = new SentinelDrone('mirage');
    this.orbit = new SentinelDrone('orbit');
    this.drift = new SentinelDrone('drift');
    this.sentinels = [this.vector, this.mirage, this.orbit, this.drift];

    this.resetSectorGrid();
    this.resetEntities();
  }

  // ---- Lifecycle & Fixed-Timestep Loop ----

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    const tick = (now: number): void => {
      const rawDt = now - this.lastFrameTime;
      this.lastFrameTime = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
      this.accumulator += clampedDt;

      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.renderFrame();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopAmbientLoop();
  }

  public handleResize(): void {
    this.renderer?.resize();
    this.renderFrame();
  }

  public dispose(): void {
    this.stopLoop();
    this.audio.dispose();
    this.hudListeners.clear();
  }

  // ---- Discrete UI Subscription ----

  public getHudSnapshot(): HudSnapshot {
    return {
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      sector: this.sector,
      sectorName: this.sectorConfig.layoutName,
      gameState: this.gameState,
      pauseReason: this.pauseReason,
      queuedDirection: this.player.queuedDir,
      activeRelic: this.activeRelic ? this.activeRelic.type : null,
      collectedRelics: [...this.collectedRelics],
      isMuted: this.isMuted,
      crtEnabled: this.crtEnabled,
      showTouchPad: this.showTouchPad,
    };
  }

  public subscribeHud(listener: HudListener): () => void {
    this.hudListeners.add(listener);
    listener(this.getHudSnapshot());
    return () => {
      this.hudListeners.delete(listener);
    };
  }

  private emitHud(): void {
    const snapshot = this.getHudSnapshot();
    for (const listener of this.hudListeners) {
      listener(snapshot);
    }
  }

  private persistPrefs(): void {
    savePersistedPrefs({
      highScore: this.highScore,
      isMuted: this.isMuted,
      crtEnabled: this.crtEnabled,
      showTouchPad: this.showTouchPad,
    });
  }

  // ---- Player & Lifecycle Commands ----

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.score = 0;
    this.lives = INITIAL_LIVES;
    this.sector = 1;
    this.bonusCoreAwarded = false;
    this.collectedRelics = [];
    this.sectorConfig = getSectorConfig(1);
    this.resetSectorGrid();
    this.resetEntities();
    this.isInitialStart = true;
    this.pauseReason = null;
    this.readyElapsedMs = 0;
    this.gameState = GameState.READY;
    this.stateTimerMs = READY_FIRST_MS;
    this.audio.stopAmbientLoop();
    this.audio.playSectorBoot();
    this.emitHud();
    this.renderFrame();
  }

  public skipReady(): void {
    if (this.gameState !== GameState.READY) return;
    if (this.readyElapsedMs < 250) return;
    this.isInitialStart = false;
    this.stateTimerMs = 0;
    this.gameState = GameState.PLAYING;
    this.emitHud();
    this.renderFrame();
  }

  public returnToAttract(): void {
    this.audio.stopAmbientLoop();
    this.pauseReason = null;
    this.sector = 1;
    this.sectorConfig = getSectorConfig(1);
    this.resetSectorGrid();
    this.resetEntities();
    this.gameState = GameState.ATTRACT;
    this.emitHud();
    this.renderFrame();
  }

  public pauseIfActive(reason: 'manual' | 'background' | 'blur' = 'manual'): boolean {
    if (
      this.gameState === GameState.PLAYING ||
      this.gameState === GameState.READY ||
      this.gameState === GameState.CAPTURE_FREEZE
    ) {
      this.capturedSentinelId = null;
      this.gameState = GameState.PAUSED;
      this.pauseReason = reason;
      if (reason === 'background') {
        this.audio.suspend();
      } else {
        this.audio.stopAmbientLoop();
      }
      this.emitHud();
      return true;
    }
    if (reason === 'background') {
      this.audio.suspend();
    }
    return false;
  }

  public togglePause(): void {
    if (
      this.gameState === GameState.PLAYING ||
      this.gameState === GameState.READY ||
      this.gameState === GameState.CAPTURE_FREEZE
    ) {
      this.pauseIfActive('manual');
    } else if (this.gameState === GameState.PAUSED) {
      this.audio.unlock();
      this.gameState = GameState.PLAYING;
      this.pauseReason = null;
      this.emitHud();
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.isMuted = !this.isMuted;
    this.audio.setMuted(this.isMuted);
    this.persistPrefs();
    this.emitHud();
  }

  public toggleCrt(): void {
    this.crtEnabled = !this.crtEnabled;
    this.persistPrefs();
    this.emitHud();
  }

  public toggleTouchPad(): void {
    this.showTouchPad = !this.showTouchPad;
    this.persistPrefs();
    this.emitHud();
  }

  public setDirection(dir: Direction): void {
    this.audio.unlock();
    if (
      this.gameState === GameState.PLAYING ||
      this.gameState === GameState.READY ||
      this.gameState === GameState.CAPTURE_FREEZE
    ) {
      const prevQueued = this.player.queuedDir;
      this.player.queueDirection(dir);
      if (this.player.queuedDir !== prevQueued) {
        this.emitHud();
      }
    }
  }

  public getGameState(): GameState {
    return this.gameState;
  }

  public getScore(): number {
    return this.score;
  }

  public getLives(): number {
    return this.lives;
  }

  public getSector(): number {
    return this.sector;
  }

  public getCollectiblesRemaining(): number {
    return this.collectiblesRemaining;
  }

  public getOverdriveTimerMs(): number {
    return this.overdriveTimerMs;
  }

  /** Helper for deterministic unit testing. */
  public forcePlayingState(): void {
    this.gameState = GameState.PLAYING;
    this.isInitialStart = false;
    this.stateTimerMs = 0;
  }

  // ---- Fixed-Timestep Simulation ----

  public step(dtMs: number): void {
    this.clockMs += dtMs;
    this.updateFloatingScores(dtMs);

    switch (this.gameState) {
      case GameState.ATTRACT:
      case GameState.PAUSED:
      case GameState.GAME_OVER:
        this.audio.updateAmbientLoop('none', 0);
        return;

      case GameState.READY:
        this.readyElapsedMs += dtMs;
        this.stateTimerMs -= dtMs;
        if (this.stateTimerMs <= 0) {
          this.isInitialStart = false;
          this.gameState = GameState.PLAYING;
          this.emitHud();
        }
        return;

      case GameState.CAPTURE_FREEZE:
        this.stateTimerMs -= dtMs;
        if (this.stateTimerMs <= 0) {
          this.capturedSentinelId = null;
          this.gameState = GameState.PLAYING;
          this.emitHud();
        }
        return;

      case GameState.SHATTERED:
        this.updateShattered(dtMs);
        return;

      case GameState.SECTOR_CLEAR:
        this.updateSectorClear(dtMs);
        return;

      case GameState.PLAYING:
        this.updatePlaying(dtMs);
        return;
    }
  }

  private updatePlaying(dtMs: number): void {
    if (this.overdriveTimerMs > 0) {
      this.overdriveTimerMs = Math.max(0, this.overdriveTimerMs - dtMs);
      if (this.overdriveTimerMs === 0) {
        for (const sentinel of this.sentinels) {
          sentinel.endGlitched(this.globalWaveMode);
        }
      }
    } else {
      this.updateWaveSchedule(dtMs);
    }

    if (this.activeRelic) {
      this.activeRelic.remainingMs -= dtMs;
      if (this.activeRelic.remainingMs <= 0) {
        this.activeRelic = null;
        this.emitHud();
      }
    }

    this.updateHubLaunches(dtMs);

    const playerSpeed =
      this.overdriveTimerMs > 0
        ? this.sectorConfig.playerOverdriveSpeed
        : this.sectorConfig.playerSpeed;
    this.player.update(dtMs, playerSpeed, this.grid);

    this.handleCollectiblePickup();
    if (this.gameState !== GameState.PLAYING) {
      return;
    }

    this.handleRelicCollision();

    const playerTile = this.player.getTile();
    const vectorTile = this.vector.getTile();
    const alertTier = this.computeAlertTier();

    for (const sentinel of this.sentinels) {
      sentinel.update({
        dtMs,
        grid: this.grid,
        sectorConfig: this.sectorConfig,
        globalWaveMode: this.globalWaveMode,
        playerTile,
        playerDir: this.player.facingDir,
        vectorTile,
        alertTier,
        randomFn: this.randomFn,
      });
    }

    this.handleSentinelCollisions();

    if (this.gameState === GameState.PLAYING) {
      this.updateAmbientAudio();
    }
  }

  private updateWaveSchedule(dtMs: number): void {
    const phase = this.sectorConfig.waveSchedule[this.waveIndex];
    if (!phase || !Number.isFinite(phase.durationMs)) {
      return;
    }
    this.waveElapsedMs += dtMs;
    if (this.waveElapsedMs >= phase.durationMs) {
      this.waveElapsedMs -= phase.durationMs;
      this.waveIndex = Math.min(
        this.waveIndex + 1,
        this.sectorConfig.waveSchedule.length - 1
      );
      const nextPhase = this.sectorConfig.waveSchedule[this.waveIndex];
      if (nextPhase && nextPhase.mode !== this.globalWaveMode) {
        this.globalWaveMode = nextPhase.mode;
        for (const sentinel of this.sentinels) {
          sentinel.setGlobalWaveMode(this.globalWaveMode, true);
        }
      }
    }
  }

  private updateHubLaunches(dtMs: number): void {
    if (this.mirage.hubState === HubState.DOCKED) {
      this.mirage.launchFromHub();
    }
    if (
      this.orbit.hubState === HubState.DOCKED &&
      this.collectiblesClearedLife >= this.sectorConfig.shardLimitOrbit
    ) {
      this.orbit.launchFromHub();
    }
    if (
      this.drift.hubState === HubState.DOCKED &&
      this.collectiblesClearedLife >= this.sectorConfig.shardLimitDrift
    ) {
      this.drift.launchFromHub();
    }

    const anyDocked =
      this.mirage.hubState === HubState.DOCKED ||
      this.orbit.hubState === HubState.DOCKED ||
      this.drift.hubState === HubState.DOCKED;

    if (anyDocked) {
      this.inactivityMs += dtMs;
      if (this.inactivityMs >= this.sectorConfig.inactivityLaunchMs) {
        this.inactivityMs = 0;
        if (this.mirage.hubState === HubState.DOCKED) {
          this.mirage.launchFromHub();
        } else if (this.orbit.hubState === HubState.DOCKED) {
          this.orbit.launchFromHub();
        } else if (this.drift.hubState === HubState.DOCKED) {
          this.drift.launchFromHub();
        }
      }
    }
  }

  private computeAlertTier(): 0 | 1 | 2 {
    if (this.drift.hubState === HubState.DOCKED) {
      return 0;
    }
    if (this.collectiblesRemaining <= this.sectorConfig.alert2ShardsLeft) {
      return 2;
    }
    if (this.collectiblesRemaining <= this.sectorConfig.alert1ShardsLeft) {
      return 1;
    }
    return 0;
  }

  private handleCollectiblePickup(): void {
    const tile = this.player.getTile();
    const rowData = this.grid[tile.row];
    if (!rowData) return;
    const cell = rowData[tile.col];

    if (cell !== TileType.SHARD && cell !== TileType.OVERDRIVE_CORE) {
      return;
    }

    rowData[tile.col] = TileType.EMPTY;
    this.collectiblesRemaining--;
    this.collectiblesClearedSector++;
    this.collectiblesClearedLife++;
    this.inactivityMs = 0;

    if (cell === TileType.SHARD) {
      this.addScore(SCORE_SHARD);
      this.player.addPickupPause(1);
      this.audio.playShardPickup();
    } else {
      this.addScore(SCORE_OVERDRIVE_CORE);
      this.player.addPickupPause(2);
      this.audio.playOverdriveStart();
      this.activateOverdrive();
    }

    // Spawn sector bonus relics at configured progress milestones
    const nextProgress = RELIC_SPAWN_PROGRESS[this.relicsSpawnedThisSector];
    if (
      nextProgress !== undefined &&
      this.totalSectorCollectibles > 0 &&
      this.collectiblesClearedSector / this.totalSectorCollectibles >= nextProgress
    ) {
      this.relicsSpawnedThisSector++;
      this.activeRelic = {
        type: this.sectorConfig.relic.type,
        points: this.sectorConfig.relic.points,
        col: RELIC_SPAWN_TILE.col,
        row: RELIC_SPAWN_TILE.row,
        remainingMs: RELIC_DURATION_MS,
      };
      this.emitHud();
    }

    if (this.collectiblesRemaining <= 0) {
      this.activeRelic = null;
      this.overdriveTimerMs = 0;
      this.gameState = GameState.SECTOR_CLEAR;
      this.stateTimerMs = SECTOR_CLEAR_PAUSE_MS + SECTOR_CLEAR_FLASH_MS;
      this.audio.playSectorClear();
      this.emitHud();
    }
  }

  private activateOverdrive(): void {
    this.captureCombo = 0;
    this.overdriveTimerMs = this.sectorConfig.overdriveDurationMs;
    for (const sentinel of this.sentinels) {
      sentinel.triggerGlitched(this.sectorConfig.overdriveDurationMs);
    }
  }

  private handleRelicCollision(): void {
    if (!this.activeRelic) return;
    const rx = this.activeRelic.col + 0.5;
    const ry = this.activeRelic.row + 0.5;
    if (Math.hypot(this.player.x - rx, this.player.y - ry) <= 0.65) {
      const relic = this.activeRelic;
      this.activeRelic = null;
      this.collectedRelics = [...this.collectedRelics.slice(-5), relic.type];
      this.addScore(relic.points);
      this.spawnFloatingScore(rx, ry, String(relic.points), PALETTE.scoreRelic);
      this.audio.playRelicPickup();
      this.emitHud();
    }
  }

  private handleSentinelCollisions(): void {
    for (const sentinel of this.sentinels) {
      if (sentinel.hubState !== HubState.ACTIVE) continue;
      if (sentinel.mode === SentinelMode.RETURNING) continue;

      let dx = Math.abs(this.player.x - sentinel.x);
      if (dx > GRID_COLS / 2) {
        dx = GRID_COLS - dx;
      }
      const dy = Math.abs(this.player.y - sentinel.y);

      if (Math.hypot(dx, dy) < 0.62) {
        if (sentinel.mode === SentinelMode.GLITCHED) {
          sentinel.markNeutralized();
          const comboIdx = Math.min(this.captureCombo, SENTINEL_COMBO_SCORES.length - 1);
          const points = SENTINEL_COMBO_SCORES[comboIdx] ?? 2000;
          this.captureCombo++;
          this.addScore(points);
          this.capturedSentinelId = sentinel.id;
          this.spawnFloatingScore(
            sentinel.x,
            sentinel.y,
            String(points),
            PALETTE.scoreCapture
          );
          this.audio.playSentinelCapture(comboIdx);
          this.gameState = GameState.CAPTURE_FREEZE;
          this.stateTimerMs = CAPTURE_FREEZE_MS;
          this.emitHud();
          return;
        } else {
          this.overdriveTimerMs = 0;
          this.shatterSoundPlayed = false;
          this.player.shatterProgress = 0;
          this.gameState = GameState.SHATTERED;
          this.stateTimerMs = SHATTER_PAUSE_MS + SHATTER_ANIM_MS;
          this.audio.stopAmbientLoop();
          this.emitHud();
          return;
        }
      }
    }
  }

  private updateShattered(dtMs: number): void {
    this.stateTimerMs -= dtMs;
    const elapsed = SHATTER_PAUSE_MS + SHATTER_ANIM_MS - this.stateTimerMs;

    if (elapsed >= SHATTER_PAUSE_MS) {
      if (!this.shatterSoundPlayed) {
        this.shatterSoundPlayed = true;
        this.audio.playCoreShatter();
      }
      this.player.shatterProgress = Math.min(
        1,
        (elapsed - SHATTER_PAUSE_MS) / SHATTER_ANIM_MS
      );
    }

    if (this.stateTimerMs <= 0) {
      this.lives--;
      if (this.lives <= 0) {
        this.lives = 0;
        this.gameState = GameState.GAME_OVER;
        this.emitHud();
      } else {
        this.collectiblesClearedLife = 0;
        this.inactivityMs = 0;
        this.activeRelic = null;
        this.resetEntities();
        this.readyElapsedMs = 0;
        this.gameState = GameState.READY;
        this.stateTimerMs = READY_RETRY_MS;
        this.emitHud();
      }
    }
  }

  private updateSectorClear(dtMs: number): void {
    this.stateTimerMs -= dtMs;
    if (this.stateTimerMs <= 0) {
      this.sector++;
      this.sectorConfig = getSectorConfig(this.sector);
      this.resetSectorGrid();
      this.resetEntities();
      this.readyElapsedMs = 0;
      this.gameState = GameState.READY;
      this.stateTimerMs = READY_RETRY_MS;
      this.emitHud();
    }
  }

  private updateAmbientAudio(): void {
    const anyReturning = this.sentinels.some((s) => s.mode === SentinelMode.RETURNING);
    let mode: AmbientPulseMode = 'normal';
    let tier = 0;

    if (anyReturning) {
      mode = 'return';
    } else if (this.overdriveTimerMs > 0) {
      mode = 'overdrive';
    } else {
      const ratio =
        this.totalSectorCollectibles > 0
          ? this.collectiblesRemaining / this.totalSectorCollectibles
          : 1;
      if (ratio <= 0.2) tier = 3;
      else if (ratio <= 0.45) tier = 2;
      else if (ratio <= 0.72) tier = 1;
      else tier = 0;
    }

    this.audio.updateAmbientLoop(mode, tier);
  }

  private addScore(points: number): void {
    this.score += points;
    if (!this.bonusCoreAwarded && this.score >= BONUS_CORE_SCORE) {
      this.bonusCoreAwarded = true;
      this.lives++;
      this.audio.playBonusCore();
    }
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.persistPrefs();
    }
    this.emitHud();
  }

  private spawnFloatingScore(x: number, y: number, text: string, color: string): void {
    this.floatingScores.push({
      id: this.nextFloatingId++,
      x,
      y,
      text,
      color,
      remainingMs: FLOATING_SCORE_MS,
    });
  }

  private updateFloatingScores(dtMs: number): void {
    if (this.floatingScores.length === 0) return;
    for (let i = this.floatingScores.length - 1; i >= 0; i--) {
      const item = this.floatingScores[i]!;
      item.remainingMs -= dtMs;
      if (item.remainingMs <= 0) {
        this.floatingScores.splice(i, 1);
      }
    }
  }

  private resetSectorGrid(): void {
    this.grid = createSectorGrid(this.sectorConfig.layoutIndex);
    const counts = countCollectibles(this.grid);
    this.totalSectorCollectibles = counts.total;
    this.collectiblesRemaining = counts.total;
    this.collectiblesClearedSector = 0;
    this.collectiblesClearedLife = 0;
    this.relicsSpawnedThisSector = 0;
    this.activeRelic = null;
    this.inactivityMs = 0;
  }

  private resetEntities(): void {
    this.player.reset();
    this.waveIndex = 0;
    this.waveElapsedMs = 0;
    this.globalWaveMode =
      this.sectorConfig.waveSchedule[0]?.mode ?? SentinelMode.PATROL;
    this.overdriveTimerMs = 0;
    this.captureCombo = 0;
    this.capturedSentinelId = null;
    this.floatingScores = [];

    for (const sentinel of this.sentinels) {
      sentinel.reset(this.globalWaveMode);
    }
  }

  private isOverdriveFlashing(): boolean {
    if (this.overdriveTimerMs <= 0) return false;
    const flashWindowMs = this.sectorConfig.overdriveFlashes * 260;
    if (this.overdriveTimerMs > flashWindowMs) return false;
    return Math.floor(this.overdriveTimerMs / 130) % 2 === 0;
  }

  private isMazeFlashing(): boolean {
    if (this.gameState !== GameState.SECTOR_CLEAR) return false;
    if (this.stateTimerMs > SECTOR_CLEAR_FLASH_MS) return false;
    return Math.floor(this.stateTimerMs / 200) % 2 === 0;
  }

  public renderFrame(): void {
    if (!this.renderer) return;
    this.renderer.render({
      layoutIndex: this.sectorConfig.layoutIndex,
      sectorName: this.sectorConfig.layoutName,
      grid: this.grid,
      player: this.player,
      sentinels: this.sentinels,
      activeRelic: this.activeRelic,
      floatingScores: this.floatingScores,
      gameState: this.gameState,
      isInitialStart: this.isInitialStart,
      mazeFlash: this.isMazeFlashing(),
      overdriveFlash: this.isOverdriveFlashing(),
      capturedSentinelId: this.capturedSentinelId,
      clockMs: this.clockMs,
    });
  }
}
