import React from 'react';
import { GameState } from '../game/types';

interface HudTopProps {
  readonly score: number;
  readonly highScore: number;
  readonly sector: number;
  readonly sectorName: string;
  readonly gameState: GameState;
}

function formatScore(value: number): string {
  return String(value).padStart(4, '0');
}

export const HudTop: React.FC<HudTopProps> = ({
  score,
  highScore,
  sector,
  sectorName,
  gameState,
}) => {
  const isLive =
    gameState === GameState.PLAYING ||
    gameState === GameState.READY ||
    gameState === GameState.CAPTURE_FREEZE;

  return (
    <header
      aria-label="Game status bar"
      className="grid grid-cols-3 items-start gap-2 px-1 text-[11px] sm:text-xs font-bold leading-tight"
    >
      {/* Score */}
      <div className="flex flex-col items-start">
        <span
          className={`text-[10px] tracking-widest text-emerald-300 ${
            isLive ? 'animate-pulse-signal' : ''
          }`}
        >
          SCORE
        </span>
        <span className="mt-0.5 text-white tabular-nums tracking-wider">
          {formatScore(score)}
        </span>
      </div>

      {/* Best Score */}
      <div className="flex flex-col items-center">
        <span className="text-[10px] tracking-widest text-amber-300">BEST</span>
        <span className="mt-0.5 text-white tabular-nums tracking-wider">
          {formatScore(highScore)}
        </span>
      </div>

      {/* Sector Indicator */}
      <div className="flex flex-col items-end">
        <span className="text-[10px] tracking-widest text-cyan-300">
          SECTOR {String(sector).padStart(2, '0')}
        </span>
        <span className="mt-0.5 text-[9px] text-slate-300 tracking-wide truncate max-w-[125px]">
          {sectorName}
        </span>
      </div>
    </header>
  );
};
