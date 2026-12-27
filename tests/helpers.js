import { createRoom } from '../core/room.js';
import { loadReferees } from '../games/index.js';

export const games = await loadReferees();

// Une salle avec de faux téléphones et une fausse horloge.
export function setup({ names = ['Marie', 'Paul', 'Karim'], game = null, ...options } = {}) {
  const inbox = {}, timers = [];
  const room = createRoom({
    games, rng: () => 0.99,
    send: (c, m) => { (inbox[c] ??= []).push(structuredClone(m)); },
    setTimer: (f, ms) => { timers.push({ f, ms }); return timers.length - 1; },
    clearTimer: (i) => { if (timers[i]) timers[i].f = null; }, ...options,
  });
  names.forEach((name, i) => room.receive('c' + i, { t: 'hello', token: 't' + i, name }));
  const last = (c = 'c0') => inbox[c].filter((m) => m.t === 'sync').at(-1);
  const state = () => last().play.state;
  const say = (pid, m) => room.receive('c' + pid, { t: 'play', turn: last().turn, m });
  const fire = () => { const t = timers.filter((x) => x.f).at(-1), f = t.f; t.f = null; f(); return t.ms; };
  const host = (msg) => room.receive('c0', msg, true);
  if (game) host({ t: 'start', game });
  return { room, inbox, timers, last, state, say, fire, host };
}
