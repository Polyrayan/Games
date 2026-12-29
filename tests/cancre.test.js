import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, keyOf } from '../games/cancre/answers.js';
import { QUESTIONS } from '../games/cancre/questions.js';
import { ROUNDS, TOP, WRITE_MS, floorOf, winners } from '../games/cancre/referee.js';
import { games, setup } from './helpers.js';

const team = (n) => Array.from({ length: n }, (_, i) => 'J' + i);
const writing = (count = 4) => { const r = setup({ names: team(count), game: 'cancre' }); r.fire(); return r; };
const write = (r, texts) => { texts.forEach((text, pid) => text && r.say(pid, { t: 'answer', text })); r.fire(); };
const toReveal = (r) => { while (r.state().phase !== 'reveal') r.fire(); };
const play = (r, texts) => { write(r, texts); toReveal(r); r.fire(); };
const steps = (r) => r.state().players.map((p) => p.step);
const idOf = (r, label) => r.state().groups.find((g) => g.label === label).id;
const claim = (r, pid, a, b) => r.say(pid, { t: 'claim', a: idOf(r, a), b: idOf(r, b) });

test('assez de questions pour une partie, sans doublon', () => {
  assert.ok(QUESTIONS.length >= 10 * ROUNDS);
  assert.equal(new Set(QUESTIONS).size, QUESTIONS.length);
});
test('60 secondes pour écrire', () => {
  assert.equal(WRITE_MS, 60000);
  assert.ok(writing().timers.at(-1).ms >= WRITE_MS);
});
test('accents, majuscules, articles et pluriels ne comptent pas', () => {
  for (const [a, b] of [['Les Éléphants', 'elephant'], ['l’œuf', 'Oeuf'], ['brosse à dents', 'La brosse a dent'], ['tire-bouchon', 'Tire bouchon']]) {
    assert.equal(keyOf(a), keyOf(b), a);
  }
  assert.notEqual(keyOf('poule'), keyOf('moule'));
  assert.notEqual(keyOf('🐔'), keyOf('🐷'));
  assert.equal(keyOf('La'), 'la');
  assert.equal(clean('  a   b '), 'a b');
  [null, 3, {}, '   '].forEach((x) => assert.equal(clean(x), ''));
});
test('paliers : 0, 3, 6 et 8', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 7, 8, 9].map(floorOf), [0, 0, 3, 3, 6, 6, 8, 8]);
});
test('la majorité monte d une marche, les autres retombent au dernier palier', () => {
  const r = writing();
  for (let i = 0; i < 5; i++) play(r, ['a', 'a', 'a', 'a']);
  play(r, ['vache', 'La vache', 'cochon', null]);
  assert.deepEqual(steps(r), [6, 6, 3, 3]);
  play(r, ['vache', 'vache', 'vache', 'cochon']);
  assert.deepEqual(steps(r), [7, 7, 4, 3]); // sur un palier, on y reste
});
test('égalité générale, tous différents ou un seul à répondre : personne ne bouge, on change de question', () => {
  const r = writing(6);
  play(r, Array(6).fill('a'));
  for (const texts of [['a', 'a', 'a', 'b', 'b', 'b'], ['a', 'b', 'c', 'd', 'e', 'f'], ['a']]) {
    const { question } = r.state();
    write(r, texts); toReveal(r);
    assert.equal(r.state().best, null);
    r.fire();
    assert.deepEqual(steps(r), Array(6).fill(1));
    assert.equal(r.state().phase, 'write');
    assert.notEqual(r.state().question, question);
  }
});
test('égalité en tête avec des minoritaires : les premiers ne bougent pas, les autres retombent au palier', () => {
  const r = writing(8);
  for (let i = 0; i < 5; i++) play(r, Array(8).fill('a'));
  play(r, ['a', 'a', 'b', 'b', 'c', 'd', 'e', null]);
  assert.deepEqual(steps(r), [5, 5, 5, 5, 3, 3, 3, 3]);
  assert.equal(r.state().phase, 'write');
});
test('rien ne fuit avant la révélation : ni les réponses, ni les auteurs, ni les nombres', () => {
  const r = writing();
  r.say(1, { t: 'answer', text: 'vache' });
  assert.deepEqual(r.inbox.c0.filter((m) => m.t === 'tell').map((m) => m.m), [{ t: 'answer', who: 1 }]);
  r.say(0, { t: 'answer', text: 'cochon' }); r.fire();
  assert.equal(r.state().phase, 'judge');
  assert.ok(r.state().groups.every((g) => Object.keys(g).join() === 'id,label'));
  ['deck', 'answers'].forEach((k) => assert.equal(r.state()[k], undefined));
});
test('une seule réponse par personne', () => {
  const r = writing();
  r.say(0, { t: 'answer', text: 'a' });
  write(r, ['b', 'b', 'c', 'd']);
  toReveal(r);
  assert.equal(r.state().best, null);
});
test('litige accepté : les réponses sont réunies et comptent ensemble', () => {
  const r = writing();
  write(r, ['chargeur', 'chargeur', 'chargeur de tel', 'slip']);
  claim(r, 2, 'chargeur', 'chargeur de tel');
  r.say(0, { t: 'vote', yes: true }); r.say(1, { t: 'vote', yes: true }); r.say(3, { t: 'vote', yes: false });
  r.fire();
  assert.equal(r.state().groups.length, 2);
  toReveal(r);
  assert.deepEqual(steps(r), [1, 1, 1, 0]);
});
test('litige refusé : à égalité de votes, ou si personne ne soutient ; une seule demande refusée', () => {
  const r = writing();
  write(r, ['a', 'a', 'b', 'c']);
  claim(r, 2, 'a', 'b');
  r.say(2, { t: 'vote', yes: true }); // déjà compté
  r.fire();
  assert.equal(r.state().groups.length, 3);
  claim(r, 2, 'a', 'b');
  assert.equal(r.state().claim, null);
  claim(r, 3, 'a', 'c');
  r.say(0, { t: 'vote', yes: true }); r.say(1, { t: 'vote', yes: false }); r.say(2, { t: 'vote', yes: false });
  r.fire();
  assert.equal(r.state().groups.length, 3);
});
test('demandes absurdes ignorées', () => {
  const r = writing();
  write(r, ['a', 'a', 'b', 'c']);
  [[0, 0], [0, 99], ['0', 1], [null, 1]].forEach(([a, b]) => r.say(0, { t: 'claim', a, b }));
  assert.equal(r.state().claim, null);
});
test('tout le monde est d accord : on passe aussitôt à la révélation', () => {
  const r = writing();
  write(r, ['a', 'a', 'b', 'c']);
  [0, 1, 2, 3].forEach((pid) => r.say(pid, { t: 'ok' }));
  assert.ok(r.fire() < 1000);
  assert.equal(r.state().phase, 'reveal');
});
test('les voix tombent une par une, chacune une seule fois', () => {
  const r = writing(6);
  write(r, ['a', 'a', 'a', 'b', 'b', 'c']); toReveal(r);
  const { voices, groups } = r.state();
  assert.deepEqual(voices.map((v) => v.pid).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(groups.find((g) => g.id === voices.at(-1).g).label, 'a');
});
test('le premier en haut gagne, les ex æquo ensemble', () => {
  const r = writing();
  for (let i = 0; i < TOP; i++) play(r, ['a', 'a', 'a', i ? 'a' : 'b']);
  assert.equal(r.state().phase, 'over');
  assert.deepEqual(winners(r.state()), [0, 1, 2]);
});
test('40 questions au plus, toutes différentes', () => {
  const r = writing(), seen = new Set();
  while (r.state().phase !== 'over') { seen.add(r.state().question); r.fire(); }
  assert.equal(seen.size, 40);
  assert.deepEqual(winners(r.state()), [0, 1, 2, 3]);
});
test('mise en veille de l hôte : la phase repart avec tout son temps', () => {
  const { create, timeout, revive, wait } = games.cancre, ctx = { rng: () => 0, now: 0 }, late = { rng: () => 0, now: 1e6 };
  let s = create(team(3), ctx);
  for (let i = 0; i < 3; i++) { assert.ok(wait(revive(s, late), late).ms > 0, s.phase); s = timeout(s, ctx).state; }
});
test('un brouillon non validé compte à la fin du temps, même si le téléphone est parti', () => {
  const r = writing();
  r.say(1, { t: 'draft', text: 'vac' }); r.say(1, { t: 'draft', text: 'vache' });
  r.say(3, { t: 'draft', text: 'rat' }); r.say(3, { t: 'draft', text: ' ' }); r.say(3, { t: 'draft', text: 4 });
  // On sait qui écrit, jamais quoi.
  assert.deepEqual(r.inbox.c0.filter((m) => m.t === 'tell').map((m) => m.m), [
    { t: 'writes', who: 1, on: true }, { t: 'writes', who: 3, on: true }, { t: 'writes', who: 3, on: false }]);
  r.room.leave('c1');
  assert.equal(r.state().drafts, undefined);
  assert.deepEqual(r.state().writing, [1]);
  r.say(0, { t: 'answer', text: 'vache' }); r.fire(); toReveal(r);
  assert.deepEqual(steps(r), [1, 1, 0, 0]);
});
test('après une coupure, on retrouve son brouillon et le temps restant', () => {
  let clock = 0;
  const r = setup({ names: team(3), game: 'cancre', now: () => clock });
  clock += r.timers.at(-1).ms; r.fire();
  assert.equal(r.state().left, WRITE_MS);
  r.say(1, { t: 'draft', text: 'vache' });
  clock += 20000;
  r.room.leave('c1'); r.room.receive('c1', { t: 'hello', token: 't1', name: 'J1' });
  assert.equal(r.last('c1').play.state.left, WRITE_MS - 20000);
  assert.equal(r.last('c1').play.state.draft, 'vache');
});
test('après un litige, chacun redonne son accord : pas d attente dans le vide', () => {
  const r = writing();
  write(r, ['a', 'a', 'b', 'c']);
  [0, 1, 2, 3].forEach((pid) => r.say(pid, { t: 'ok' }));
  claim(r, 2, 'a', 'b'); r.fire();
  assert.deepEqual(r.state().oks, []);
});
test('chacun relit sa propre orthographe, même après une réunion', () => {
  const r = writing();
  write(r, ['Vache', 'vache', 'bovin', 'rat']);
  const mine = (c) => { const s = r.last(c).play.state; return s.groups.find((g) => g.id === s.mine).label; };
  assert.deepEqual(['c0', 'c1'].map(mine), ['Vache', 'vache']);
  claim(r, 2, 'Vache', 'bovin');
  [0, 1, 3].forEach((pid) => r.say(pid, { t: 'vote', yes: true })); r.fire();
  assert.deepEqual(['c0', 'c1'].map(mine), ['Vache / bovin', 'vache / bovin']);
});
test('réveil de l hôte quand tous ont répondu : on enchaîne aussitôt', () => {
  const { create, timeout, receive, revive, wait } = games.cancre, ctx = { rng: () => 0, now: 0 };
  let s = timeout(create(team(2), ctx), ctx).state;
  [0, 1].forEach((pid) => { s = receive(s, pid, { t: 'answer', text: 'r' + pid }, ctx).state; });
  assert.ok(wait(revive(s, { ...ctx, now: 1e6 }), { now: 1e6 }).ms < 1000);
});

// Enchaîne des parties où personne ne répond, et renvoie les questions posées.
function playThrough(r) {
  const seen = [];
  while (r.state().phase !== 'over') { if (r.state().phase === 'write') seen.push(r.state().question); r.fire(); }
  return seen;
}
test('aucune question ne revient tant que toutes ne sont pas passées, même avec une nouvelle équipe', () => {
  let memory = {};
  const seen = [];
  for (let i = 0; i < Math.floor(QUESTIONS.length / ROUNDS); i++) {
    const r = setup({ names: team(3), game: 'cancre', rng: Math.random, memory, onMemory: (m) => { memory = JSON.parse(JSON.stringify(m)); } });
    seen.push(...playThrough(r));
  }
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(memory.cancre.length, seen.length);
  const r = setup({ names: team(3), game: 'cancre', rng: Math.random, memory, onMemory: (m) => { memory = m; } });
  const last = playThrough(r), fresh = QUESTIONS.length - seen.length;
  assert.equal(new Set(last).size, ROUNDS);
  assert.equal(last.slice(0, fresh).filter((q) => seen.includes(q)).length, 0); // les dernières inédites passent d'abord
  assert.equal(memory.cancre.length, ROUNDS - fresh); // un nouveau tour a commencé
});
test('une question tirée mais pas encore posée n est pas retenue ; une mémoire abîmée est ignorée', () => {
  let memory = { cancre: 'abîmée' };
  const r = setup({ names: team(3), game: 'cancre', memory, onMemory: (m) => { memory = m; } });
  r.fire();
  assert.deepEqual(memory.cancre, [r.state().question]);
});
