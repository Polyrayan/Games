import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUNDS, cookedAt, makeGust, pointsFor, score, winners } from '../games/merguez/referee.js';
import { setup } from './helpers.js';

const cooking = (options) => { const r = setup({ game: 'merguez', ...options }); r.fire(); return r; };
const tells = (r, c) => r.inbox[c].filter((m) => m.t === 'tell').map((m) => m.m);
function goToLastRound(r) { while (r.state().round < ROUNDS.length - 1 || r.state().phase !== 'cook') r.fire(); }

test('barème : parfait à 1 ms, de moins en moins ensuite, rien si c est brûlé', () => {
  assert.deepEqual([1, 101, 1501, 4501, 0, -5].map(pointsFor), [1000, 938, 500, 250, 0, 0]);
});
test('retirer trop tôt rapporte toujours plus que brûler', () => { assert.ok(pointsFor(20000) > 50); });
test('coup de vent : après la disparition des chiffres, fini avant de brûler, cuisson doublée', () => {
  for (let d = 5000; d <= 20000; d += 1000) for (const n of [0, 0.5, 0.9999]) {
    const g = makeGust(d, () => n);
    assert.ok(g.at >= 2500 && cookedAt(g.at + g.ms, g) <= d - 499, `${d} ${n}`);
  }
  const g = { at: 3000, ms: 1000 };
  assert.deepEqual([2000, 3500, 4000, 6000].map((t) => cookedAt(t, g)), [2000, 4000, 5000, 7000]);
});
test('seul le niveau 3 a du vent', () => {
  const r = cooking(), seen = [];
  while (r.state().phase !== 'over') { if (r.state().phase === 'cook') seen.push(Boolean(r.state().gust)); r.fire(); }
  assert.deepEqual(seen, [false, false, false, true, true, false]);
});
test('classement d une manche : le plus proche a le bonus, les brûlées sont dernières', () => {
  const res = score([{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }], { 0: 1501, 1: -200, 2: 101 }, 1);
  assert.deepEqual(res.map((r) => [r.id, r.points, r.best]), [[2, 1238, true], [0, 500, false], [1, 0, false], [3, 0, false]]);
  assert.equal(score([{ id: 0 }], { 0: 101 }, 2)[0].points, 2476);
});
test('égalité : le bonus va à tous les premiers', () => {
  assert.ok(score([{ id: 0 }, { id: 1 }], { 0: 50, 1: 50 }, 1).every((r) => r.best));
});
test('la durée reste entre 5 et 20 secondes entières', () => {
  for (const n of [0, 0.5, 0.9999]) {
    const { duration } = cooking({ rng: () => n }).state();
    assert.ok(duration >= 5000 && duration <= 20000 && duration % 1000 === 0);
  }
});
test('les autres voient qui a retiré sa merguez, pas quand', () => {
  const r = cooking();
  r.say(1, { t: 'stop', left: 432.1 });
  assert.deepEqual(tells(r, 'c0'), [{ t: 'out', who: 1 }]);
  assert.deepEqual(tells(r, 'c1'), []);
  r.room.leave('c2'); // nouvelle diffusion de l'état
  assert.deepEqual(r.state().out, [1]);
  assert.ok(!JSON.stringify(r.last()).includes('433'));
});
test('on ne retire qu une fois ; quand tout le monde a fini, on révèle', () => {
  const r = cooking();
  r.say(0, { t: 'stop', left: 500 }); r.say(0, { t: 'stop', left: 1 });
  r.say(1, { t: 'stop', left: -20 });
  assert.equal(r.state().phase, 'cook');
  r.say(2, { t: 'stop', left: 90 });
  assert.equal(r.state().phase, 'cook');
  assert.ok(r.fire() < 2000);
  const s = r.state();
  assert.equal(s.phase, 'reveal');
  assert.deepEqual(s.results.map((x) => [x.id, x.left]), [[2, 90], [0, 500], [1, -20]]);
  assert.deepEqual(s.record, { id: 2, left: 90 });
});
test('temps absurdes : ignorés ou bornés', () => {
  const r = cooking();
  ['1', null, NaN, Infinity].forEach((left) => r.say(0, { t: 'stop', left }));
  r.say(1, { t: 'stop', left: 1e9 });
  r.fire();
  assert.equal(r.state().results.find((x) => x.id === 0).left, null);
  assert.equal(r.state().results.find((x) => x.id === 1).left, r.state().duration);
});
test('sales coups : dernière manche seulement, après avoir retiré la sienne, trois au plus', () => {
  const early = cooking();
  early.say(0, { t: 'stop', left: 10 }); early.say(0, { t: 'prank', kind: 'poule' });
  assert.equal(tells(early, 'c1').length, 1);
  const r = cooking();
  goToLastRound(r);
  r.say(0, { t: 'prank', kind: 'poule' });
  assert.equal(tells(r, 'c1').length, 0);
  r.say(0, { t: 'stop', left: 10 });
  ['toString', 'poule', 'cri', 'fumee', 'poule'].forEach((kind) => r.say(0, { t: 'prank', kind }));
  assert.deepEqual(tells(r, 'c1').slice(1).map((m) => m.kind), ['poule', 'cri', 'fumee']);
});
test('les points se cumulent sur six manches, puis le meilleur total gagne', () => {
  const r = cooking();
  let cooked = 0;
  while (r.state().phase !== 'over') {
    if (r.state().phase !== 'cook') { r.fire(); continue; }
    cooked++;
    r.say(0, { t: 'stop', left: 1501 }); r.say(1, { t: 'stop', left: 1 }); r.say(2, { t: 'stop', left: 0 });
    r.fire();
  }
  assert.equal(cooked, 6);
  assert.deepEqual(r.state().players.map((p) => p.total), [500 * 7, 1300 * 7, 0]);
  assert.deepEqual(r.last().team.map((t) => t.wins), [0, 1, 0]);
});
test('égalité finale : plusieurs gagnants', () => {
  assert.deepEqual(winners({ phase: 'over', players: [{ id: 0, total: 5 }, { id: 1, total: 5 }, { id: 2, total: 1 }] }), [0, 1]);
});
test('hôte endormi en pleine cuisson : la manche recommence sans compter', () => {
  let clock = 0;
  const r = cooking({ now: () => clock });
  r.say(0, { t: 'stop', left: 100 });
  clock = 200000; r.room.wake();
  assert.equal(r.state().phase, 'ready'); // les téléphones sont prévenus aussitôt
  r.fire();
  const s = r.state();
  assert.deepEqual([s.phase, s.round, s.out, s.players[0].total], ['cook', 0, [], 0]);
});
