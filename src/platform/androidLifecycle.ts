import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { GameState } from '../game/types';

export type BackNavAction =
  | 'close_settings'
  | 'pause'
  | 'return_title'
  | 'exit_app'
  | 'ignore';

/**
 * Pure Android Back navigation policy:
 * - Closes open Settings/Help modal first
 * - Pauses active gameplay instead of discarding progress or exiting
 * - Returns to Title Screen from Pause or Game Over
 * - Exits cleanly only from Title Screen (ATTRACT)
 */
export function resolveBackAction(
  gameState: GameState,
  settingsOpen: boolean
): BackNavAction {
  if (settingsOpen) {
    return 'close_settings';
  }
  switch (gameState) {
    case GameState.PLAYING:
    case GameState.READY:
    case GameState.CAPTURE_FREEZE:
      return 'pause';
    case GameState.PAUSED:
    case GameState.GAME_OVER:
      return 'return_title';
    case GameState.ATTRACT:
      return 'exit_app';
    case GameState.SHATTERED:
    case GameState.SECTOR_CLEAR:
      return 'ignore';
  }
}

export interface AndroidLifecycleCallbacks {
  readonly getGameState: () => GameState;
  readonly isSettingsOpen: () => boolean;
  readonly onCloseSettings: () => void;
  readonly onPause: (reason: 'manual' | 'background') => void;
  readonly onReturnToTitle: () => void;
  readonly onBackground: () => void;
}

/**
 * Registers Capacitor native Android lifecycle listeners (appStateChange + backButton)
 * when running inside the Android WebView shell, with safe cleanup on teardown.
 */
export function registerAndroidLifecycle(
  callbacks: AndroidLifecycleCallbacks
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {
      // No-op on web browser builds
    };
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const attach = async (): Promise<void> => {
    const stateHandle = await CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        callbacks.onBackground();
      }
    });
    if (disposed) {
      await stateHandle.remove();
      return;
    }
    handles.push(stateHandle);

    const backHandle = await CapacitorApp.addListener('backButton', () => {
      const action = resolveBackAction(
        callbacks.getGameState(),
        callbacks.isSettingsOpen()
      );
      switch (action) {
        case 'close_settings':
          callbacks.onCloseSettings();
          break;
        case 'pause':
          callbacks.onPause('manual');
          break;
        case 'return_title':
          callbacks.onReturnToTitle();
          break;
        case 'exit_app':
          void CapacitorApp.exitApp();
          break;
        case 'ignore':
          break;
      }
    });
    if (disposed) {
      await backHandle.remove();
      return;
    }
    handles.push(backHandle);
  };

  void attach();

  return () => {
    disposed = true;
    for (const handle of handles) {
      void handle.remove();
    }
    handles.length = 0;
  };
}
