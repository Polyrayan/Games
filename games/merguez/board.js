// Le tableau des merguez : révélation d'une manche, puis classement général.
import * as UI from '../../core/ui.js';
import { REVEAL, ranking, revealStep } from './referee.js';
import { cookOf, sausage } from './sausage.js';

const seconds = (ms) => (ms / 1000).toFixed(ms < 1000 ? 3 : 2).replace('.', ',') + ' s';
const points = (n) => n.toLocaleString('fr-FR');

function verdict({ left }) {
  if (left === null) return 'oubliée sur le feu';
  return left > 0 ? `à ${seconds(left)}` : left === 0 ? 'carbonisée' : `${seconds(-left)} trop tard`;
}
function row(player, me, cells) {
  const li = UI.el('li', '', { className: player.id === me ? 'moi' : '' });
  li.append(...cells);
  return li;
}
function drawing(options) { const box = UI.el('i', ''); box.innerHTML = sausage(options); return box; }

function resultRow(result, game, me) {
  const player = game.players[result.id], saved = result.left > 0;
  const name = UI.el('span', player.name);
  name.append(UI.el('small', verdict(result)));
  const li = row(player, me, [
    drawing({ cook: cookOf(result.left), face: !saved ? 'dead' : result.best ? 'proud' : 'calm' }), name, UI.el('b', saved ? `+${points(result.points)}` : '0'),
  ]);
  li.classList.add(saved ? 'sauvee' : 'brulee');
  if (result.best) li.classList.add('reine');
  return li;
}

// Des plus prudents à la plus juste, puis les brûlées toutes ensemble. « live » dit si la scène est toujours d'actualité.
export async function playReveal({ box, game, me, live, say, sound }) {
  const saved = game.results.filter((r) => r.left > 0), burnt = game.results.filter((r) => !(r.left > 0));
  const slots = game.results.map(() => UI.el('li', '?', { className: 'cachee' }));
  const show = (r) => { const i = game.results.indexOf(r), li = resultRow(r, game, me); slots[i].replaceWith(li); slots[i] = li; };
  box.replaceChildren(...slots);
  say('À table !', 'Qui a eu le meilleur coup de pince ?');
  sound('drum');
  await UI.wait(REVEAL.intro);
  for (const r of [...saved].reverse()) {
    if (!live()) return;
    show(r); sound(r.best ? 'ding' : 'plate');
    if (r.best) say(`${game.players[r.id].name}, à point !`, `Retirée ${seconds(r.left)} avant la catastrophe.`);
    await UI.wait(revealStep(game.results.length));
  }
  await UI.wait(REVEAL.burnt / 2);
  if (!live()) return;
  burnt.forEach(show);
  if (burnt.length) {
    sound('burn');
    if (burnt.some((r) => r.id === me)) UI.buzz([200, 60, 200]);
    if (!saved.length) say('Tout a brûlé !', 'On commande des pizzas ?');
  } else sound('yeah');
  await UI.wait(REVEAL.burnt / 2 + REVEAL.read);
  if (live()) showRanking({ box, game, me, say });
}
export function showResults({ box, game, me, say }) {
  box.replaceChildren(...game.results.map((r) => resultRow(r, game, me)));
  say('À table !');
}
export function showRanking({ box, game, me, say }) {
  const gained = new Map(game.results.map((r) => [r.id, r.points]));
  box.replaceChildren(...ranking(game.players).map((p, i) => {
    const name = UI.el('span', p.name);
    name.append(UI.el('small', `+${points(gained.get(p.id))}`));
    return row(p, me, [UI.el('i', ['🥇', '🥈', '🥉'][i] ?? `${i + 1}`), name, UI.el('b', points(p.total))]);
  }));
  say('Classement');
}
export function finalContent(game) {
  const list = UI.el('ol', '', { className: 'ranks' });
  list.append(...ranking(game.players).map((p) => UI.el('li', `${p.name} : ${points(p.total)}`)));
  const record = game.record && UI.el('p', `Merguez la plus juste : ${game.players[game.record.id].name}, à ${seconds(game.record.left)}.`);
  return record ? [list, record] : [list];
}
