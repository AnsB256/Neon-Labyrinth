import React from 'react';
import { APP_TITLE } from '../game/constants';
import { Direction, GameState } from '../game/types';
import { SparkCoreIcon } from './HudBottom';

export interface KeyboardDeckProps {
  readonly gameState: GameState;
  readonly activeKeyDir: Direction;
  readonly queuedDir: Direction;
  readonly isMuted: boolean;
  readonly crtEnabled: boolean;
  readonly onPrimaryAction: () => void;
  readonly onTogglePause: () => void;
  readonly onRestart: () => void;
  readonly onReturnToTitle: () => void;
  readonly onToggleMute: () => void;
  readonly onToggleCrt: () => void;
  readonly onOpenSettings: () => void;
}

export interface LandscapeSideHudProps {
  readonly score: number;
  readonly highScore: number;
  readonly sector: number;
  readonly lives: number;
  readonly isMuted: boolean;
  readonly gameState: GameState;
  readonly onTogglePause: () => void;
  readonly onToggleMute: () => void;
  readonly onOpenSettings: () => void;
}

interface ArcadeCabinetProps {
  readonly crtEnabled: boolean;
  readonly topHud: React.ReactNode;
  readonly bottomHud: React.ReactNode;
  readonly touchControls: React.ReactNode;
  readonly landscapeTouchControls: React.ReactNode;
  readonly landscapeHud: LandscapeSideHudProps;
  readonly keyboardDeck: KeyboardDeckProps;
  readonly children: React.ReactNode;
}

const KeyCapCell: React.FC<{
  readonly label: string;
  readonly dir: Direction;
  readonly activeDir: Direction;
  readonly queuedDir: Direction;
  readonly showBuffered: boolean;
}> = ({ label, dir, activeDir, queuedDir, showBuffered }) => {
  const isPressed = activeDir === dir;
  const isQueued = !isPressed && showBuffered && queuedDir === dir;
  const stateClass = isPressed
    ? 'arcade-keycap-active'
    : isQueued
      ? 'arcade-keycap-queued'
      : 'arcade-keycap';

  return (
    <kbd
      className={`flex items-center justify-center h-8 w-8 rounded text-[11px] font-bold select-none ${stateClass}`}
    >
      {label}
    </kbd>
  );
};

function getPrimaryLabel(gameState: GameState): string {
  switch (gameState) {
    case GameState.ATTRACT:
      return 'START MISSION';
    case GameState.READY:
      return 'SKIP READY';
    case GameState.PAUSED:
      return 'SELECT ITEM';
    case GameState.GAME_OVER:
      return 'PLAY AGAIN';
    default:
      return 'ACTIVE PLAY';
  }
}

