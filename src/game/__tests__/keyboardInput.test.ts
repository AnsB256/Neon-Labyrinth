import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../constants';
import { GameEngine } from '../GameEngine';
import { DirectionalKeyStack, mapKeyboardEvent } from '../keyboardInput';
import { Direction, GameState } from '../types';
import { resolveBackAction } from '../../platform/androidLifecycle';

describe('Desktop Keyboard Mapping & Rollover Stack', () => {
  it('maps Arrows, WASD, Numpad 8/4/2/6, and command hotkeys via physical event.code', () => {
    expect(mapKeyboardEvent({ code: 'KeyW', key: 'ц' })).toEqual({
      type: 'direction',
      direction: Direction.UP,
    });
    expect(mapKeyboardEvent({ code: 'ArrowLeft', key: 'ArrowLeft' })).toEqual({
      type: 'direction',
      direction: Direction.LEFT,
    });
    expect(mapKeyboardEvent({ code: 'Numpad6', key: '6' })).toEqual({
      type: 'direction',
      direction: Direction.RIGHT,
    });
    expect(mapKeyboardEvent({ code: 'KeyP', key: 'p' })).toEqual({ type: 'pause' });
    expect(mapKeyboardEvent({ code: 'Escape', key: 'Escape' })).toEqual({ type: 'pause' });
    expect(mapKeyboardEvent({ code: 'KeyR', key: 'r' })).toEqual({ type: 'restart' });
    expect(mapKeyboardEvent({ code: 'KeyQ', key: 'q' })).toEqual({ type: 'title' });
    expect(mapKeyboardEvent({ code: 'KeyM', key: 'm' })).toEqual({ type: 'mute' });
    expect(mapKeyboardEvent({ code: 'KeyC', key: 'c' })).toEqual({ type: 'crt' });
    expect(mapKeyboardEvent({ code: 'Space', key: ' ' })).toEqual({ type: 'confirm' });
  });

  it('never hijacks browser modifier chords (Ctrl/Meta/Alt)', () => {
    expect(mapKeyboardEvent({ code: 'KeyR', key: 'r', ctrlKey: true })).toBeNull();
    expect(mapKeyboardEvent({ code: 'KeyW', key: 'w', metaKey: true })).toBeNull();
    expect(mapKeyboardEvent({ code: 'ArrowLeft', key: 'ArrowLeft', altKey: true })).toBeNull();
    expect(mapKeyboardEvent({ code: 'KeyC', key: 'c', ctrlKey: true })).toBeNull();
  });

  it('supports N-key rollover fallback when releasing a newly pressed turn key', () => {
    const stack = new DirectionalKeyStack();

    expect(stack.press('ArrowRight', Direction.RIGHT)).toBe(Direction.RIGHT);
    expect(stack.press('ArrowUp', Direction.UP)).toBe(Direction.UP);
    expect(stack.getActiveDirection()).toBe(Direction.UP);

    expect(stack.release('ArrowUp')).toBe(Direction.RIGHT);
    expect(stack.getActiveDirection()).toBe(Direction.RIGHT);

    expect(stack.release('ArrowRight')).toBeNull();
    expect(stack.getActiveDirection()).toBe(Direction.NONE);
  });
});

describe('Android Back Navigation & Background Lifecycle', () => {
  it('resolves Android Back consistently across settings, gameplay, pause, and title', () => {
    expect(resolveBackAction(GameState.PLAYING, true)).toBe('close_settings');
    expect(resolveBackAction(GameState.ATTRACT, true)).toBe('close_settings');
    expect(resolveBackAction(GameState.PLAYING, false)).toBe('pause');
    expect(resolveBackAction(GameState.READY, false)).toBe('pause');
    expect(resolveBackAction(GameState.CAPTURE_FREEZE, false)).toBe('pause');
    expect(resolveBackAction(GameState.PAUSED, false)).toBe('return_title');
    expect(resolveBackAction(GameState.GAME_OVER, false)).toBe('return_title');
    expect(resolveBackAction(GameState.ATTRACT, false)).toBe('exit_app');
    expect(resolveBackAction(GameState.SHATTERED, false)).toBe('ignore');
    expect(resolveBackAction(GameState.SECTOR_CLEAR, false)).toBe('ignore');
  });

  it('pauses safely on app background, preserves progress, and requires intentional resume', () => {
    const engine = new GameEngine();
    engine.startNewGame();

    // Pre-buffer direction during READY and skip READY after brief debounce
    engine.setDirection(Direction.RIGHT);
    expect(engine.getHudSnapshot().queuedDirection).toBe(Direction.RIGHT);
    engine.skipReady();
    expect(engine.getGameState()).toBe(GameState.READY);

    for (let i = 0; i < 20; i++) {
      engine.step(FIXED_DT);
    }
    engine.skipReady();
    expect(engine.getGameState()).toBe(GameState.PLAYING);

    // Backgrounding pauses cleanly with 'background' reason
    expect(engine.pauseIfActive('background')).toBe(true);
    expect(engine.getGameState()).toBe(GameState.PAUSED);
    expect(engine.getHudSnapshot().pauseReason).toBe('background');

    // Stepping simulation while paused never resumes automatically
    for (let i = 0; i < 60; i++) {
      engine.step(FIXED_DT);
    }
    expect(engine.getGameState()).toBe(GameState.PAUSED);

    // Intentional resume returns to PLAYING
    engine.togglePause();
    expect(engine.getGameState()).toBe(GameState.PLAYING);
    expect(engine.getHudSnapshot().pauseReason).toBeNull();

    // Return to title resets cleanly to ATTRACT
    engine.returnToAttract();
    expect(engine.getGameState()).toBe(GameState.ATTRACT);
  });
});
