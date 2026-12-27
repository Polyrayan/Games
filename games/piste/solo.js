// Mode « un seul téléphone » que l'on se passe.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { load, save } from '../../core/store.js';
import * as Game from './rules.js';
import { createStage, recap, setTempo } from './stage.js';

const { $, el } = UI;
const SETUP = `<h2>Qui danse ?</h2><div class="names" id="names"></div>
  <button class="add" id="add">Ajouter un joueur</button>
  <ul class="rules"><li>Refais toute la chorégraphie, puis ajoute un mouvement.</li>
  <li>Une erreur ou trop d’hésitation : une vie en moins. Tu en as deux.</li>
  <li>Regarde bien les autres jouer, puis passe le téléphone.</li></ul>
  <p class="error" id="error" role="alert" hidden></p><button class="big" id="go">On danse !</button>`;
const MAX_PLAYERS = 12;
let state = null, startedAt = 0, round = 0, playing = false;
let stage = null, onBack = () => {}, names = loadNames();
const nameOf = (id) => Game.player(state, id).name;

function loadNames() {
  const saved = load('noms');
  return Array.isArray(saved) && saved.length >= 2 ? saved.slice(0, MAX_PLAYERS).map(String) : ['Joueur 1', 'Joueur 2', 'Joueur 3'];
}
function setNames(next) { names = next; save('noms', names); }
function drawNames() {
  $('names').replaceChildren(...names.map((name, i) => {
    const row = el('div', '');
    const input = el('input', '', { id: 'name-' + i, value: name, maxLength: 12, autocomplete: 'off' });
    input.setAttribute('aria-label', 'Nom du joueur ' + (i + 1));
    input.onfocus = () => input.select();
    input.oninput = () => setNames(names.map((n, k) => (k === i ? input.value : n)));
    const del = el('button', '×', { onclick: () => { setNames(names.filter((_, k) => k !== i)); drawNames(); } });
    del.setAttribute('aria-label', 'Retirer le joueur ' + (i + 1));
    row.append(input, del);
    return row;
  }));
  $('add').hidden = names.length >= MAX_PLAYERS;
}

function startGame() {
  Sound.unlock();
  try { state = Game.create(names); } catch (e) {
    $('error').textContent = e.message; $('error').hidden = false;
    return;
  }
  round++; playing = true;
  if (stage) stage.destroy();
  stage = createStage(UI.openGame('piste', { music: true, quitLabel: 'Quitter', onQuit: quit }));
  UI.stayAwake(true); setTempo(0); Sound.startMusic();
  handOver();
}
function quit() {
  round++; playing = false;
  stage.destroy(); stage = null;
  UI.stayAwake(false); Sound.stopMusic();
  setup();
}
function setup() {
  UI.openGame('piste', { music: false, quitLabel: 'Retour', onQuit: onBack }).innerHTML = `<div class="setup">${SETUP}</div>`;
  $('add').onclick = addName; $('go').onclick = startGame;
  drawNames();
}
export function open(back) { onBack = back; setup(); }

function prompt() {
  stage.ask(nameOf(Game.active(state)), state.pos, state.seq.length, () => apply(Game.fail(state)));
}
function begin() {
  Sound.unlock(); UI.unveil(); stage.flash(null);
  startedAt = performance.now();
  stage.openPad((move) => apply(Game.press(state, move, performance.now() - startedAt)));
  prompt();
}
function handOver() {
  UI.chips(state.players, Game.active(state));
  const who = nameOf(Game.active(state)), n = UI.plural(state.seq.length, 'mouvement');
  if (state.phase === 'floor') {
    const first = state.floor.results.length === 0;
    if (first) Sound.play('alarm');
    UI.veil(first ? 'Tout le monde sur la piste !' : `À toi, ${who} !`,
      first ? `Chacun refait les ${n}, le plus vite possible. ${who} commence.` : `${n}, le plus vite possible.`,
      [UI.bigButton(`Je suis ${who}, go !`, begin)], true);
    return;
  }
  UI.veil(`À toi, ${who} !`, state.seq.length ? `${n} à refaire, puis tu en ajoutes un.` : 'Choisis le tout premier mouvement.',
    [UI.bigButton('C’est parti !', begin)]);
}

async function apply(next) {
  const before = state;
  state = next;
  if (next.last === 'hit') { prompt(); return; }
  stage.closePad();
  const mine = round, alive = () => mine === round, who = Game.player(before, Game.active(before));
  setTempo(state.seq.length);
  await UI.wait(320);
  if (!alive()) return;
  UI.chips(state.players, Game.active(state));
  if (next.last === 'added') stage.added(who.name, next.seq[next.seq.length - 1]);
  else if (next.last === 'floorOk') stage.cheer('Yeaaah !', who.name);
  else if (next.last === 'floorMiss') stage.boo('Bouuuh !', who.name); // sans révéler la réponse aux suivants
  else stage.missed(who.name, before.seq[before.pos], Game.player(state, who.id).lives < 1);
  await UI.wait(1700);
  if (alive() && next.last === 'miss' && state.phase !== 'over') await stage.replay(state.seq, 'On garde ce début', alive);
  if (!alive()) return;
  if (state.phase === 'over') gameOver();
  else if (before.phase === 'floor' && state.phase !== 'floor') floorResults();
  else handOver();
}

function floorResults() {
  UI.chips(state.players, state.chooser);
  if (state.phase === 'turn') {
    UI.veil('Quel désastre !', 'Tout le monde s’est trompé, donc personne ne perd de vie.', [UI.bigButton('On continue', handOver)], true);
    return;
  }
  const lost = state.floor.results.filter((r) => !r.ok).map((r) => nameOf(r.id));
  const best = state.floor.results.find((r) => r.id === state.chooser);
  UI.veil(`${nameOf(state.chooser)} gagne en ${UI.seconds(best.ms)} !`,
    (lost.length ? `Une vie en moins : ${lost.join(', ')}. ` : 'Aucune erreur ! ') + 'Montre du doigt qui joue maintenant :',
    [UI.picks(Game.alive(state).filter((p) => p.id !== state.chooser), (id) => { state = Game.choose(state, id); handOver(); })], true);
}
function gameOver() {
  UI.chips(state.players, state.winner); Sound.play('yeah');
  const mine = round, alive = () => mine === round;
  UI.veil(`${nameOf(state.winner)} est la star de la piste !`, 'Gage : le premier éliminé danse la chorégraphie finale en vrai.', [
    recap(state.seq),
    UI.bigButton('Revoir la chorégraphie', async () => { UI.unveil(); await stage.replay(state.seq, 'À danser en vrai !', alive); if (alive()) gameOver(); }),
    UI.bigButton('Rejouer', startGame), UI.bigButton('Changer les joueurs', quit)]);
}

// Appel, écran verrouillé : on annule la tentative sans pénalité, le joueur recommence son tour.
document.addEventListener('visibilitychange', () => {
  if (!playing) return;
  if (!document.hidden) { UI.stayAwake(true); return; }
  if (!stage.isOpen()) return;
  stage.closePad();
  state = { ...state, pos: 0 };
  handOver();
});
function addName() {
  let n = 1;
  while (names.includes('Joueur ' + n)) n++;
  setNames([...names, 'Joueur ' + n]); drawNames();
  $('name-' + (names.length - 1)).focus();
}
