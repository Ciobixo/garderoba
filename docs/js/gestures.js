const MAX_FINGERS = 2;

/**
 * Reports one-finger drags and two-finger pinches in canvas units.
 * "onStart" runs on the first finger; "onChange" whenever a finger is added or lifted;
 * "onMove" receives the finger positions since the last change.
 */
export function setUpGestures(canvas, { onStart, onChange, onMove, onEnd }) {
  const fingers = new Map();
  let from = null;

  function toCanvasPoint({ clientX, clientY }) {
    const box = canvas.getBoundingClientRect();
    return {
      x: (clientX - box.left - box.width / 2) / box.height,
      y: (clientY - box.top) / box.height,
    };
  }

  function position() {
    const [a, b = a] = [...fingers.values()];
    // A single finger has a constant distance, so it moves without scaling.
    const distance = a === b ? 1 : Math.max(0.01, Math.hypot(a.x - b.x, a.y - b.y));
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance };
  }

  function restart() {
    if (fingers.size === 0) return;
    from = position();
    onChange();
  }

  function lift({ pointerId }) {
    if (!fingers.delete(pointerId)) return;
    if (fingers.size === 0) onEnd();
    else restart();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (fingers.size >= MAX_FINGERS) return;
    canvas.setPointerCapture(event.pointerId);
    const point = toCanvasPoint(event);
    if (fingers.size === 0) onStart(point);
    fingers.set(event.pointerId, point);
    restart();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, toCanvasPoint(event));
    onMove(from, position());
  });
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('lostpointercapture', lift);
}
