import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { decibels, levelFor, loudest } from '../games/mamie/loudness.js';

// rng 0.99 : Mamie se réveille à 90, et le dernier joueur commence.
function mamie(options) {
  const r = setup({ game: 'mamie', now: () => 0, ...options });
  r.state().players.forEach((p) => r.say(p.id, { t: 'ready' }));
  r.fire();
  return r;
}
const shout = (r, level) => r.say(r.state().who, { t: 'noise', level });

test('la première manche attend que tous les micros soient prêts', () => {
  const r = setup({ game: 'mamie' });
  r.say(0, { t: 'ready' }); r.say(0, { t: 'ready' }); r.say(1, { t: 'ready' });
  assert.equal(r.state().phase, 'mic');
  r.say(2, { t: 'ready' });
  assert.equal(r.state().phase, 'round');
});
test('plus fort que le précédent : autant de points que de bruit, et la barre monte', () => {
  const r = mamie(), { who } = r.state();
  shout(r, 42);
  assert.equal(r.state().last.result, 'ok');
  assert.equal(r.state().players[who].pot, 42);
  assert.equal(r.state().bar, 42);
  r.fire();
  assert.equal(r.state().who, (who + 1) % 3);
});
test('pas plus fort : petite perte, jamais sous zéro, la barre ne bouge pas', () => {
  const r = mamie(), { who } = r.state();
  shout(r, 50); r.fire(); shout(r, 50);
  assert.equal(r.state().last.result, 'shy');
  assert.equal(r.state().last.change, 0);
  assert.equal(r.state().bar, 50);
  r.fire(); shout(r, 55); r.fire();
  assert.equal(r.state().who, who);
  shout(r, 3);
  assert.equal(r.state().players[who].pot, 30);
});
test('réveiller Mamie coûte ses points de la manche, les autres gardent les leurs', () => {
  const r = mamie(), a = r.state().who;
  shout(r, 60); r.fire();
  const b = r.state().who;
  shout(r, 90);
  assert.equal(r.state().last.result, 'wake');
  assert.equal(r.state().wakeAt, 90);
  assert.equal(r.state().players[a].total, 60);
  assert.equal(r.state().players[b].total, 0);
  assert.equal(r.state().players[b].woke, 1);
  r.fire();
  assert.equal(r.state().round, 1);
  assert.ok(r.state().players.every((p) => p.pot === 0));
});
test('si plus personne n ose, la manche finit et chacun garde ses points', () => {
  const r = mamie(), a = r.state().who;
  shout(r, 70);
  for (let i = 0; i < 3; i++) { r.fire(); shout(r, 0); }
  assert.equal(r.state().last.result, 'calm');
  assert.equal(r.state().players[a].total, 50);
});
test('le seuil reste secret pendant la manche', () => {
  const r = mamie();
  shout(r, 50); r.fire();
  assert.ok(Object.values(r.inbox).flat().every((m) => !JSON.stringify(m).includes('wakeAt')));
});
test('seul le joueur dont c est le tour est écouté, avec un volume valable', () => {
  const r = mamie(), { who } = r.state();
  r.say((who + 1) % 3, { t: 'noise', level: 50 });
  [undefined, 'fort', NaN, Infinity].forEach((level) => shout(r, level));
  assert.equal(r.state().phase, 'turn');
  shout(r, 5000);
  assert.equal(r.state().last.level, 100);
});
test('un joueur parti ne fait pas attendre les autres', () => {
  const r = mamie();
  r.room.leave('c' + r.state().who);
  assert.equal(r.timers.filter((t) => t.f).at(-1).ms, 4000);
});
test('volume : la voix normale vaut 50 sur tous les micros, crier vaut plus, murmurer moins', () => {
  [-45, -32, -20, -10].forEach((voice) => {
    assert.equal(levelFor(voice, voice), 50);
    assert.ok(levelFor(voice - 15, voice) < 30);
    assert.ok(levelFor(voice + 6, voice) > 60);
    assert.equal(levelFor(-100, voice), 0);
    assert.equal(levelFor(0, voice), 100);
  });
});
test('volume : silence, signal connu et claquement isolé', () => {
  assert.equal(decibels(new Float32Array(8)), -100);
  assert.ok(Math.abs(decibels(new Float32Array(8).fill(0.1)) + 20) < 0.01);
  assert.equal(loudest([]), -100);
  assert.equal(loudest([...Array(20).fill(-40), -2, ...Array(20).fill(-40)]), -40);
});
