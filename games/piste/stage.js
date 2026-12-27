// La piste de danse : danseur, grand emoji, chrono et manette. Sert aux deux modes de jeu.
import * as Sound from '../../core/audio.js';
import { el, wait, buzz } from '../../core/ui.js';
import { MOVES } from './rules.js';
import { drawScene } from './scene.js';

const MOVE_MS = 4000, ADD_MS = 7000;
const ICONS = { left: '⬅️', down: '⬇️', up: '⬆️', right: '➡️', clap: '👏', stomp: '👟', spin: '🌀', hands: '🙌' };
const LABELS = { left: 'Gauche', down: 'Accroupi', up: 'Saut', right: 'Droite', clap: 'Clap', stomp: 'Pied', spin: 'Tour', hands: 'Bras' };
const KEYS = { ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up', ArrowRight: 'right', 1: 'clap', 2: 'stomp', 3: 'spin', 4: 'hands' };

const note = (hz) => ({ tone, t }) => { tone('triangle', hz, hz, t, 0.35, 0.5); tone('square', hz, hz, t, 0.12, 0.09); };
Sound.add({
  left: note(523.25), down: note(659.25), right: note(783.99), up: note(1046.5),
  stomp: ({ tone, noise, t }) => { tone('sine', 170, 42, t, 0.32, 1); noise(t, 0.06, 0.4, 'lowpass', 900, 200); },
  spin: ({ noise, t }) => noise(t, 0.45, 0.7, 'bandpass', 350, 3200, 2.5, 0.16),
  hands: ({ crowd }) => crowd({ voices: 6, base: 210, spread: 0.5, glide: 1.15, dur: 0.38, peak: 1.1, f1: [420, 560], f2: [2100, 1900] }),
});
export const setTempo = (moves) => Sound.setTempo(Math.min(108 + moves * 3, 156));
export const recap = (seq) => el('div', seq.map((m) => ICONS[m]).join(' '), { className: 'recap' });

export function createStage(root) {
  root.innerHTML = `<div class="stage"><div class="say" aria-live="polite"></div><div class="flash" hidden></div></div>
    <div class="time"><i></i></div><div class="pad off"></div>`;
  const find = (selector) => root.querySelector(selector);
  const sayBox = find('.say'), flashBox = find('.flash'), time = find('.time'), bar = find('.time i'), pad = find('.pad');
  const count = el('output', '');
  const pose = drawScene(find('.stage'));
  let onMove = null, limit = null, lateTimer = null;

  function say(title, detail = '') { sayBox.replaceChildren(document.createTextNode(title), el('small', detail)); }
  // Le grand emoji que tout le monde doit pouvoir lire.
  function flash(move, wrong = false) {
    flashBox.hidden = !move;
    if (!move) return;
    flashBox.className = 'flash' + (wrong ? ' wrong' : '');
    flashBox.replaceChildren(document.createTextNode(ICONS[move]), el('small', LABELS[move]));
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
      flashBox.animate([{ transform: 'scale(.55)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 170 });
    }
  }
  function dance(move) { Sound.play(move); pose(move); flash(move); }

  // --- Manette ---
  function openPad(handler) { onMove = handler; pad.classList.remove('off'); }
  function stopTimer() {
    clearTimeout(limit); clearTimeout(lateTimer);
    bar.getAnimations().forEach((a) => a.cancel());
    time.classList.remove('late');
  }
  function closePad() {
    onMove = null; stopTimer();
    pad.classList.add('off'); count.textContent = '';
  }
  // Annonce le mouvement attendu et lance le chrono.
  function ask(name, pos, total, onLate) {
    const adding = pos === total, ms = adding ? ADD_MS : MOVE_MS;
    if (adding) say('Ajoute un mouvement !', 'Celui que tu veux'); else say(name, `Mouvement ${pos + 1} sur ${total}`);
    count.textContent = adding ? '+1' : `${pos + 1}/${total}`;
    stopTimer();
    bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms });
    lateTimer = setTimeout(() => time.classList.add('late'), ms * 0.6);
    limit = setTimeout(onLate, ms);
  }
  function press(move) {
    if (!onMove) return;
    const b = pad.children[MOVES.indexOf(move)];
    b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 130);
    Sound.unlock(); buzz(15); dance(move);
    onMove(move);
  }
  pad.append(...MOVES.map((m) => {
    const b = el('button', ICONS[m]);
    b.style.gridArea = m;
    b.append(el('small', LABELS[m]));
    b.setAttribute('aria-label', LABELS[m]);
    b.addEventListener('pointerdown', () => press(m));
    b.addEventListener('click', (e) => { if (e.detail === 0) press(m); }); // clavier et lecteurs d'écran
    return b;
  }), count);
  count.setAttribute('aria-hidden', 'true'); // déjà annoncé dans la scène
  function onKey(e) {
    if (!onMove || e.repeat || !KEYS[e.key]) return;
    e.preventDefault(); press(KEYS[e.key]);
  }
  addEventListener('keydown', onKey);

  // --- Séquences ---
  function cheer(title, detail) { Sound.play('yeah'); pose('hands', 1300); say(title, detail); }
  function boo(title, detail, right = null) {
    Sound.play('boo'); buzz([120, 60, 200]); pose('miss', 1300);
    flash(right, true); say(title, detail);
  }
  async function replay(seq, title, alive) {
    const gap = Math.max(300, 560 - seq.length * 15);
    for (let i = 0; i < seq.length; i++) {
      if (!alive()) return;
      say(title, `${i + 1} sur ${seq.length}`);
      dance(seq[i]);
      await wait(gap);
    }
    await wait(350);
    if (alive()) flash(null);
  }
  const added = (name, move) => cheer('Yeaaah !', `${name} ajoute ${LABELS[move]}`);
  const missed = (name, right, out) =>
    boo(out ? `Bouuuh ! ${name} est éliminé·e` : 'Bouuuh !', right ? `Il fallait : ${LABELS[right]}` : name, right);

  return {
    say, flash, dance, openPad, closePad, ask, cheer, boo, replay, added, missed,
    isOpen: () => onMove !== null,
    destroy: () => { closePad(); removeEventListener('keydown', onKey); },
  };
}
