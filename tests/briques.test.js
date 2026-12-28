import test from 'node:test';
import assert from 'node:assert/strict';
import { DUELS_MAX, betsFor, roundsFor, sackMax, winners } from '../games/briques/referee.js';
import { games, setup } from './helpers.js';

const team = (n) => Array.from({ length: n }, (_, i) => 'J' + i);
const filling = (count = 4, options = {}) => { const r = setup({ names: team(count), game: 'briques', ...options }); r.fire(); return r; };
const tells = (r, c) => r.inbox[c].filter((m) => m.t === 'tell').map((m) => m.m);
const fill = (r, sacks) => { sacks.forEach((n, pid) => r.say(pid, { t: 'fill', n })); r.fire(); };
const bet = (r, bets) => { Object.entries(bets).forEach(([pid, id]) => r.say(Number(pid), { t: 'bet', id })); r.fire(); };
const bricks = (r) => r.state().players.map((p) => p.bricks);

test('sac de 6 et 5 manches jusqu à 6 joueurs, sac de 12 et 3 manches au-delà', () => {
  assert.deepEqual([4, 6, 7, 12].map(sackMax), [6, 6, 12, 12]);
  assert.deepEqual([4, 6, 7, 12].map(roundsFor), [5, 5, 3, 3]);
});
test('à chance égale, gain égal ; chaque famille de paris couvre tout le sac une seule fois', () => {
  const gains = { 2: 1, 3: 2, 6: 4, 12: 8 };
  for (const max of [6, 12]) {
    const all = betsFor(max);
    all.forEach((b) => assert.equal(b.gain, gains[max / b.nums.length], b.id));
    for (const kind of new Set(all.map((b) => b.kind))) {
      const covered = all.filter((b) => b.kind === kind).flatMap((b) => b.nums).sort((a, b) => a - b);
      assert.deepEqual(covered, Array.from({ length: max }, (_, i) => i + 1), kind);
    }
  }
  assert.ok(!betsFor(6).some((b) => b.kind === 'duo'));
});
test('chacun ne reçoit que son propre sac, et rien ne signale qu il le remplit', () => {
  const r = filling();
  r.say(1, { t: 'fill', n: 5 });
  assert.deepEqual(tells(r, 'c0'), []);
  r.room.leave('c3'); // nouvelle diffusion
  assert.equal(r.last('c1').play.state.sack, 5);
  assert.equal(r.last('c0').play.state.sack, 0);
  assert.equal(r.last('c0').play.state.sacks, undefined);
});
test('un sac se corrige jusqu au bout ; valeurs absurdes ignorées ; vide, le hasard le remplit', () => {
  const r = filling(4, { rng: () => 0.99 });
  [3, 2, 7, -1, 1.5, '4'].forEach((n) => r.say(0, { t: 'fill', n }));
  r.fire();
  bet(r, { 1: 'n2' });
  assert.equal(r.state().found, 2);
  assert.equal(r.state().who, 0);
  r.fire(); bet(r, {});
  assert.equal(r.state().found, 6);
});
test('les paris restent cachés : on sait qui a parié, pas quoi', () => {
  const r = filling(); fill(r, [2, 2, 2, 2]);
  r.say(1, { t: 'bet', id: 'n2' });
  assert.deepEqual(tells(r, 'c2'), [{ t: 'bet', who: 1 }]);
  r.room.leave('c3');
  assert.deepEqual(r.last('c2').play.state.placed, [1]);
  assert.equal(r.last('c2').play.state.bets, undefined);
  assert.equal(r.last('c1').play.state.bet, 'n2');
});
test('un seul pari, jamais sur son propre sac, et seulement un pari du tapis', () => {
  const r = filling(); fill(r, [2, 2, 2, 2]);
  r.say(0, { t: 'bet', id: 'n2' });
  ['n7', 'd1', 'toString', 3].forEach((id) => r.say(1, { t: 'bet', id }));
  assert.deepEqual(r.state().placed, []);
  r.say(1, { t: 'bet', id: 'pair' }); r.say(1, { t: 'bet', id: 'n2' });
  r.fire();
  assert.deepEqual(r.state().bets, { 1: 'pair' });
});
test('gains : pair 1, tranche 2, exact 4 ; pas de prime si le chiffre exact est trouvé', () => {
  const r = filling(); fill(r, [2, 1, 1, 1]);
  bet(r, { 1: 'pair', 2: 't1', 3: 'n2' });
  assert.deepEqual(bricks(r), [0, 1, 2, 4]);
});
test('personne n a le chiffre exact : 2 briques pour le porteur', () => {
  const r = filling(); fill(r, [2, 1, 1, 1]);
  bet(r, { 1: 'pair', 2: 't3', 3: 'n5' });
  assert.deepEqual(bricks(r), [2, 1, 0, 0]);
});
test('grand sac : voisins 4, exact 8', () => {
  const r = filling(7); fill(r, Array(7).fill(8));
  bet(r, { 1: 'd4', 2: 'n8', 3: 't2' });
  assert.deepEqual(bricks(r), [0, 4, 8, 2, 0, 0, 0]);
});
test('tous les sacs passent, l historique garde les chiffres révélés', () => {
  const r = filling(); fill(r, [1, 2, 3, 4]);
  const seen = [];
  while (r.state().phase !== 'fill') { if (r.state().phase === 'bet') seen.push(r.state().who); r.fire(); }
  assert.deepEqual(seen, [0, 1, 2, 3]);
  assert.deepEqual(r.state().history, [[1], [2], [3], [4]]);
  assert.equal(r.state().round, 1);
});

// Égalité : tout le monde reste à la prime jusqu'aux sacs de départage.
function toDuel() {
  const r = filling(3);
  while (!r.state().duel) r.fire();
  r.fire();
  return r;
}
test('départage : seul le chiffre exact compte, le moins deviné gagne, sans gagner de briques', () => {
  const r = toDuel(), before = bricks(r);
  fill(r, [1, 2, 3]);
  r.say(1, { t: 'bet', id: 'impair' });
  assert.deepEqual(r.state().placed, []);
  bet(r, { 1: 'n1' }); r.fire();
  bet(r, { 0: 'n2' }); r.fire();
  bet(r, { 0: 'n1' }); r.fire();
  assert.equal(r.state().phase, 'over');
  assert.deepEqual(winners(r.state()), [2]);
  assert.deepEqual(bricks(r), before);
});
test('départage : seuls les ex æquo restants remplissent le sac suivant', () => {
  const r = toDuel();
  fill(r, [1, 2, 3]);
  bet(r, { 1: 'n1' }); r.fire(); bet(r, {}); r.fire(); bet(r, {}); r.fire();
  assert.deepEqual(r.state().tied, [1, 2]);
  r.fire(); r.say(0, { t: 'fill', n: 4 });
  assert.equal(r.state().sack, 0);
});
test('égalité persistante : victoire partagée après le dernier départage', () => {
  const r = toDuel();
  while (r.state().phase !== 'over') r.fire();
  assert.equal(r.state().duel, DUELS_MAX);
  assert.deepEqual(winners(r.state()), [0, 1, 2]);
});
test('mise en veille de l hôte : la phase repart avec tout son temps', () => {
  const { create, timeout, revive, wait } = games.briques, ctx = { rng: () => 0, now: 0 };
  let s = create(team(4), ctx);
  for (let i = 0; i < 4; i++) {
    const late = { ...ctx, now: 1e6 };
    assert.ok(wait(revive(s, late), late).ms > 0, s.phase);
    s = timeout(s, ctx).state;
  }
});
