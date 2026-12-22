// The sound of buttons, for the lobby and the war alike. `play(name)`: whoever owns the loudspeaker. `quiet`: buttons that have a sound of their own.
export function clicks(play, quiet = '') {
  let on = null, last = 0; const of = (e) => { const b = e.target.closest?.('button, a[href]'); return b && !b.disabled ? b : null; };
  document.addEventListener('click', (e) => { const b = of(e); if (b && !(quiet && b.closest(quiet))) play(b.closest('.set') ? 'ui_switch' : 'ui_click'); }, true);
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = of(e); if (b && b !== on) play('ui_hover'); on = b; });
  document.addEventListener('input', (e) => { if (e.target.type !== 'range' || performance.now() - last < 90) return; last = performance.now(); play('ui_switch'); });
}
