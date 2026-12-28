// Keyboard + pointer, translated into game intents. The loop polls `state`;
// one-shot presses are queued so a tap between frames is never lost.
export function createInput(canvas, toLogical) {
  const state = {
    mouse: { x: 550, y: 185 }, mouseDown: false, mouseMovedAt: 0, wiggle: 0,
    keys: new Set(), pressed: [],
  };
  let lastX = 0, lastT = 0;
  canvas.addEventListener('pointermove', (e) => {
    const p = toLogical(e);
    const now = performance.now();
    if (lastT) {
      const dt = Math.max(1, now - lastT);
      state.wiggle = Math.min(1, Math.abs(p.x - lastX) / dt * 2.2);
    }
    lastX = p.x; lastT = now;
    state.mouse = p; state.mouseMovedAt = now;
  });
  canvas.addEventListener('pointerdown', (e) => {
    state.mouse = toLogical(e);
    if (e.button === 0) { state.mouseDown = true; state.pressed.push('down'); }
    if (e.button === 2) state.pressed.push('cancel');
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0 && state.mouseDown) { state.mouseDown = false; state.pressed.push('up'); }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (!e.repeat) state.pressed.push(e.code);
    state.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => state.keys.delete(e.code));
  window.addEventListener('blur', () => { state.keys.clear(); state.mouseDown = false; });
  return state;
}
export function takePressed(state, code) {
  const i = state.pressed.indexOf(code);
  if (i === -1) return false;
  state.pressed.splice(i, 1);
  return true;
}
