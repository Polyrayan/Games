// « La patate chaude » sur le téléphone de chaque joueur.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { alive, canGive } from './referee.js';

const BLOWS = 5, TICK_MS = 420;

Sound.add({
  tick: ({ tone, t }) => tone('square', 1250, 900, t, 0.05, 0.35),
  blow: ({ noise, t }) => noise(t, 0.16, 0.6, 'bandpass', 900, 2600, 1, 0.03),
  catch: ({ tone, t }) => tone('triangle', 330, 880, t, 0.18, 0.6),
  boom: ({ tone, noise, t }) => { tone('sine', 130, 28, t, 1.1, 1); noise(t, 1.3, 1, 'lowpass', 2600, 90, 0.7); },
});

export function mount({ root, send, finish }) {
  const scene = UI.createTimeline();
  let game = null, me = null, ticking = null;
  root.innerHTML = '<h2 aria-live="polite"></h2><p></p><button class="potato" aria-label="Souffler sur la patate">🥔</button><div class="picks"></div>';
  const [title, detail, potato, targets] = root.children;
  const nameOf = (id) => game.players[id].name;
  const quiet = () => { clearInterval(ticking); ticking = null; };

  function say(text, more = '') { title.textContent = text; detail.textContent = more; }
  function update(next) {
    const live = scene.start(), { ev } = next;
    ({ state: game, me } = next);
    quiet();
    root.classList.remove('mine', 'boom');
    targets.replaceChildren(); potato.disabled = true; potato.textContent = '🥔';
    UI.chips(game.players, game.phase === 'over' ? game.winner : game.holder);
    if (game.phase === 'hot') { if (game.holder === me) hold(); else watch(); return; }
    explode(live, ev);
  }

  function watch() {
    const out = me === null ? 'Tu joueras la prochaine partie.' : game.players[me].lives < 1 ? 'Tu es éliminé·e, profite du spectacle.' : 'Tiens-toi prêt·e…';
    say(`${nameOf(game.holder)} a la patate !`, out);
  }
  // Il faut souffler dessus avant de pouvoir la donner : c'est là qu'on panique.
  function hold() {
    let blows = BLOWS;
    root.classList.add('mine');
    Sound.play('catch'); UI.buzz([90, 40, 90]);
    ticking = setInterval(() => { Sound.play('tick'); UI.buzz(20); }, TICK_MS);
    const buttons = alive(game).filter((p) => canGive(game, p.id)).map((p) =>
      UI.el('button', p.name, { disabled: true, onclick: () => { targets.querySelectorAll('button').forEach((b) => { b.disabled = true; }); send({ t: 'pass', to: p.id }); } }));
    targets.replaceChildren(...buttons);
    const ask = () => say('Tu as la patate !', blows ? `Souffle dessus : touche-la encore ${blows} fois` : 'Vite, donne-la à quelqu’un !');
    potato.disabled = false;
    potato.onclick = () => {
      if (!blows) return;
      blows--; Sound.play('blow');
      potato.animate([{ transform: 'scale(.85)' }, { transform: 'scale(1)' }], { duration: 120 });
      if (!blows) { potato.disabled = true; buttons.forEach((b) => { b.disabled = false; }); }
      ask();
    };
    ask();
  }
  async function explode(live, ev) {
    const who = game.holder, out = game.players[who].lives < 1;
    root.classList.add('boom'); potato.textContent = '💥';
    say(who === me ? 'BOUM ! C’est pour toi !' : `BOUM ! ${nameOf(who)} a explosé !`, out ? 'Éliminé·e !' : 'Une vie en moins.');
    if (ev) {
      Sound.play('boom'); UI.buzz([300, 80, 200]);
      await UI.wait(900);
      if (!live()) return;
      Sound.play('boo');
      await UI.wait(1700);
      if (!live()) return;
    }
    if (game.phase !== 'over') return;
    Sound.play('yeah');
    finish({
      title: game.winner === me ? 'Tu as survécu à la patate !' : `${nameOf(game.winner)} a survécu à la patate !`,
      detail: `Gage : ${nameOf(who)}, dernier à exploser, prépare l’apéro.`,
    });
  }
  return { update, tell: () => {}, stop: () => { scene.cut(); quiet(); } };
}
