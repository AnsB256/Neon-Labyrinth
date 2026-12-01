import { describe, expect, it } from 'vitest';
import {
  chooseNextSentinelDirection,
  computeSentinelTargetTile,
} from '../ai/SentinelAI';
import {
  BONUS_CORE_SCORE,
  FIXED_DT,
  HUB_EXIT_TILE,
  PATROL_ANCHORS,
  SCORE_OVERDRIVE_CORE,
  SCORE_SHARD,
  SENTINEL_COMBO_SCORES,
} from '../constants';
import { GameEngine } from '../GameEngine';
import { Direction, GameState, HubState, SentinelMode, TileType } from '../types';

describe('Neon Labyrinth Original Sentinel Drone AI', () => {
  it('VECTOR targets Spark directly in PURSUE and its home anchor in PATROL', () => {
    expect(
      computeSentinelTargetTile({
        sentinelId: 'vector',
        sentinelTile: { col: 5, row: 5 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 17 },
        playerDir: Direction.LEFT,
        vectorTile: { col: 5, row: 5 },
      })
    ).toEqual({ col: 10, row: 17 });

    expect(
      computeSentinelTargetTile({
        sentinelId: 'vector',
        sentinelTile: { col: 5, row: 5 },
        mode: SentinelMode.PATROL,
        playerTile: { col: 10, row: 17 },
        playerDir: Direction.LEFT,
        vectorTile: { col: 5, row: 5 },
      })
    ).toEqual(PATROL_ANCHORS.vector);
  });

  it('MIRAGE cleanly intercepts 3 tiles ahead of Spark in every heading', () => {
    expect(
      computeSentinelTargetTile({
        sentinelId: 'mirage',
        sentinelTile: { col: 3, row: 3 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 10 },
        playerDir: Direction.UP,
        vectorTile: { col: 1, row: 1 },
      })
    ).toEqual({ col: 10, row: 7 });

    expect(
      computeSentinelTargetTile({
        sentinelId: 'mirage',
        sentinelTile: { col: 3, row: 3 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 10 },
        playerDir: Direction.RIGHT,
        vectorTile: { col: 1, row: 1 },
      })
    ).toEqual({ col: 13, row: 10 });
  });

  it('ORBIT projects a flanking pincher vector relative to Spark and VECTOR', () => {
    // Player at (10, 12) moving RIGHT -> lead (12, 12). Vector at (8, 10) -> target (16, 14)
    expect(
      computeSentinelTargetTile({
        sentinelId: 'orbit',
        sentinelTile: { col: 9, row: 10 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 12 },
        playerDir: Direction.RIGHT,
        vectorTile: { col: 8, row: 10 },
      })
    ).toEqual({ col: 16, row: 14 });
  });

  it('DRIFT pursues when >= 6 tiles away and retreats to patrol anchor inside 6 tiles', () => {
    expect(
      computeSentinelTargetTile({
        sentinelId: 'drift',
        sentinelTile: { col: 4, row: 10 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 10 },
        playerDir: Direction.LEFT,
        vectorTile: { col: 1, row: 1 },
      })
    ).toEqual({ col: 10, row: 10 });

    expect(
      computeSentinelTargetTile({
        sentinelId: 'drift',
        sentinelTile: { col: 5, row: 10 },
        mode: SentinelMode.PURSUE,
        playerTile: { col: 10, row: 10 },
        playerDir: Direction.LEFT,
        vectorTile: { col: 1, row: 1 },
      })
    ).toEqual(PATROL_ANCHORS.drift);
  });

  it('RETURNING sentinels navigate straight to the Docking Hub entry node', () => {
    expect(
      computeSentinelTargetTile({
        sentinelId: 'vector',
        sentinelTile: { col: 18, row: 18 },
        mode: SentinelMode.RETURNING,
        playerTile: { col: 1, row: 1 },
        playerDir: Direction.LEFT,
        vectorTile: { col: 18, row: 18 },
      })
    ).toEqual(HUB_EXIT_TILE);
  });

  it('breaks equal-distance ties strictly in UP > RIGHT > DOWN > LEFT priority without reversing', () => {
    const openGrid: TileType[][] = Array.from({ length: 5 }, () =>
      Array.from({ length: 5 }, () => TileType.EMPTY)
    );

    // Moving RIGHT -> candidates are UP, RIGHT, DOWN (LEFT is reverse). Equal distance -> picks UP.
    expect(
      chooseNextSentinelDirection({
        grid: openGrid,
        tile: { col: 2, row: 2 },
        currentDir: Direction.RIGHT,
        mode: SentinelMode.PURSUE,
        targetTile: { col: 2, row: 2 },
        allowHubGate: false,
      })
    ).toBe(Direction.UP);

    // Moving DOWN -> UP is reverse; candidates RIGHT, DOWN, LEFT tie -> picks RIGHT.
    expect(
      chooseNextSentinelDirection({
        grid: openGrid,
        tile: { col: 2, row: 2 },
        currentDir: Direction.DOWN,
        mode: SentinelMode.PURSUE,
        targetTile: { col: 2, row: 2 },
        allowHubGate: false,
      })
    ).toBe(Direction.RIGHT);
  });
});

