import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const patate = (options) => setup({ game: 'patate', ...options });

test('seul le porteur peut la donner, et pas à celui qui vient de la passer', () => {
  const r = patate(), a = r.state().holder, [b, c] = [0, 1, 2].filter((id) => id !== a);
  r.say(b, { t: 'pass', to: c });
  assert.equal(r.state().holder, a);
  r.say(a, { t: 'pass', to: a });
  assert.equal(r.state().holder, a);
  r.say(a, { t: 'pass', to: b });
  assert.equal(r.state().holder, b);
  r.say(b, { t: 'pass', to: a });
  assert.equal(r.state().holder, b);
  r.say(b, { t: 'pass', to: c });
  assert.equal(r.state().holder, c);
});
test('en duel, on peut la rendre', () => {
  const r = patate({ names: ['A', 'B'] }), a = r.state().holder;
  r.say(a, { t: 'pass', to: 1 - a }); r.say(1 - a, { t: 'pass', to: a });
  assert.equal(r.state().holder, a);
});
test('l heure de l explosion reste secrète, et la passer ne la retarde pas', () => {
  let clock = 0;
  const r = patate({ now: () => clock }), a = r.state().holder;
  assert.ok(Object.values(r.inbox).flat().every((m) => !JSON.stringify(m).includes('boomAt')));
  const fuse = r.timers.at(-1).ms;
  clock = 5000; r.say(a, { t: 'pass', to: (a + 1) % 3 });
  assert.equal(r.timers.at(-1).ms, fuse - 5000);
});
test('explosion : le porteur perd une vie, puis une nouvelle manche part', () => {
  const r = patate(), a = r.state().holder;
  r.fire();
  assert.deepEqual(r.last().ev, { kind: 'boom', who: a });
  assert.equal(r.state().players[a].lives, 1);
  r.say(a, { t: 'pass', to: (a + 1) % 3 });
  assert.equal(r.state().phase, 'boom');
  r.fire();
  assert.equal(r.state().phase, 'hot');
});
