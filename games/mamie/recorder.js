// Le gros bouton : on le maintient pendant qu'on fait du bruit. Sans micro, c'est la durée d'appui qui compte.
import * as UI from '../../core/ui.js';

const MAX_MS = 3000, MIN_MS = 450, FINGER_FULL_MS = 2600;
export const fingerLevel = (ms) => Math.min(100, Math.round((100 * ms) / FINGER_FULL_MS));

// onDone reçoit { samples } avec le micro, { ms } au doigt ; onShort est appelé si l'appui était trop bref.
export function holdButton({ text, busyText, mic, onStart = () => {}, onDone, onShort }) {
  const button = UI.el('button', text, { className: 'tenir' });
  let startAt = 0, finish = null, timer = null, over = false;
  function stopListening() {
    clearTimeout(timer);
    const samples = finish ? finish() : null;
    finish = null;
    button.classList.remove('ecoute');
    return samples;
  }
  function begin() {
    if (startAt || over) return;
    startAt = Date.now();
    mic.wake();
    finish = mic.alive() ? mic.listen() : null;
    button.classList.add('ecoute'); button.textContent = busyText;
    onStart();
    timer = setTimeout(end, MAX_MS);
  }
  function end() {
    if (!startAt || over) return;
    const ms = Date.now() - startAt, samples = stopListening();
    startAt = 0;
    if (ms < MIN_MS) { button.textContent = text; onShort(); return; }
    over = true; button.disabled = true;
    onDone(samples ? { samples } : { ms });
  }
  const isKey = (e) => e.key === ' ' || e.key === 'Enter';
  button.onpointerdown = (e) => { button.setPointerCapture(e.pointerId); begin(); };
  button.onpointerup = end;
  button.onpointercancel = end;
  button.onkeydown = (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) begin(); } };
  button.onkeyup = (e) => { if (isKey(e)) end(); };
  button.onblur = end;
  button.oncontextmenu = (e) => e.preventDefault(); // appui long sur Android
  return { button, cancel: () => { over = true; stopListening(); } };
}
