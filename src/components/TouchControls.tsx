import React, { useRef, useState } from 'react';
import { Direction } from '../game/types';

interface TouchControlsProps {
  readonly visible: boolean;
  readonly queuedDir: Direction;
  readonly compact?: boolean;
  readonly onDirection: (dir: Direction) => void;
}

const SWIPE_THRESHOLD_PX = 18;

/**
 * Swipe steering hook for mobile playfield touch surfaces.
 * Uses touch coordinates with chained turn detection and prevents
 * accidental multi-touch zoom/scroll interference.
 */
export function useSwipeDirection(onDirection: (dir: Direction) => void): {
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onTouchCancel: () => void;
} {
  const originRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent): void => {
    if (e.touches.length !== 1) {
      originRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    originRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchMove = (e: React.TouchEvent): void => {
    const origin = originRef.current;
    const touch = e.touches[0];
    if (!origin || !touch || e.touches.length !== 1) return;

    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX && Math.abs(dy) < SWIPE_THRESHOLD_PX) {
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      onDirection(dx > 0 ? Direction.RIGHT : Direction.LEFT);
    } else {
      onDirection(dy > 0 ? Direction.DOWN : Direction.UP);
    }

    // Re-anchor origin so players can chain corner turns in one continuous swipe
    originRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const reset = (): void => {
    originRef.current = null;
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd: reset,
    onTouchCancel: reset,
  };
}

/**
 * Ergonomic on-screen directional pad for Android phones & tablets.
 * Large >=54x48px touch targets with visible active + buffered-turn highlights
 * and pointer-based input to avoid double-triggering.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  queuedDir,
  compact = false,
  onDirection,
}) => {
  const [pressedDir, setPressedDir] = useState<Direction>(Direction.NONE);

  if (!visible) {
    return (
      <div className="lg:hidden py-1.5 text-center text-[10px] font-bold tracking-wider text-emerald-300/75">
        SWIPE PLAYFIELD TO STEER · MENU TO SHOW D-PAD
      </div>
    );
  }

  const handlePointerDown =
    (dir: Direction) =>
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      e.preventDefault();
      e.currentTarget.blur();
      setPressedDir(dir);
      onDirection(dir);
    };

  const handleRelease = (): void => {
    setPressedDir(Direction.NONE);
  };

  const sizeClass = compact ? 'w-[50px] h-[46px]' : 'w-[64px] h-[50px]';

  const getBtnClass = (dir: Direction): string => {
    const isPressed = pressedDir === dir;
    const isQueued = !isPressed && queuedDir === dir;
    if (isPressed) {
      return `${sizeClass} flex flex-col items-center justify-center rounded-xl border-2 border-[#ffd166] bg-[#ffd166] text-[#060913] scale-95 transition touch-none select-none shadow-[0_0_14px_rgba(255,209,102,0.55)]`;
    }
    if (isQueued) {
      return `${sizeClass} flex flex-col items-center justify-center rounded-xl border-2 border-cyan-300/80 bg-[#0d303d] text-cyan-200 transition touch-none select-none shadow-[0_3px_0_#041017]`;
    }
    return `${sizeClass} flex flex-col items-center justify-center rounded-xl border-2 border-emerald-800/80 bg-[#0d1c24] text-emerald-200 transition touch-none select-none shadow-[0_3px_0_#040b0f]`;
  };

  return (
    <nav
      aria-label="Directional touch controls"
      className="lg:hidden flex flex-col items-center justify-center select-none"
    >
      <div className="grid grid-cols-3 gap-1.5">
        <div />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Steer Up"
          onPointerDown={handlePointerDown(Direction.UP)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onPointerLeave={handleRelease}
          className={getBtnClass(Direction.UP)}
        >
          <span className="text-sm leading-none">▲</span>
          <span className="text-[8px] font-bold tracking-wider mt-0.5">UP</span>
        </button>
        <div />

        <button
          type="button"
          tabIndex={-1}
          aria-label="Steer Left"
          onPointerDown={handlePointerDown(Direction.LEFT)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onPointerLeave={handleRelease}
          className={getBtnClass(Direction.LEFT)}
        >
          <span className="text-sm leading-none">◀</span>
          <span className="text-[8px] font-bold tracking-wider mt-0.5">LEFT</span>
        </button>

        <div
          aria-hidden="true"
          className={`${sizeClass} flex flex-col items-center justify-center rounded-xl border border-emerald-900/50 bg-[#071117] text-[8px] font-bold tracking-wider text-emerald-500/70`}
        >
          <span>SWIPE</span>
          <span className="text-[7px] text-slate-500 mt-0.5">OR TAP</span>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Steer Right"
          onPointerDown={handlePointerDown(Direction.RIGHT)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onPointerLeave={handleRelease}
          className={getBtnClass(Direction.RIGHT)}
        >
          <span className="text-sm leading-none">▶</span>
          <span className="text-[8px] font-bold tracking-wider mt-0.5">RIGHT</span>
        </button>

        <div />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Steer Down"
          onPointerDown={handlePointerDown(Direction.DOWN)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onPointerLeave={handleRelease}
          className={getBtnClass(Direction.DOWN)}
        >
          <span className="text-sm leading-none">▼</span>
          <span className="text-[8px] font-bold tracking-wider mt-0.5">DOWN</span>
        </button>
        <div />
      </div>
    </nav>
  );
};
