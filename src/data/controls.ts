import type { ControlAction, KeyBindings } from '../types';

export interface ControlActionMeta {
  id: ControlAction;
  label: string;
  icon: string;
  group: 'move' | 'skill';
}

export const CONTROL_ACTIONS: readonly ControlActionMeta[] = [
  { id: 'up', label: '向上移動', icon: '⬆️', group: 'move' },
  { id: 'down', label: '向下移動', icon: '⬇️', group: 'move' },
  { id: 'left', label: '向左移動', icon: '⬅️', group: 'move' },
  { id: 'right', label: '向右移動', icon: '➡️', group: 'move' },
  { id: 'dash', label: '滑行閃避', icon: '💨', group: 'skill' },
  { id: 'jump', label: '跳躍障礙', icon: '🦘', group: 'skill' },
  { id: 'ultimate', label: '角色大招', icon: '🔥', group: 'skill' },
];

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  dash: 'Space',
  jump: 'ShiftLeft',
  ultimate: 'KeyQ',
};

export const ARROW_KEY_BINDINGS: KeyBindings = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  dash: 'Space',
  jump: 'ShiftLeft',
  ultimate: 'KeyQ',
};

const SPECIAL_LABELS: Record<string, string> = {
  Space: 'SPACE',
  ShiftLeft: 'L-SHIFT',
  ShiftRight: 'R-SHIFT',
  ControlLeft: 'L-CTRL',
  ControlRight: 'R-CTRL',
  AltLeft: 'L-ALT',
  AltRight: 'R-ALT',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Tab: 'TAB',
  Enter: 'ENTER',
  Backspace: 'BKSP',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Backslash: '\\',
};

export function isForbiddenBindingCode(code: string): boolean {
  if (
    code === 'Escape' ||
    code === 'MetaLeft' ||
    code === 'MetaRight' ||
    code === 'OSLeft' ||
    code === 'OSRight' ||
    code === 'ContextMenu'
  ) {
    return true;
  }
  return /^F([1-9]|1[0-2])$/.test(code);
}

export function formatKeyCode(code: string): string {
  if (SPECIAL_LABELS[code]) return SPECIAL_LABELS[code];
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6)}`;
  return code;
}
