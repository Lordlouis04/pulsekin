// PulseKin · reloj de la demo con pausa. Las esperas del guion, de los avisos y de las voces usan sleep(), que solo
// cuenta el tiempo SIN pausa: al pulsar "Pausa" todo se congela en el acto y al reanudar sigue donde estaba.
const listeners = new Set();
export const clock = {paused: false};

export function setPaused(on) {
  on = !!on;
  if (clock.paused === on) return;
  clock.paused = on;
  for (const fn of listeners) fn(on);
}
export const onPause = fn => { listeners.add(fn); return () => listeners.delete(fn); };

// Espera ms milisegundos de tiempo no pausado.
export function sleep(ms) {
  return new Promise(resolve => {
    let left = ms, start = performance.now(), timer = null;
    const arm = () => { start = performance.now(); timer = setTimeout(done, left); };
    const done = () => { off(); resolve(); };
    const off = onPause(p => {
      if (p) { clearTimeout(timer); left -= performance.now() - start; }
      else arm();
    });
    if (!clock.paused) arm();
  });
}
