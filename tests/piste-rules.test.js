import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../games/piste/rules.js';

const ordered = () => { let n = 0; return () => (n += 0.001); }; // ordre conservé
const never = () => 0.99;
const start = (n = 3) => G.create(['A', 'B', 'C', 'D', 'E'].slice(0, n), ordered());
const play = (s, moves) => moves.reduce((a, m) => G.press(a, m, 0, never), s);
const withSeq = (s, seq) => ({ ...s, seq });

test('refuse moins de 2 joueurs et ignore les noms vides', () => {
  assert.throws(() => G.create(['A', ' ']));
  assert.equal(G.create(['A', '', 'B']).players.length, 2);
});
test('le premier joueur ajoute un mouvement puis le suivant joue', () => {
  const s = play(start(), ['up']);
  assert.deepEqual(s.seq, ['up']);
  assert.equal(s.current, 1);
});
test('il faut refaire la chorégraphie avant d ajouter', () => {
  const s = play(start(), ['up', 'up', 'clap']);
  assert.deepEqual(s.seq, ['up', 'clap']);
  assert.equal(s.current, 2);
});
test('une erreur coûte une vie et garde la première moitié', () => {
  const s = play(withSeq(start(), ['up', 'down', 'left', 'right']), ['up', 'clap']);
  assert.equal(G.player(s, 0).lives, 1);
  assert.deepEqual(s.seq, ['up', 'down']);
  assert.equal(s.current, 1);
  assert.equal(s.last, 'miss');
});
test('l erreur qui termine la partie garde la chorégraphie entière', () => {
  let s = withSeq(start(2), ['up', 'down', 'left', 'right']);
  s = { ...s, players: s.players.map((p) => ({ ...p, lives: 1 })) };
  s = G.fail(s);
  assert.equal(s.phase, 'over');
  assert.equal(s.seq.length, 4);
});
test('un joueur éliminé est sauté, le dernier gagne', () => {
  let s = withSeq(start(2), ['up']);
  s = G.fail(s); s = play(s, ['up', 'down']); s = G.fail(s);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 1);
});
test('la piste se lance au hasard, seulement si la chorégraphie est assez longue', () => {
  const s = { ...withSeq(start(), ['up', 'up', 'up']), pos: 3, turnsSinceFloor: 5 };
  assert.equal(G.press(s, 'up', 0, () => 0).phase, 'floor');
  assert.equal(G.press(s, 'up', 0, never).phase, 'turn');
  assert.equal(G.press({ ...s, seq: ['up'], pos: 1 }, 'up', 0, () => 0).phase, 'turn');
});
test('piste : les perdants perdent une vie, le plus rapide choisit', () => {
  let s = G.startFloor(withSeq(start(), ['up']));
  s = G.press(s, 'up', 900); s = G.press(s, 'up', 500); s = G.press(s, 'down', 100);
  assert.equal(s.phase, 'choose');
  assert.equal(s.chooser, 1);
  assert.equal(G.player(s, 2).lives, 1);
  assert.equal(G.choose(s, 1), s); // pas soi-même
  s = G.choose(s, 2);
  assert.equal(s.current, 2);
  s = play(s, ['up', 'clap']);
  assert.equal(s.current, 0); // l'ordre normal reprend
});
test('piste : si tout le monde se trompe, personne ne perd', () => {
  let s = G.startFloor(withSeq(start(2), ['up']));
  s = G.fail(G.fail(s));
  assert.equal(s.phase, 'turn');
  assert.ok(s.players.every((p) => p.lives === 2));
});
test('piste : le joueur attendu peut être éliminé', () => {
  let s = withSeq(start(), ['up']);
  s = { ...s, players: s.players.map((p) => (p.id === 0 ? { ...p, lives: 1 } : p)) };
  s = G.fail(G.startFloor(s)); s = G.press(s, 'up', 5); s = G.press(s, 'up', 9);
  assert.equal(s.current, 1);
  assert.equal(G.choose(s, 0), s); // un éliminé ne peut pas être désigné
});
test('l état reçu n est jamais modifié', () => {
  const s = Object.freeze({ ...start(), seq: Object.freeze(['up']) });
  G.press(s, 'up'); G.fail(s);
  assert.deepEqual(s.seq, ['up']);
});
test('des parties au hasard se terminent toujours avec un gagnant', () => {
  for (let g = 0; g < 200; g++) {
    let s = G.create(Array.from({ length: 10 }, (_, i) => 'J' + i));
    let steps = 0;
    while (s.phase !== 'over') {
      assert.ok(++steps < 50000);
      if (s.phase === 'choose') { s = G.choose(s, G.alive(s).find((p) => p.id !== s.chooser).id); continue; }
      const good = s.seq[s.pos] ?? G.MOVES[steps % 8];
      s = Math.random() < 0.05 ? G.fail(s) : G.press(s, good, Math.random());
    }
    assert.equal(G.alive(s).length, 1);
  }
});
