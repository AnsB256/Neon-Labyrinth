import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArcadeCabinet } from './components/ArcadeCabinet';
import { GameOverlay } from './components/GameOverlay';
import { HudBottom } from './components/HudBottom';
import { HudTop } from './components/HudTop';
import { TouchControls, useSwipeDirection } from './components/TouchControls';
import { GameEngine, loadPersistedPrefs } from './game/GameEngine';
import { INITIAL_LIVES, SECTOR_LAYOUT_NAMES } from './game/constants';
import { DirectionalKeyStack, mapKeyboardEvent } from './game/keyboardInput';
import { Direction, GameState, HudSnapshot } from './game/types';
import { registerAndroidLifecycle } from './platform/androidLifecycle';

const PAUSE_MENU_COUNT = 4;

function createInitialHud(): HudSnapshot {
  const prefs = loadPersistedPrefs();
  return {
    score: 0,
    highScore: prefs.highScore,
    lives: INITIAL_LIVES,
    sector: 1,
    sectorName: SECTOR_LAYOUT_NAMES[0],
    gameState: GameState.ATTRACT,
    pauseReason: null,
    queuedDirection: Direction.LEFT,
    activeRelic: null,
    collectedRelics: [],
    isMuted: prefs.isMuted,
    crtEnabled: prefs.crtEnabled,
    showTouchPad: prefs.showTouchPad,
  };
}

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const keyStackRef = useRef<DirectionalKeyStack>(new DirectionalKeyStack());
  const pauseMenuIndexRef = useRef<number>(0);
  const settingsOpenRef = useRef<boolean>(false);

  // React only stores discrete HUD / UI modal states — never 60Hz ticks or entity positions.
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);
  const [activeKeyDir, setActiveKeyDir] = useState<Direction>(Direction.NONE);
  const [pauseMenuIndex, setPauseMenuIndex] = useState<number>(0);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const setSettingsVisible = useCallback((open: boolean): void => {
    settingsOpenRef.current = open;
    setSettingsOpen(open);
    if (open) {
      engineRef.current?.pauseIfActive('manual');
    }
  }, []);

  const updatePauseMenuIndex = useCallback((next: number): void => {
    const wrapped = ((next % PAUSE_MENU_COUNT) + PAUSE_MENU_COUNT) % PAUSE_MENU_COUNT;
    pauseMenuIndexRef.current = wrapped;
    setPauseMenuIndex(wrapped);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine({ canvas });
    engineRef.current = engine;
    const keyStack = keyStackRef.current;

    const unsubscribe = engine.subscribeHud((snapshot) => {
      setHud(snapshot);
      if (snapshot.gameState === GameState.PAUSED) {
        pauseMenuIndexRef.current = 0;
        setPauseMenuIndex(0);
      }
    });

    engine.startLoop();

    const onResize = (): void => {
      engine.handleResize();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    const handleBackgroundPause = (reason: 'background' | 'blur'): void => {
      keyStack.clear();
      setActiveKeyDir(Direction.NONE);
      engine.pauseIfActive(reason);
    };

    const onWindowBlur = (): void => {
      handleBackgroundPause('blur');
    };

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        handleBackgroundPause('background');
      }
    };

    const cleanupAndroid = registerAndroidLifecycle({
      getGameState: () => engine.getGameState(),
      isSettingsOpen: () => settingsOpenRef.current,
      onCloseSettings: () => setSettingsVisible(false),
      onPause: (reason) => {
        keyStack.clear();
        setActiveKeyDir(Direction.NONE);
        engine.pauseIfActive(reason);
      },
      onReturnToTitle: () => {
        keyStack.clear();
        setActiveKeyDir(Direction.NONE);
        engine.returnToAttract();
      },
      onBackground: () => handleBackgroundPause('background'),
    });

    const onKeyDown = (event: KeyboardEvent): void => {
      const action = mapKeyboardEvent(event);
      if (!action) return;

      engine.unlockAudio();

      if (settingsOpenRef.current) {
        if (!event.repeat && (action.type === 'pause' || action.type === 'confirm')) {
          event.preventDefault();
          setSettingsVisible(false);
        }
        return;
      }

      if (action.type === 'direction') {
        event.preventDefault();
        const state = engine.getGameState();

        if (state === GameState.PAUSED) {
          if (event.repeat) return;
          if (action.direction === Direction.UP) {
            updatePauseMenuIndex(pauseMenuIndexRef.current - 1);
          } else if (action.direction === Direction.DOWN) {
            updatePauseMenuIndex(pauseMenuIndexRef.current + 1);
          }
          return;
        }

        const keyId = event.code || event.key;
        const nextDir = keyStack.press(keyId, action.direction);
        setActiveKeyDir((prev) => (prev === nextDir ? prev : nextDir));
        engine.setDirection(nextDir);
        return;
      }

      if (event.repeat) {
        event.preventDefault();
        return;
      }

      switch (action.type) {
        case 'pause':
          event.preventDefault();
          engine.togglePause();
          break;

        case 'mute':
          event.preventDefault();
          engine.toggleMute();
          break;

        case 'crt':
          event.preventDefault();
          engine.toggleCrt();
          break;

        case 'restart':
          event.preventDefault();
          keyStack.clear();
          setActiveKeyDir(Direction.NONE);
          engine.startNewGame();
          break;

        case 'title': {
          const state = engine.getGameState();
          if (state !== GameState.ATTRACT) {
            event.preventDefault();
            keyStack.clear();
            setActiveKeyDir(Direction.NONE);
            engine.returnToAttract();
          }
          break;
        }

        case 'confirm': {
          const state = engine.getGameState();
          if (state === GameState.ATTRACT || state === GameState.GAME_OVER) {
            event.preventDefault();
            engine.startNewGame();
          } else if (state === GameState.READY) {
            event.preventDefault();
            engine.skipReady();
          } else if (state === GameState.PAUSED) {
            event.preventDefault();
            const idx = pauseMenuIndexRef.current;
            if (idx === 0) engine.togglePause();
            else if (idx === 1) engine.startNewGame();
            else if (idx === 2) setSettingsVisible(true);
            else engine.returnToAttract();
          }
          break;
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      const action = mapKeyboardEvent(event);
      if (!action || action.type !== 'direction') return;

      const keyId = event.code || event.key;
      const fallbackDir = keyStack.release(keyId);
      const active = keyStack.getActiveDirection();
      setActiveKeyDir((prev) => (prev === active ? prev : active));

      if (fallbackDir !== null) {
        engine.setDirection(fallbackDir);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cleanupAndroid();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      keyStack.clear();
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
    };
  }, [setSettingsVisible, updatePauseMenuIndex]);

  const handleStartGame = useCallback((): void => {
    setSettingsVisible(false);
    keyStackRef.current.clear();
    setActiveKeyDir(Direction.NONE);
    engineRef.current?.startNewGame();
  }, [setSettingsVisible]);

  const handleResumeGame = useCallback((): void => {
    setSettingsVisible(false);
    engineRef.current?.togglePause();
  }, [setSettingsVisible]);

  const handleReturnToTitle = useCallback((): void => {
    setSettingsVisible(false);
    keyStackRef.current.clear();
    setActiveKeyDir(Direction.NONE);
    engineRef.current?.returnToAttract();
  }, [setSettingsVisible]);

  const handlePrimaryAction = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = engine.getGameState();
    if (state === GameState.ATTRACT || state === GameState.GAME_OVER) {
      handleStartGame();
    } else if (state === GameState.READY) {
      engine.skipReady();
    } else if (state === GameState.PAUSED) {
      const idx = pauseMenuIndexRef.current;
      if (idx === 0) engine.togglePause();
      else if (idx === 1) handleStartGame();
      else if (idx === 2) setSettingsVisible(true);
      else handleReturnToTitle();
    }
  }, [handleReturnToTitle, handleStartGame, setSettingsVisible]);

  const handleToggleMute = useCallback((): void => {
    engineRef.current?.toggleMute();
  }, []);

  const handleToggleCrt = useCallback((): void => {
    engineRef.current?.toggleCrt();
  }, []);

  const handleToggleTouchPad = useCallback((): void => {
    engineRef.current?.toggleTouchPad();
  }, []);

  const handleDirection = useCallback((dir: Direction): void => {
    engineRef.current?.setDirection(dir);
  }, []);

  const handleOpenSettings = useCallback((): void => {
    setSettingsVisible(true);
  }, [setSettingsVisible]);

  const handleCloseSettings = useCallback((): void => {
    setSettingsVisible(false);
  }, [setSettingsVisible]);

  const swipeHandlers = useSwipeDirection(handleDirection);

  return (
    <ArcadeCabinet
      crtEnabled={hud.crtEnabled}
      topHud={
        <HudTop
          score={hud.score}
          highScore={hud.highScore}
          sector={hud.sector}
          sectorName={hud.sectorName}
          gameState={hud.gameState}
        />
      }
      bottomHud={
        <HudBottom
          lives={hud.lives}
          collectedRelics={hud.collectedRelics}
          activeRelic={hud.activeRelic}
          isMuted={hud.isMuted}
          gameState={hud.gameState}
          onToggleMute={handleToggleMute}
          onTogglePause={handleResumeGame}
          onOpenSettings={handleOpenSettings}
        />
      }
      touchControls={
        <TouchControls
          visible={hud.showTouchPad}
          queuedDir={hud.queuedDirection}
          onDirection={handleDirection}
        />
      }
      landscapeTouchControls={
        <TouchControls
          visible={hud.showTouchPad}
          queuedDir={hud.queuedDirection}
          compact
          onDirection={handleDirection}
        />
      }
      landscapeHud={{
        score: hud.score,
        highScore: hud.highScore,
        sector: hud.sector,
        lives: hud.lives,
        isMuted: hud.isMuted,
        gameState: hud.gameState,
        onTogglePause: handleResumeGame,
        onToggleMute: handleToggleMute,
        onOpenSettings: handleOpenSettings,
      }}
      keyboardDeck={{
        gameState: hud.gameState,
        activeKeyDir,
        queuedDir: hud.queuedDirection,
        isMuted: hud.isMuted,
        crtEnabled: hud.crtEnabled,
        onPrimaryAction: handlePrimaryAction,
        onTogglePause: handleResumeGame,
        onRestart: handleStartGame,
        onReturnToTitle: handleReturnToTitle,
        onToggleMute: handleToggleMute,
        onToggleCrt: handleToggleCrt,
        onOpenSettings: handleOpenSettings,
      }}
    >
      <div
        className="relative w-full h-full touch-none outline-none"
        onTouchStart={swipeHandlers.onTouchStart}
        onTouchMove={swipeHandlers.onTouchMove}
        onTouchEnd={swipeHandlers.onTouchEnd}
        onTouchCancel={swipeHandlers.onTouchCancel}
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full pixel-canvas"
          aria-label="Neon Labyrinth Playfield"
        />

        <GameOverlay
          gameState={hud.gameState}
          pauseReason={hud.pauseReason}
          pauseMenuIndex={pauseMenuIndex}
          settingsOpen={settingsOpen}
          score={hud.score}
          highScore={hud.highScore}
          sector={hud.sector}
          isMuted={hud.isMuted}
          crtEnabled={hud.crtEnabled}
          showTouchPad={hud.showTouchPad}
          onStartGame={handleStartGame}
          onResumeGame={handleResumeGame}
          onReturnToTitle={handleReturnToTitle}
          onOpenSettings={handleOpenSettings}
          onCloseSettings={handleCloseSettings}
          onToggleMute={handleToggleMute}
          onToggleCrt={handleToggleCrt}
          onToggleTouchPad={handleToggleTouchPad}
          onPauseMenuHover={updatePauseMenuIndex}
        />
      </div>
    </ArcadeCabinet>
  );
};

export default App;
