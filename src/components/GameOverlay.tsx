import React from 'react';
import { APP_SUBTITLE, APP_TITLE, SENTINEL_PROFILES } from '../game/constants';
import { GameState, PauseReason, SentinelId } from '../game/types';

interface GameOverlayProps {
  readonly gameState: GameState;
  readonly pauseReason: PauseReason;
  readonly pauseMenuIndex: number;
  readonly settingsOpen: boolean;
  readonly score: number;
  readonly highScore: number;
  readonly sector: number;
  readonly isMuted: boolean;
  readonly crtEnabled: boolean;
  readonly showTouchPad: boolean;
  readonly onStartGame: () => void;
  readonly onResumeGame: () => void;
  readonly onReturnToTitle: () => void;
  readonly onOpenSettings: () => void;
  readonly onCloseSettings: () => void;
  readonly onToggleMute: () => void;
  readonly onToggleCrt: () => void;
  readonly onToggleTouchPad: () => void;
  readonly onPauseMenuHover: (index: number) => void;
}

const SentinelGlyph: React.FC<{ readonly id: SentinelId; readonly color: string }> = ({
  id,
  color,
}) => {
  switch (id) {
    case 'vector':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-hidden="true">
          <polygon points="10,1 19,10 10,19 1,10" fill={color} stroke="#ffd0db" strokeWidth="1.2" />
          <rect x="5" y="7.5" width="10" height="5" fill="#060913" />
          <rect x="8" y="8.5" width="4" height="3" fill="#ffffff" />
        </svg>
      );
    case 'mirage':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-hidden="true">
          <polygon
            points="10,2 19,8 17,18 12.5,15 10,18 7.5,15 3,18 1,8"
            fill={color}
            stroke="#e9d5ff"
            strokeWidth="1.1"
          />
          <rect x="5" y="7" width="3.5" height="3.5" fill="#060913" />
          <rect x="11.5" y="7" width="3.5" height="3.5" fill="#060913" />
          <rect x="6" y="8" width="1.8" height="1.8" fill="#fef08a" />
          <rect x="12.5" y="8" width="1.8" height="1.8" fill="#fef08a" />
        </svg>
      );
    case 'orbit':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-hidden="true">
          <polygon
            points="10,1.5 18,6 18,14 10,18.5 2,14 2,6"
            fill={color}
            stroke="#bae6fd"
            strokeWidth="1.2"
          />
          <circle cx="10" cy="10" r="4" fill="#060913" />
          <rect x="8.5" y="8.5" width="3" height="3" fill="#ffffff" />
        </svg>
      );
    case 'drift':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0" aria-hidden="true">
          <polygon
            points="6,2 14,2 18,6 18,14 14,18 6,18 2,14 2,6"
            fill={color}
            stroke="#ecfccb"
            strokeWidth="1.1"
          />
          <rect x="5.5" y="6.5" width="9" height="7" fill="#060913" />
          <rect x="8" y="8" width="4" height="4" fill="#bef264" />
        </svg>
      );
  }
};

