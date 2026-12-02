// Keyboard and pointer input. Mouse position is tracked in logical 1280x720 field
// coordinates (the painter scales the canvas to the window); clicks and one-shot
// key presses are queued as events the loop takes once, so a press between two
// frames is never lost and never counted twice.

import { FIELD } from './settings.js';

export const KEY_SEED = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

export function createControls(canvas, handlers) {
  let mouse = { x: 0, y: 0, inside: false };
  let click = null;
  let keys = [];

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const offsetX = (rect.width - FIELD.width * scale) / 2;
    const offsetY = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    mouse = { ...toField(event), inside: true };
    handlers.onMove(mouse);
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
    handlers.onMove(mouse);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event);
    click = point;
    handlers.onDown(point);
    event.preventDefault();
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.push(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('blur', () => {
    mouse.inside = false;
  });

  return {
    mouse() {
      return mouse;
    },
    /** The click since the last call, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** The key codes pressed since the last call. */
    takeKeys() {
      const taken = keys;
      keys = [];
      return taken;
    },
  };
}
