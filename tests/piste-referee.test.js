import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const piste = (options) => setup({ game: 'piste', ...options });
const addMove = (r) => {
  const { current, seq } = r.state();
  [...seq, 'up'].forEach((move) => r.say(current, { t: 'move', move }));
};

test('seul le joueur actif peut jouer, les autres voient ses mouvements', () => {
  const r = piste(), first = r.state().current;
  r.say((first + 1) % 3, { t: 'move', move: 'up' });
  assert.equal(r.state().seq.length, 0);
  addMove(r);
  assert.deepEqual(r.last().ev, { kind: 'added', who: first, move: 'up' });
  const second = r.state().current;
  r.say(second, { t: 'move', move: 'up' });
  assert.equal(r.inbox['c' + first].at(-1).m.t, 'hit');
  assert.equal(r.inbox['c' + second].at(-1).t, 'sync');
});
test('erreur : une vie en moins et le bon mouvement est annoncé', () => {
  const r = piste(); addMove(r);
  const who = r.state().current;
  r.say(who, { t: 'move', move: 'clap' });
  assert.equal(r.last().ev.right, 'up');
  assert.equal(r.state().players.find((p) => p.id === who).lives, 1);
});
test('un joueur parti ne bloque pas la partie et peut revenir', () => {
  const r = piste(), who = r.state().current, other = 'c' + ((who + 1) % 3);
  r.room.leave('c' + who);
  assert.equal(r.fire(), 15000);
  assert.equal(r.last(other).ev.kind, 'miss');
  r.room.receive('neuf', { t: 'hello', token: 't' + who, name: 'x' });
  assert.equal(r.last('neuf').you, who);
});
test('begin remet le joueur au début de sa chorégraphie', () => {
  const r = piste(); addMove(r);
  const who = r.state().current;
  r.say(who, { t: 'move', move: 'up' }); r.say(who, { t: 'begin' });
  r.say(who, { t: 'move', move: 'up' }); r.say(who, { t: 'move', move: 'spin' });
  assert.deepEqual(r.state().seq, ['up', 'spin']);
});
test('piste simultanée : résultats dans le désordre, une seule échéance, le plus rapide choisit', () => {
  let n = 0.99;
  const r = piste({ rng: () => n });
  for (let i = 0; i < 4; i++) addMove(r);
  n = 0; addMove(r);
  assert.equal(r.state().phase, 'floor');
  const armed = r.timers.length;
  r.say(2, { t: 'floor', ok: true, ms: 900 });
  r.say(2, { t: 'floor', ok: true, ms: 1 }); // doublon ignoré
  r.say(0, { t: 'floor', ok: false });
  assert.equal(r.timers.length, armed);
  assert.equal(r.inbox.c1.at(-1).m.left, 1);
  r.fire(); // le dernier n'a jamais répondu
  assert.equal(r.state().chooser, 2);
  assert.deepEqual([0, 1, 2].map((id) => r.state().players.find((p) => p.id === id).lives), [1, 1, 2]);
  r.say(0, { t: 'choose', id: 1 });
  assert.equal(r.state().phase, 'choose');
  r.say(2, { t: 'choose', id: 1 });
  assert.equal(r.state().current, 1);
});
