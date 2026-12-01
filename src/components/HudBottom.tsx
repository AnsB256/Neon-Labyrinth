import React from 'react';
import { MAX_DISPLAY_LIVES } from '../game/constants';
import { GameState, RelicType } from '../game/types';

interface HudBottomProps {
  readonly lives: number;
  readonly collectedRelics: readonly RelicType[];
  readonly activeRelic: RelicType | null;
  readonly isMuted: boolean;
  readonly gameState: GameState;
  readonly onToggleMute: () => void;
  readonly onTogglePause: () => void;
  readonly onOpenSettings: () => void;
}

/** Original Spark Core life indicator icon. */
export const SparkCoreIcon: React.FC<{ readonly size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 18 18"
    className="shrink-0"
    aria-hidden="true"
  >
    <polygon points="16,9 8,2 2,4 5,9 2,14 8,16" fill="#ffd166" />
    <polygon points="11,9 8,6 5,9 8,12" fill="#ffffff" />
  </svg>
);

const RelicMiniIcon: React.FC<{ readonly type: RelicType }> = ({ type }) => {
  switch (type) {
    case 'prism':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Prism Chip">
          <polygon points="8,2 14,13 2,13" fill="#ff4fd8" />
          <rect x="7" y="7" width="2" height="3" fill="#ffffff" />
        </svg>
      );
    case 'flux':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Flux Cell">
          <rect x="4" y="3" width="8" height="11" rx="1" fill="#38bdf8" />
          <rect x="6" y="5" width="4" height="7" fill="#e0f2fe" />
          <rect x="6.5" y="1.5" width="3" height="2" fill="#ffd166" />
        </svg>
      );
    case 'nova':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Nova Core">
          <polygon
            points="8,1 10,6 15,8 10,10 8,15 6,10 1,8 6,6"
            fill="#fb923c"
          />
          <circle cx="8" cy="8" r="2" fill="#ffffff" />
        </svg>
      );
    case 'chrono':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Chrono Coil">
          <circle cx="8" cy="8" r="5.5" stroke="#a855f7" strokeWidth="2" fill="none" />
          <path d="M8,8 L8,4.5 M8,8 L11,9.5" stroke="#5effd6" strokeWidth="1.5" />
        </svg>
      );
    case 'quantum':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Quantum Key">
          <rect x="5" y="2" width="6" height="5" fill="#5effd6" />
          <rect x="7" y="3.5" width="2" height="2" fill="#060913" />
          <rect x="7" y="7" width="2.2" height="7" fill="#e2e8f0" />
          <rect x="9.2" y="10" width="3" height="1.5" fill="#e2e8f0" />
        </svg>
      );
    case 'aether':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Aether Crown">
          <polygon points="2,13 2,5 5.5,8 8,3 10.5,8 14,5 14,13" fill="#ffd166" />
          <rect x="6.5" y="9" width="3" height="2.5" fill="#ff4fd8" />
        </svg>
      );
  }
};

export const HudBottom: React.FC<HudBottomProps> = ({
  lives,
  collectedRelics,
  activeRelic,
  isMuted,
  gameState,
  onToggleMute,
  onTogglePause,
  onOpenSettings,
}) => {
  const reserveLives =
    gameState === GameState.ATTRACT || gameState === GameState.GAME_OVER
      ? lives
      : Math.max(0, lives - 1);
  const visibleLives = Math.min(reserveLives, MAX_DISPLAY_LIVES);
  const extraOverflow = Math.max(0, reserveLives - MAX_DISPLAY_LIVES);

  const canPause =
    gameState === GameState.PLAYING ||
    gameState === GameState.READY ||
    gameState === GameState.PAUSED ||
    gameState === GameState.CAPTURE_FREEZE;

  const relicsToShow: readonly RelicType[] =
    collectedRelics.length > 0
      ? collectedRelics.slice(-4)
      : activeRelic
        ? [activeRelic]
        : ['prism'];

  const blurAnd =
    (fn: () => void) =>
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.currentTarget.blur();
      fn();
    };

  return (
    <footer className="flex items-center justify-between gap-1.5 px-1 pt-1.5 border-t border-emerald-900/50">
      {/* Remaining Cores (Lives) */}
      <div
        className="flex items-center gap-1 min-w-[68px]"
        aria-label={`Cores remaining: ${lives}`}
      >
        {Array.from({ length: visibleLives }).map((_, idx) => (
          <SparkCoreIcon key={idx} size={15} />
        ))}
        {extraOverflow > 0 && (
          <span className="text-[10px] font-bold text-amber-300">+{extraOverflow}</span>
        )}
        {visibleLives === 0 && (
          <span className="text-[9px] font-bold text-rose-400/90">LAST</span>
        )}
      </div>

      {/* Touch-friendly Action Switches (practical >=38px/44px hit areas) */}
      <div className="flex items-center gap-1.5">
        {canPause && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={gameState === GameState.PAUSED ? 'Resume game' : 'Pause game'}
            onClick={blurAnd(onTogglePause)}
            className="min-h-[38px] min-w-[44px] px-2.5 rounded-lg text-[10px] font-bold border border-amber-400/60 bg-amber-950/40 text-amber-200 active:scale-95 active:bg-amber-400 active:text-slate-950 transition"
          >
            {gameState === GameState.PAUSED ? 'PLAY' : 'PAUSE'}
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          aria-pressed={!isMuted}
          onClick={blurAnd(onToggleMute)}
          className={`min-h-[38px] min-w-[44px] px-2.5 rounded-lg text-[10px] font-bold border active:scale-95 transition ${
            isMuted
              ? 'border-rose-500/60 bg-rose-950/50 text-rose-300'
              : 'border-cyan-400/55 bg-cyan-950/40 text-cyan-200'
          }`}
        >
          {isMuted ? 'MUTE' : 'SFX'}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Open settings and controls"
          onClick={blurAnd(onOpenSettings)}
          className="min-h-[38px] min-w-[44px] px-2.5 rounded-lg text-[10px] font-bold border border-emerald-500/50 bg-emerald-950/40 text-emerald-200 active:scale-95 active:bg-emerald-400 active:text-slate-950 transition"
        >
          MENU
        </button>
      </div>

      {/* Collected Relics */}
      <div
        className="flex items-center justify-end gap-1 min-w-[54px]"
        aria-label="Collected bonus relics"
      >
        {relicsToShow.map((relic, idx) => (
          <span
            key={`${relic}-${idx}`}
            className={
              collectedRelics.length === 0 && !activeRelic ? 'opacity-40' : 'opacity-100'
            }
          >
            <RelicMiniIcon type={relic} />
          </span>
        ))}
      </div>
    </footer>
  );
};