describe('Neon Labyrinth Scoring, Overdrive Combos, and Sector Progression', () => {
  it('awards Shard (15), Overdrive Core (75), and escalating 250->500->1000->2000 capture combos', () => {
    const engine = new GameEngine({ randomFn: () => 0.25 });
    engine.forcePlayingState();

    // Place Spark on a Data Shard at (8, 17)
    engine.player.x = 8.5;
    engine.player.y = 17.5;
    engine.player.dir = Direction.LEFT;
    engine.player.queuedDir = Direction.LEFT;
    engine.step(FIXED_DT);
    expect(engine.getScore()).toBe(SCORE_SHARD);

    // Place Spark on an Overdrive Core at (1, 17)
    engine.player.x = 1.5;
    engine.player.y = 17.5;
    engine.player.pickupPauseFrames = 0;
    engine.step(FIXED_DT);
    expect(engine.getScore()).toBe(SCORE_SHARD + SCORE_OVERDRIVE_CORE);
    expect(engine.getOverdriveTimerMs()).toBeGreaterThan(0);
    expect(engine.vector.mode).toBe(SentinelMode.GLITCHED);

    let runningScore = engine.getScore();
    for (let i = 0; i < engine.sentinels.length; i++) {
      const sentinel = engine.sentinels[i]!;
      sentinel.hubState = HubState.ACTIVE;
      sentinel.mode = SentinelMode.GLITCHED;
      sentinel.x = engine.player.x;
      sentinel.y = engine.player.y;

      engine.step(FIXED_DT);
      runningScore += SENTINEL_COMBO_SCORES[i]!;
      expect(engine.getScore()).toBe(runningScore);
      expect(sentinel.mode).toBe(SentinelMode.RETURNING);
      expect(engine.getGameState()).toBe(GameState.CAPTURE_FREEZE);

      for (let f = 0; f < 50; f++) {
        engine.step(FIXED_DT);
      }
      expect(engine.getGameState()).toBe(GameState.PLAYING);
      sentinel.x = 19.5;
      sentinel.y = 1.5;
    }
  });

  it('triggers SHATTERED on active Sentinel hit and awards a Bonus Core at 15,000 points', () => {
    const engine = new GameEngine({ randomFn: () => 0.5 });
    engine.forcePlayingState();
    const startLives = engine.getLives();

    // Score past BONUS_CORE_SCORE (15,000) via Overdrive captures with deterministic guard
    let safetyTurns = 0;
    while (engine.getScore() < BONUS_CORE_SCORE && safetyTurns < 30) {
      safetyTurns++;
      engine.forcePlayingState();
      engine.vector.hubState = HubState.ACTIVE;
      engine.vector.mode = SentinelMode.GLITCHED;
      engine.vector.x = engine.player.x;
      engine.vector.y = engine.player.y;
      engine.step(FIXED_DT);
    }
    expect(engine.getScore()).toBeGreaterThanOrEqual(BONUS_CORE_SCORE);
    expect(engine.getLives()).toBe(startLives + 1);

    // Collide with an active pursuing Sentinel -> SHATTERED -> lose 1 life -> READY
    engine.forcePlayingState();
    engine.vector.hubState = HubState.ACTIVE;
    engine.vector.mode = SentinelMode.PURSUE;
    engine.vector.x = engine.player.x;
    engine.vector.y = engine.player.y;
    engine.step(FIXED_DT);
    expect(engine.getGameState()).toBe(GameState.SHATTERED);

    for (let i = 0; i < 120; i++) {
      engine.step(FIXED_DT);
    }
    expect(engine.getLives()).toBe(startLives);
    expect(engine.getGameState()).toBe(GameState.READY);
  });
});
