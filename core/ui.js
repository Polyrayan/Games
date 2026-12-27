// Boîte à outils d'affichage commune : écrans, voile, joueurs, boutons.
import * as Sound from './audio.js';

export const $ = (id) => document.getElementById(id);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
export const seconds = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
export const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
export const bigButton = (text, onclick) => el('button', text, { className: 'big', onclick });
// Vibration : Android seulement, sans effet sur iPhone.
export const buzz = (pattern) => { if (navigator.vibrate) navigator.vibrate(pattern); };

export function show(id) {
  if (!$(id).hidden) return;
  ['home', 'lobby', 'game'].forEach((s) => { $(s).hidden = s !== id; });
  scrollTo(0, 0);
}
// Ouvre l'écran de jeu avec une zone vierge pour le jeu « id ».
export function openGame(id, { music, quitLabel, onQuit }) {
  const root = el('div', '', { className: 'play game-' + id });
  $('table').replaceChildren(root);
  $('chips').replaceChildren(); $('music').hidden = !music;
  unveil(); setQuit(quitLabel, onQuit); show('game');
  return root;
}
export function chips(players, on = null) {
  $('chips').replaceChildren(...players.map((p) => {
    const chip = el('span', p.name + ' ', { className: p.lives < 1 ? 'out' : p.id === on ? 'on' : '' });
    const hearts = el('b', '♥'.repeat(p.lives));
    hearts.setAttribute('role', 'img');
    hearts.setAttribute('aria-label', plural(p.lives, 'vie'));
    if (p.lives > 0) chip.append(hearts);
    return chip;
  }));
}
export function veil(title, detail = '', content = [], alert = false) {
  $('veil').className = 'veil' + (alert ? ' alert' : '');
  $('veil').replaceChildren(el('h2', title), ...(detail ? [el('p', detail)] : []), ...content);
  $('veil').hidden = false;
}
export const unveil = () => { $('veil').hidden = true; };
export function picks(players, onPick) {
  const box = el('div', '', { className: 'picks' });
  box.append(...players.map((p) => el('button', p.name, { onclick: () => onPick(p.id) })));
  return box;
}

// Une mise en scène à la fois : en démarrer une (ou couper) périme la précédente.
export function createTimeline() {
  let current = 0;
  return {
    cut: () => { current++; },
    start: () => { const mine = ++current; return () => mine === current; },
  };
}

// Garde l'écran allumé pendant la partie, quand le téléphone le permet.
let wakeLock = null;
export async function stayAwake(on) {
  try {
    if (on && navigator.wakeLock && !document.hidden) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { console.warn('Écran non maintenu allumé', e); }
}

// Bouton de sortie en deux temps, contre les appuis par erreur.
let resetQuit = () => {};
function setQuit(label, action) {
  const button = $('quit');
  let timer = null, sure = false;
  resetQuit();
  resetQuit = () => { clearTimeout(timer); sure = false; button.textContent = label; };
  resetQuit();
  button.onclick = () => {
    if (sure) { resetQuit(); action(); return; }
    sure = true; button.textContent = 'Sûr ?';
    timer = setTimeout(resetQuit, 2500);
  };
}
$('music').onclick = () => {
  const on = Sound.toggleMusic();
  $('music').textContent = '♪ ' + (on ? 'oui' : 'non');
  $('music').setAttribute('aria-pressed', on);
};
