import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom } from '../core/room.js';
import { games, setup } from './helpers.js';

const finish = (r) => { for (let i = 0; !r.last().play.over; i++) { assert.ok(i < 500); r.fire(); } };

test('prénoms uniques, et seul l hôte choisit le jeu', () => {
  const r = setup({ names: ['Marie', 'marie', '  '] });
  assert.deepEqual(r.last().team.map((s) => s.name), ['Marie', 'marie 2', 'Mystère']);
  r.room.receive('c1', { t: 'start', game: 'piste' });
  assert.equal(r.last().play, null);
  r.host({ t: 'start', game: 'constructor' });
  assert.equal(r.last().play, null);
  r.host({ t: 'start', game: 'piste' });
  assert.equal(r.state().players.length, 3);
});
test('changer de jeu garde l équipe et les trophées', () => {
  const r = setup({ game: 'patate' });
  finish(r);
  const wins = r.last().team.map((s) => s.wins);
  assert.equal(wins.reduce((a, b) => a + b), 1);
  r.room.receive('c1', { t: 'menu' });
  assert.ok(r.last().play);
  r.host({ t: 'menu' });
  assert.equal(r.last().play, null);
  r.host({ t: 'start', game: 'piste' });
  assert.equal(r.last().play.id, 'piste');
  assert.deepEqual(r.last().team.map((s) => s.wins), wins);
  assert.deepEqual(r.last().team.map((s) => s.name), ['Marie', 'Paul', 'Karim']);
});
test('l hôte peut changer de jeu en pleine partie, sans minuterie oubliée', () => {
  const r = setup({ game: 'piste' });
  r.host({ t: 'start', game: 'patate' });
  assert.equal(r.last().play.id, 'piste'); // il faut d'abord revenir au menu
  r.host({ t: 'menu' });
  assert.ok(r.timers.every((t) => t.f === null));
});
test('messages en retard ou invalides ignorés', () => {
  const r = setup({ game: 'piste' }), { turn } = r.last(), who = r.state().current;
  r.room.receive('c' + who, { t: 'play', turn: turn - 1, m: { t: 'late' } });
  r.room.receive('c' + who, { t: 'play', turn, m: null });
  r.room.receive('c' + who, null);
  r.room.receive('inconnu', { t: 'play', turn, m: { t: 'late' } });
  assert.equal(r.last().turn, turn);
});
test('arrivée en pleine partie : spectateur, puis joueur à la suivante', () => {
  const r = setup({ names: ['A', 'B'], game: 'piste' });
  r.room.receive('c9', { t: 'hello', token: 't9', name: 'Tard' });
  assert.equal(r.last('c9').you, null);
  finish(r);
  r.host({ t: 'start', game: 'piste' });
  assert.equal(r.state().players.length, 3);
});
test('même prénom depuis un autre navigateur : on retrouve sa place', () => {
  const r = setup({ game: 'piste' });
  r.room.leave('c1');
  r.room.receive('neuf', { t: 'hello', token: 'autre', name: 'paul' });
  assert.equal(r.last('neuf').you, 1);
  assert.equal(r.last().team.length, 3);
});
test('12 places, mais un absent hors partie cède la sienne', () => {
  const r = setup({ names: Array.from({ length: 12 }, (_, i) => 'J' + i) });
  r.room.receive('x', { t: 'hello', token: 'tx', name: 'Xavier' });
  assert.equal(r.inbox.x.at(-1).t, 'full');
  r.room.leave('c5');
  r.room.receive('x', { t: 'hello', token: 'tx', name: 'Xavier' });
  assert.equal(r.last('x').team.length, 12);
});
test('rechargement de l hôte : reprise, avec une minute pour revenir', () => {
  let kept; const seen = [], delays = [];
  const r = setup({ game: 'piste', now: () => 0, onChange: (s) => { kept = structuredClone(s); } });
  const options = { games, send: (c, m) => seen.push(m), saved: kept, setTimer: (f, ms) => { delays.push(ms); return 0; }, clearTimer: () => {} };
  const again = createRoom({ ...options, now: () => 1000 });
  again.receive('z', { t: 'hello', token: 't1', name: 'Paul' });
  assert.equal(seen.at(-1).you, 1);
  assert.equal(seen.at(-1).play.id, 'piste');
  assert.ok(delays.length && delays.every((ms) => ms >= 60000));
  assert.ok(r.last().turn < seen.at(-1).turn);
});
test('le lendemain : même équipe, retour au choix du jeu', () => {
  let kept; const seen = [];
  setup({ game: 'piste', now: () => 0, onChange: (s) => { kept = structuredClone(s); } });
  const again = createRoom({ games, send: (c, m) => seen.push(m), saved: kept, now: () => 86400000, setTimer: () => 0, clearTimer: () => {} });
  again.receive('z', { t: 'hello', token: 't1', name: 'Paul' });
  assert.equal(seen.at(-1).play, null);
  assert.equal(seen.at(-1).team.length, 3);
});
test('téléphone hôte endormi : personne ne perd de vie au réveil', () => {
  for (const game of Object.keys(games)) {
    let clock = 0;
    const r = setup({ game, now: () => clock }), { turn } = r.last();
    clock = 90000; r.fire();
    assert.ok(r.last().turn === turn || r.last().ev === null, game); // au plus une remise à jour, sans événement
    (r.state().players ?? []).forEach((p) => assert.ok(p.lives === undefined || p.lives === 2, game));
    clock += 90000; r.room.wake();
    assert.ok(r.timers.filter((t) => t.f).at(-1).ms > 5000, game);
  }
});
test('reprise : dès que tout le monde est revenu, le jeu repart à son rythme', () => {
  for (const game of Object.keys(games)) {
    let kept; const delays = [];
    setup({ game, now: () => 0, onChange: (s) => { kept = structuredClone(s); } });
    const again = createRoom({ games, send: () => {}, saved: kept, now: () => 50000, setTimer: (f, ms) => { delays.push(ms); return 0; }, clearTimer: () => {} });
    [0, 1, 2].forEach((i) => again.receive('c' + i, { t: 'hello', token: 't' + i, name: 'x' }));
    assert.ok(delays.at(-1) > 5000 && delays.at(-1) < 60000, `${game} ${delays}`);
  }
});
test('une télé regarde sans jouer, sans prendre de place, et ne peut rien envoyer', () => {
  const r = setup({ names: Array.from({ length: 12 }, (_, i) => 'J' + i) });
  r.room.receive('tele', { t: 'hello', token: 'tv', name: 'Télé', tv: true });
  assert.equal(r.last('tele').team.length, 12);
  r.host({ t: 'start', game: 'cancre' });
  assert.equal(r.last('tele').you, null);
  assert.equal(r.state().players.length, 12);
  r.fire();
  r.room.receive('tele', { t: 'play', turn: r.last().turn, m: { t: 'answer', text: 'x' } });
  assert.deepEqual(r.state().placed, []);
  r.say(1, { t: 'answer', text: 'secret' });
  assert.deepEqual(r.inbox.tele.at(-1).m, { t: 'answer', who: 1 });
  assert.ok(!JSON.stringify(r.inbox.tele).includes('secret'));
  const before = r.inbox.tele.length;
  r.room.leave('tele'); r.room.leave('c3');
  assert.equal(r.inbox.tele.length, before);
});
test('quatre télés au plus', () => {
  const r = setup();
  for (let i = 0; i < 5; i++) r.room.receive('tv' + i, { t: 'hello', token: 'x' + i, tv: true });
  assert.equal(r.inbox.tv4.at(-1).t, 'full');
});