export const GameOverlay: React.FC<GameOverlayProps> = ({
  gameState,
  pauseReason,
  pauseMenuIndex,
  settingsOpen,
  score,
  highScore,
  sector,
  isMuted,
  crtEnabled,
  showTouchPad,
  onStartGame,
  onResumeGame,
  onReturnToTitle,
  onOpenSettings,
  onCloseSettings,
  onToggleMute,
  onToggleCrt,
  onToggleTouchPad,
  onPauseMenuHover,
}) => {
  const blurAnd =
    (handler: () => void) =>
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.currentTarget.blur();
      handler();
    };

  // Settings & Controls Modal takes priority over underlying overlays
  if (settingsOpen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings and how to play"
        className="absolute inset-0 z-30 flex items-center justify-center bg-[#04070f]/94 p-3 text-left overflow-y-auto"
      >
        <div className="w-full max-w-[340px] rounded-xl border-2 border-emerald-500/70 bg-[#08121b] p-4 shadow-[0_0_32px_rgba(0,184,141,0.3)] space-y-3">
          <div className="flex items-center justify-between border-b border-emerald-900/60 pb-2">
            <h2 className="text-xs font-bold tracking-widest text-emerald-300">
              SETTINGS &amp; GUIDE
            </h2>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close settings"
              onClick={blurAnd(onCloseSettings)}
              className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 active:bg-emerald-400 active:text-slate-950"
            >
              ✕
            </button>
          </div>

          {/* Preference Toggles */}
          <div className="space-y-2">
            <button
              type="button"
              tabIndex={-1}
              aria-pressed={!isMuted}
              onClick={blurAnd(onToggleMute)}
              className="w-full min-h-[44px] flex items-center justify-between px-3 rounded-lg border border-emerald-800/70 bg-[#0b1924] text-[11px] font-bold active:scale-[0.99]"
            >
              <span className="text-slate-200">SYNTH AUDIO</span>
              <span className={isMuted ? 'text-rose-400' : 'text-cyan-300'}>
                {isMuted ? 'MUTED' : 'ON'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-pressed={showTouchPad}
              onClick={blurAnd(onToggleTouchPad)}
              className="w-full min-h-[44px] flex items-center justify-between px-3 rounded-lg border border-emerald-800/70 bg-[#0b1924] text-[11px] font-bold active:scale-[0.99]"
            >
              <span className="text-slate-200">ON-SCREEN D-PAD</span>
              <span className={showTouchPad ? 'text-emerald-300' : 'text-amber-300'}>
                {showTouchPad ? 'SHOWN' : 'SWIPE ONLY'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-pressed={crtEnabled}
              onClick={blurAnd(onToggleCrt)}
              className="w-full min-h-[44px] flex items-center justify-between px-3 rounded-lg border border-emerald-800/70 bg-[#0b1924] text-[11px] font-bold active:scale-[0.99]"
            >
              <span className="text-slate-200">SCANLINE FX</span>
              <span className={crtEnabled ? 'text-emerald-300' : 'text-slate-400'}>
                {crtEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* Concise Accessible Rules & Controls */}
          <div className="rounded-lg border border-emerald-900/60 bg-[#050c14] p-2.5 space-y-1.5 text-[10px] leading-relaxed text-slate-300">
            <div className="font-bold text-amber-300 tracking-wider">HOW TO PLAY</div>
            <p>• Steer Spark with the D-pad, swipe on the maze, or Arrow/WASD keys.</p>
            <p>• Collect all cyan Data Shards to clear each Sector.</p>
            <p>• Grab magenta Overdrive Cores to glitch Sentinels and capture them for bonus combos.</p>
            <p>• Works offline and is fully playable with audio muted.</p>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onCloseSettings)}
            className="w-full min-h-[44px] rounded-lg border-2 border-emerald-400 bg-emerald-500/20 text-emerald-200 text-xs font-bold tracking-widest active:bg-emerald-400 active:text-slate-950 transition"
          >
            DONE
          </button>
        </div>
      </div>
    );
  }

  if (
    gameState !== GameState.ATTRACT &&
    gameState !== GameState.PAUSED &&
    gameState !== GameState.GAME_OVER
  ) {
    return null;
  }

  if (gameState === GameState.ATTRACT) {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-between bg-[#060913]/93 px-4 py-3.5 text-center overflow-y-auto">
        {/* Title Lockup */}
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#5effd6] tracking-[0.14em] neon-title-glow">
            {APP_TITLE}
          </h2>
          <p className="mt-0.5 text-[10px] font-bold text-amber-300 tracking-[0.22em]">
            {APP_SUBTITLE}
          </p>
        </div>

        {/* Original Sentinel Drone Roster */}
        <div className="w-full max-w-[310px] space-y-2 my-1">
          <div className="text-[9px] font-bold text-slate-400 tracking-widest">
            SENTINEL UNITS
          </div>
          {SENTINEL_PROFILES.map((unit) => (
            <div
              key={unit.id}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-[#09121e]/85 px-2.5 py-1.5 text-[10px] font-bold"
            >
              <div className="flex items-center gap-2.5">
                <SentinelGlyph id={unit.id} color={unit.color} />
                <span style={{ color: unit.color }}>{unit.name}</span>
              </div>
              <span className="text-[9px] text-slate-300 tracking-wide">{unit.role}</span>
            </div>
          ))}
        </div>

        {/* Original Scoring Table */}
        <div className="w-full max-w-[310px] rounded-lg border border-emerald-900/70 bg-emerald-950/20 px-3 py-2 space-y-1 text-[10px] font-bold">
          <div className="flex items-center justify-center gap-4">
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="inline-block w-2 h-2 rotate-45 bg-cyan-300" />
              SHARD 15
            </span>
            <span className="flex items-center gap-1.5 text-fuchsia-400">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-fuchsia-400 animate-pulse-signal" />
              CORE 75
            </span>
          </div>
          <div className="text-amber-200 text-[9px]">
            OVERDRIVE CAPTURE: 250 · 500 · 1000 · 2000
          </div>
          <div className="text-emerald-300/90 text-[9px]">
            3 ROTATING SECTORS · BONUS CORE AT 15,000
          </div>
        </div>

        {/* Touch-First Primary Actions */}
        <div className="w-full max-w-[290px] flex flex-col gap-2 pt-1">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onStartGame)}
            className="w-full min-h-[46px] rounded-xl border-2 border-[#ffd166] bg-[#ffd166]/20 text-[#ffd166] text-xs font-black tracking-[0.14em] hover:bg-[#ffd166] hover:text-slate-950 active:scale-[0.98] transition shadow-[0_0_20px_rgba(255,209,102,0.28)]"
          >
            START MISSION
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onOpenSettings)}
            className="w-full min-h-[40px] rounded-xl border border-emerald-700/70 bg-[#0a1822] text-emerald-200 text-[10px] font-bold tracking-widest hover:border-emerald-400 active:scale-[0.98] transition"
          >
            HOW TO PLAY &amp; SETTINGS
          </button>
        </div>
      </div>
    );
  }

  if (gameState === GameState.PAUSED) {
    const pauseNote =
      pauseReason === 'background'
        ? 'AUTO-PAUSED · APP BACKGROUNDED'
        : pauseReason === 'blur'
          ? 'AUTO-PAUSED · FOCUS LOST'
          : 'TAP RESUME OR PRESS P / ESC';

    const items = [
      { label: 'RESUME MISSION', hint: 'P', action: onResumeGame },
      { label: 'RESTART SECTOR 01', hint: 'R', action: onStartGame },
      { label: 'SETTINGS & GUIDE', hint: 'S', action: onOpenSettings },
      { label: 'TITLE SCREEN', hint: 'Q', action: onReturnToTitle },
    ] as const;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game paused"
        className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#04070f]/86 backdrop-blur-[1px] px-4 text-center"
      >
        <div className="w-full max-w-[300px] rounded-xl border-2 border-emerald-500/80 bg-[#08121b]/95 p-4 shadow-[0_0_28px_rgba(0,184,141,0.35)]">
          <h2 className="text-base font-black text-[#ffd166] tracking-[0.2em] mb-1">
            PAUSED
          </h2>
          <p className="mb-3 text-[9px] font-bold text-amber-300/90 tracking-wider">
            {pauseNote}
          </p>

          <div className="flex flex-col gap-2">
            {items.map((item, idx) => {
              const selected = pauseMenuIndex === idx;
              return (
                <button
                  key={item.label}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => onPauseMenuHover(idx)}
                  onClick={blurAnd(item.action)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3 rounded-lg border text-[11px] font-bold active:scale-[0.98] transition ${
                    selected
                      ? 'border-[#ffd166] bg-[#ffd166]/20 text-[#ffd166]'
                      : 'border-slate-700 bg-slate-900/90 text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={selected ? 'opacity-100' : 'opacity-0'}>▶</span>
                    <span>{item.label}</span>
                  </span>
                  <kbd className="hidden lg:inline-block arcade-keycap rounded px-1.5 py-0.5 text-[8px]">
                    {item.hint}
                  </kbd>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // GAME OVER
  const isNewRecord = score > 0 && score >= highScore;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game over"
      className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#04070f]/88 px-4 text-center"
    >
      <div className="w-full max-w-[300px] rounded-xl border-2 border-rose-500/80 bg-[#120914]/95 p-4 shadow-[0_0_30px_rgba(255,56,100,0.3)]">
        <h2 className="text-base font-black text-rose-400 tracking-[0.18em] mb-2">
          SIGNAL LOST
        </h2>

        {isNewRecord && (
          <div className="mb-2 text-[10px] font-bold text-[#ffd166] animate-pulse-signal">
            NEW BEST RECORD!
          </div>
        )}

        <div className="space-y-2 mb-4 text-xs font-bold border-y border-slate-800 py-3">
          <div className="flex justify-between">
            <span className="text-slate-400">SCORE</span>
            <span className="text-white tabular-nums">{score}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">BEST</span>
            <span className="text-amber-300 tabular-nums">{highScore}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">SECTOR</span>
            <span className="text-cyan-300 tabular-nums">{sector}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onStartGame)}
            className="w-full min-h-[46px] rounded-xl border-2 border-[#ffd166] bg-[#ffd166]/20 text-[#ffd166] text-xs font-black tracking-widest hover:bg-[#ffd166] hover:text-slate-950 active:scale-[0.98] transition"
          >
            PLAY AGAIN
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onReturnToTitle)}
            className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 text-[11px] font-bold tracking-wider hover:border-emerald-400 active:scale-[0.98] transition"
          >
            TITLE SCREEN
          </button>
        </div>
      </div>
    </div>
  );
};
