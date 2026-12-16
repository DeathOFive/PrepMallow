// SPDX-License-Identifier: GPL-3.0-only
// Brief reactions return to the current task, even if the user minimizes PIE.
export function mountPiePet(render) {
  let state = "idle", timer;
  function react(value) {
    clearTimeout(timer);
    render(value);
    timer = setTimeout(() => { timer = undefined; render(state); }, 1350);
  }
  return {
    state(value) {
      state = value;
      if (timer === undefined) render(value);
    },
    react,
    dispose() { clearTimeout(timer); }
  };
}
