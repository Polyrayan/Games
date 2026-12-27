// Chaque jeu du catalogue passe ici automatiquement : rien à écrire pour un nouveau jeu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAMES } from '../games/index.js';
import { games, setup } from './helpers.js';

for (const { id, ...info } of GAMES) {
  test(`${id} : fichiers et fonctions attendus`, () => {
    ['view.js', 'style.css'].forEach((f) => assert.ok(fs.existsSync(new URL(`../games/${id}/${f}`, import.meta.url)), f));
    ['create', 'receive', 'wait', 'timeout', 'winners'].forEach((f) => assert.equal(typeof games[id][f], 'function', f));
    assert.ok(info.name && info.emoji && info.pitch);
  });
  for (const count of [2, 12]) {
    test(`${id} : se termine même si ${count} joueurs ne font rien`, () => {
      let clock = 0;
      const r = setup({ names: Array.from({ length: count }, (_, i) => 'J' + i), game: id, rng: Math.random, now: () => clock });
      for (let i = 0; !r.last().play.over; i++) {
        assert.ok(i < 2000, 'partie sans fin');
        assert.deepEqual(JSON.parse(JSON.stringify(r.state())), r.state()); // sauvegarde et réseau
        clock += r.timers.filter((t) => t.f).at(-1).ms;
        r.fire();
      }
      assert.ok(r.last().team.some((s) => s.wins === 1));
    });
  }
  test(`${id} : ignore les messages absurdes`, () => {
    const r = setup({ game: id }), { turn } = r.last();
    [0, 1, 2].forEach((pid) => [{}, { t: 'x' }, { t: 'move', move: 'hack' }, { t: 'pass', to: 99 }].forEach((m) => r.say(pid, m)));
    assert.equal(r.last().turn, turn);
  });
}
