// Keyboard and mouse input: WASD or arrows to move, Shift to sprint, hold Space
// to charge a shot (release to shoot), X or left click to pass, P or Escape to
// pause, Enter to confirm. Mouse position aims a shot when the mouse has moved.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

export function createInput(canvas, onAction) {
  const keys = new Set();
  let mouseX = null;
  let mouseY = null;
  let mouseSeen = false;
  let shootHeld = false;
  let shootReleased = false;
  let passPressed = false;

  function keyOf(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  function onKeyDown(event) {
    const key = keyOf(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ') shootHeld = true;
    if (key === 'x') passPressed = true;
    if (key === 'Enter') onAction(ACTION_CONFIRM);
    if (key === 'p' || key === 'P' || key === 'Escape') onAction(ACTION_PAUSE);
  }

  function onKeyUp(event) {
    const key = keyOf(event);
    keys.delete(key);
    if (key === ' ') {
      shootHeld = false;
      shootReleased = true;
    }
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouseSeen = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) passPressed = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** The control object world.step reads each frame; edge flags clear after one read. */
    read() {
      let mx = 0;
      let my = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('w') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) my += 1;
      const len = Math.hypot(mx, my);
      if (len > 0) { mx /= len; my /= len; }
      const control = {
        mx, my,
        sprint: keys.has('Shift'),
        shootHeld,
        shootReleased,
        pass: passPressed,
        aimX: mouseSeen ? mouseX : undefined,
        aimY: mouseSeen ? mouseY : undefined,
      };
      shootReleased = false;
      passPressed = false;
      return control;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
