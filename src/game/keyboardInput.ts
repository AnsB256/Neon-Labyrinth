import { Direction } from './types';

export type KeyboardAction =
  | { readonly type: 'direction'; readonly direction: Direction }
  | { readonly type: 'confirm' }
  | { readonly type: 'pause' }
  | { readonly type: 'restart' }
  | { readonly type: 'title' }
  | { readonly type: 'mute' }
  | { readonly type: 'crt' };

export interface KeyboardEventLike {
  readonly code: string;
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
}

/**
 * Maps physical key codes (layout-independent) with fallback to event.key
 * so WASD, Arrow keys, Numpad, and command shortcuts work across international layouts.
 * Returns null when browser modifier chords (Ctrl/Cmd/Alt) are held.
 */
export function mapKeyboardEvent(event: KeyboardEventLike): KeyboardAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  switch (event.code) {
    case 'ArrowUp':
    case 'KeyW':
    case 'Numpad8':
      return { type: 'direction', direction: Direction.UP };
    case 'ArrowDown':
    case 'KeyS':
    case 'Numpad2':
      return { type: 'direction', direction: Direction.DOWN };
    case 'ArrowLeft':
    case 'KeyA':
    case 'Numpad4':
      return { type: 'direction', direction: Direction.LEFT };
    case 'ArrowRight':
    case 'KeyD':
    case 'Numpad6':
      return { type: 'direction', direction: Direction.RIGHT };
    case 'Enter':
    case 'Space':
    case 'NumpadEnter':
      return { type: 'confirm' };
    case 'KeyP':
    case 'Escape':
      return { type: 'pause' };
    case 'KeyR':
      return { type: 'restart' };
    case 'KeyQ':
      return { type: 'title' };
    case 'KeyM':
      return { type: 'mute' };
    case 'KeyC':
      return { type: 'crt' };
    default:
      break;
  }

  // Fallback for virtual keyboards / browsers without standard event.code
  switch (event.key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return { type: 'direction', direction: Direction.UP };
    case 'ArrowDown':
    case 's':
    case 'S':
      return { type: 'direction', direction: Direction.DOWN };
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return { type: 'direction', direction: Direction.LEFT };
    case 'ArrowRight':
    case 'd':
    case 'D':
      return { type: 'direction', direction: Direction.RIGHT };
    case 'Enter':
    case ' ':
      return { type: 'confirm' };
    case 'p':
    case 'P':
    case 'Escape':
      return { type: 'pause' };
    case 'r':
    case 'R':
      return { type: 'restart' };
    case 'q':
    case 'Q':
      return { type: 'title' };
    case 'm':
    case 'M':
      return { type: 'mute' };
    case 'c':
    case 'C':
      return { type: 'crt' };
    default:
      return null;
  }
}

interface HeldKeyEntry {
  readonly id: string;
  readonly direction: Direction;
}

/**
 * Tracks concurrently held directional keys (N-key rollover stack) so releasing
 * a newly tapped turn key smoothly falls back to any still-held direction key,
 * while releasing all keys preserves the last tapped buffered turn.
 */
export class DirectionalKeyStack {
  private stack: HeldKeyEntry[] = [];

  public press(keyId: string, direction: Direction): Direction {
    this.stack = this.stack.filter((entry) => entry.id !== keyId);
    this.stack.push({ id: keyId, direction });
    return direction;
  }

  public release(keyId: string): Direction | null {
    const prevLength = this.stack.length;
    this.stack = this.stack.filter((entry) => entry.id !== keyId);
    if (this.stack.length === prevLength) {
      return null;
    }
    const top = this.stack[this.stack.length - 1];
    return top ? top.direction : null;
  }

  public getActiveDirection(): Direction {
    const top = this.stack[this.stack.length - 1];
    return top ? top.direction : Direction.NONE;
  }

  public clear(): void {
    this.stack = [];
  }
}