const DesktopKeyboardDeck: React.FC<KeyboardDeckProps> = ({
  gameState,
  activeKeyDir,
  queuedDir,
  isMuted,
  crtEnabled,
  onPrimaryAction,
  onTogglePause,
  onRestart,
  onReturnToTitle,
  onToggleMute,
  onToggleCrt,
  onOpenSettings,
}) => {
  const isPlayingOrReady =
    gameState === GameState.PLAYING ||
    gameState === GameState.READY ||
    gameState === GameState.CAPTURE_FREEZE;

  const canPrimary =
    gameState === GameState.ATTRACT ||
    gameState === GameState.READY ||
    gameState === GameState.PAUSED ||
    gameState === GameState.GAME_OVER;

  const canPause =
    gameState === GameState.PLAYING ||
    gameState === GameState.READY ||
    gameState === GameState.PAUSED ||
    gameState === GameState.CAPTURE_FREEZE;

  const blurAnd =
    (fn: () => void) =>
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.currentTarget.blur();
      fn();
    };

  return (
    <aside
      aria-label="Desktop keyboard command console"
      className="hidden lg:flex w-[264px] shrink-0 flex-col justify-between rounded-2xl border-2 border-emerald-900/70 bg-gradient-to-b from-[#0b1822] via-[#08111a] to-[#060b12] p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-emerald-900/60 pb-2">
          <div>
            <div className="text-xs font-black text-emerald-300 tracking-wider">
              CONTROLS
            </div>
            <div className="text-[9px] text-slate-400 tracking-widest">
              KEYBOARD DECK
            </div>
          </div>
          <span className="px-2 py-0.5 rounded border border-emerald-600/60 bg-emerald-950/60 text-[9px] font-bold text-emerald-200">
            {gameState}
          </span>
        </div>

        {/* Live Dual Keycap Steering Visualizer */}
        <div className="rounded-xl border border-emerald-900/60 bg-[#050c14] p-3 space-y-2">
          <div className="flex items-center justify-between text-[9px] font-bold">
            <span className="text-slate-400">STEER</span>
            <span className="text-cyan-300">
              NEXT: {isPlayingOrReady && queuedDir !== Direction.NONE ? queuedDir : '---'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col items-center gap-1">
              <KeyCapCell
                label="W"
                dir={Direction.UP}
                activeDir={activeKeyDir}
                queuedDir={queuedDir}
                showBuffered={isPlayingOrReady}
              />
              <div className="flex gap-1">
                <KeyCapCell
                  label="A"
                  dir={Direction.LEFT}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
                <KeyCapCell
                  label="S"
                  dir={Direction.DOWN}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
                <KeyCapCell
                  label="D"
                  dir={Direction.RIGHT}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
              </div>
            </div>

            <span className="text-[9px] text-slate-600 font-bold">OR</span>

            <div className="flex flex-col items-center gap-1">
              <KeyCapCell
                label="↑"
                dir={Direction.UP}
                activeDir={activeKeyDir}
                queuedDir={queuedDir}
                showBuffered={isPlayingOrReady}
              />
              <div className="flex gap-1">
                <KeyCapCell
                  label="←"
                  dir={Direction.LEFT}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
                <KeyCapCell
                  label="↓"
                  dir={Direction.DOWN}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
                <KeyCapCell
                  label="→"
                  dir={Direction.RIGHT}
                  activeDir={activeKeyDir}
                  queuedDir={queuedDir}
                  showBuffered={isPlayingOrReady}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Shortcuts */}
        <div className="space-y-1.5 text-[10px] font-bold">
          <button
            type="button"
            tabIndex={-1}
            disabled={!canPrimary}
            onClick={blurAnd(onPrimaryAction)}
            className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 ${
              canPrimary
                ? 'border-amber-400/50 bg-amber-950/25 text-amber-200 hover:bg-amber-950/45'
                : 'border-slate-800 bg-[#060c14] text-slate-500'
            }`}
          >
            <span>{getPrimaryLabel(gameState)}</span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">ENTER</kbd>
          </button>

          <button
            type="button"
            tabIndex={-1}
            disabled={!canPause}
            onClick={blurAnd(onTogglePause)}
            className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 ${
              canPause
                ? 'border-emerald-800/70 bg-[#09151f] text-slate-200 hover:border-emerald-400/60'
                : 'border-slate-800 bg-[#060c14] text-slate-600'
            }`}
          >
            <span>{gameState === GameState.PAUSED ? 'RESUME' : 'PAUSE'}</span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">P / ESC</kbd>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onRestart)}
            className="w-full flex items-center justify-between rounded-lg border border-emerald-800/70 bg-[#09151f] text-slate-200 hover:border-amber-400/60 px-2.5 py-2"
          >
            <span>RESTART</span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">R</kbd>
          </button>

          <button
            type="button"
            tabIndex={-1}
            disabled={gameState === GameState.ATTRACT}
            onClick={blurAnd(onReturnToTitle)}
            className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-2 ${
              gameState !== GameState.ATTRACT
                ? 'border-emerald-800/70 bg-[#09151f] text-slate-200 hover:border-cyan-400/60'
                : 'border-slate-800 bg-[#060c14] text-slate-600'
            }`}
          >
            <span>TITLE SCREEN</span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">Q</kbd>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onToggleMute)}
            className="w-full flex items-center justify-between rounded-lg border border-emerald-800/70 bg-[#09151f] text-slate-200 hover:border-cyan-400/60 px-2.5 py-2"
          >
            <span>
              AUDIO:{' '}
              <span className={isMuted ? 'text-rose-400' : 'text-cyan-300'}>
                {isMuted ? 'MUTED' : 'ON'}
              </span>
            </span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">M</kbd>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onToggleCrt)}
            className="w-full flex items-center justify-between rounded-lg border border-emerald-800/70 bg-[#09151f] text-slate-200 hover:border-emerald-400/60 px-2.5 py-2"
          >
            <span>
              SCANLINE:{' '}
              <span className={crtEnabled ? 'text-emerald-300' : 'text-slate-500'}>
                {crtEnabled ? 'ON' : 'OFF'}
              </span>
            </span>
            <kbd className="arcade-keycap rounded px-1.5 py-0.5 text-[8px]">C</kbd>
          </button>
        </div>
      </div>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onOpenSettings)}
        className="mt-3 w-full rounded-lg border border-emerald-700/60 bg-[#061119] py-2 text-[10px] font-bold text-emerald-300 hover:border-emerald-400"
      >
        HOW TO PLAY &amp; SETTINGS
      </button>
    </aside>
  );
};

export const ArcadeCabinet: React.FC<ArcadeCabinetProps> = ({
  crtEnabled,
  topHud,
  bottomHud,
  touchControls,
  landscapeTouchControls,
  landscapeHud,
  keyboardDeck,
  children,
}) => {
  const canPause =
    landscapeHud.gameState === GameState.PLAYING ||
    landscapeHud.gameState === GameState.READY ||
    landscapeHud.gameState === GameState.PAUSED ||
    landscapeHud.gameState === GameState.CAPTURE_FREEZE;

  const blurAnd =
    (fn: () => void) =>
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.currentTarget.blur();
      fn();
    };

  return (
    <div className="safe-shell h-[100dvh] w-full bg-[#060913] bg-[radial-gradient(ellipse_at_top,_rgba(0,184,141,0.18)_0%,_rgba(6,9,19,1)_65%)] flex items-center justify-center overflow-hidden select-none">
      <div className="w-full h-full max-w-[820px] flex flex-row items-center justify-center gap-2 sm:gap-3 lg:gap-4">
        {/* Compact Phone Landscape Left D-Pad */}
        <div className="mobile-landscape-only shrink-0 items-center justify-center px-1">
          {landscapeTouchControls}
        </div>

        {/* Main Mobile-First Playfield Console */}
        <div className="w-full max-w-[480px] lg:w-auto h-full lg:h-auto max-h-full rounded-2xl border border-emerald-900/70 bg-gradient-to-b from-[#0c1923] via-[#08111a] to-[#060b12] p-2 sm:p-3 shadow-[0_20px_60px_rgba(0,0,0,0.85)] flex flex-col justify-between">
          {/* Compact Top Brand Header (hidden in tight phone landscape) */}
          <div className="mobile-portrait-only mb-1.5 rounded-lg border border-emerald-500/30 bg-gradient-to-r from-[#071c22] via-[#0d2730] to-[#071c22] px-2.5 py-1 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rotate-45 bg-[#ff3864]" />
              <span className="inline-block h-2 w-2 rotate-45 bg-[#a855f7]" />
              <span className="inline-block h-2 w-2 rotate-45 bg-[#38bdf8]" />
              <span className="inline-block h-2 w-2 rotate-45 bg-[#a3e635]" />
            </div>
            <h1 className="text-[11px] sm:text-xs font-black tracking-[0.18em] text-[#5effd6] neon-title-glow">
              {APP_TITLE}
            </h1>
            <span className="text-[9px] font-bold text-amber-300/90 tracking-wider">
              v1.0
            </span>
          </div>

          {/* Recessed Playfield Housing */}
          <div className="relative flex-1 min-h-0 rounded-xl border-2 border-emerald-900/80 bg-[#060913] p-1.5 sm:p-2 labyrinth-frame-glow overflow-hidden flex flex-col justify-between">
            <div className="mobile-portrait-only mb-1 shrink-0">{topHud}</div>

            {/* Aspect-Locked 21:23 Playfield Stage */}
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <div
                className={`playfield-stage relative h-full max-h-full max-w-full lg:h-[min(calc(100dvh-185px),520px)] aspect-[21/23] bg-[#060913] overflow-hidden rounded-md ${
                  crtEnabled ? 'crt-glow' : ''
                }`}
              >
                {children}

                {crtEnabled && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-20 crt-scanlines opacity-65"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-20 crt-vignette"
                    />
                  </>
                )}
              </div>
            </div>

            <div className="mobile-portrait-only mt-1.5 shrink-0">{bottomHud}</div>
          </div>

          {/* Portrait Mobile Touch D-Pad */}
          <div className="mobile-portrait-only mt-2 shrink-0">{touchControls}</div>
        </div>

        {/* Compact Phone Landscape Right HUD & Action Column */}
        <aside
          aria-label="Landscape status and controls"
          className="mobile-landscape-only w-[132px] shrink-0 flex-col justify-between gap-2 rounded-xl border border-emerald-900/70 bg-[#08121b] p-2.5 h-full max-h-[340px]"
        >
          <div className="space-y-1.5 text-[10px] font-bold">
            <div>
              <div className="text-[8px] text-emerald-300">SCORE</div>
              <div className="text-white tabular-nums">{landscapeHud.score}</div>
            </div>
            <div>
              <div className="text-[8px] text-amber-300">BEST</div>
              <div className="text-white tabular-nums">{landscapeHud.highScore}</div>
            </div>
            <div>
              <div className="text-[8px] text-cyan-300">SECTOR</div>
              <div className="text-white tabular-nums">
                {String(landscapeHud.sector).padStart(2, '0')}
              </div>
            </div>
            <div className="flex items-center gap-1 pt-0.5">
              {Array.from({ length: Math.max(0, Math.min(landscapeHud.lives, 4)) }).map(
                (_, idx) => (
                  <SparkCoreIcon key={idx} size={13} />
                )
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {canPause && (
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(landscapeHud.onTogglePause)}
                className="min-h-[40px] rounded-lg border border-amber-400/60 bg-amber-950/40 text-amber-200 text-[10px] font-bold active:bg-amber-400 active:text-slate-950"
              >
                {landscapeHud.gameState === GameState.PAUSED ? 'RESUME' : 'PAUSE'}
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(landscapeHud.onToggleMute)}
              className="min-h-[40px] rounded-lg border border-cyan-400/50 bg-cyan-950/40 text-cyan-200 text-[10px] font-bold"
            >
              {landscapeHud.isMuted ? 'SFX: OFF' : 'SFX: ON'}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(landscapeHud.onOpenSettings)}
              className="min-h-[40px] rounded-lg border border-emerald-500/50 bg-emerald-950/40 text-emerald-200 text-[10px] font-bold"
            >
              MENU
            </button>
          </div>
        </aside>

        {/* Desktop Keyboard Command Console */}
        <DesktopKeyboardDeck {...keyboardDeck} />
      </div>
    </div>
  );
};
