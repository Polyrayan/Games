// « Sur la piste ! » vu par l'arbitre commun : traduit messages et délais en règles.
import * as Rules from './rules.js';

const IDLE_MS = 35000, AWAY_MS = 15000, FLOOR_BASE_MS = 14000, FLOOR_MOVE_MS = 4000;

export const create = (names, { rng }) => Rules.create(names, rng);
export const winners = (s) => (s.phase === 'over' ? [s.winner] : null);

export function wait(s) {
  if (s.phase === 'floor') return { ms: FLOOR_BASE_MS + s.seq.length * FLOOR_MOVE_MS };
  return { ms: IDLE_MS, awayMs: AWAY_MS, who: s.phase === 'choose' ? s.chooser : s.current };
}
export function timeout(s) {
  if (s.phase === 'floor') return closeFloor(s);
  if (s.phase === 'choose') {
    const target = s.current !== s.chooser ? s.current : Rules.alive(s).find((p) => p.id !== s.chooser).id;
    return { state: Rules.choose(s, target), ev: { kind: 'chosen', who: s.chooser } };
  }
  return missed(s);
}
export function receive(s, pid, m, { rng }) {
  if (s.phase === 'floor') return m.t === 'floor' ? floorDone(s, pid, m) : null;
  if (s.phase === 'choose') {
    const next = m.t === 'choose' && s.chooser === pid ? Rules.choose(s, m.id) : s;
    return next === s ? null : { state: next, ev: { kind: 'chosen', who: pid } };
  }
  if (s.phase !== 'turn' || s.current !== pid) return null;
  if (m.t === 'begin') return { state: { ...s, pos: 0 } };
  if (m.t === 'late') return missed(s);
  return m.t === 'move' && Rules.MOVES.includes(m.move) ? move(s, m.move, rng) : null;
}

function move(s, played, rng) {
  const next = Rules.press(s, played, 0, rng);
  if (next.last === 'miss') return missed(s, played);
  if (next.last === 'hit') return { state: next, tell: { t: 'hit', move: played, pos: next.pos }, except: s.current };
  return { state: next, ev: { kind: 'added', who: s.current, move: played } };
}
function missed(s, played = null) {
  const next = Rules.fail(s);
  return { state: next, ev: { kind: 'miss', who: s.current, played, right: s.seq[s.pos] ?? null, out: Rules.player(next, s.current).lives < 1 } };
}
function floorDone(s, pid, { ok, ms }) {
  const next = Rules.floorResult(s, pid, ok === true && Number.isFinite(ms) && ms > 0, ms);
  if (next === s) return null;
  if (next.phase !== 'floor') return { state: next, ev: { kind: 'floorEnd' } };
  // La piste a une seule échéance pour tous : un résultat ne la repousse pas.
  return { state: next, tell: { t: 'done', left: next.floor.queue.length - next.floor.results.length }, keepTimer: true };
}
function closeFloor(s) {
  const missing = s.floor.queue.filter((id) => !s.floor.results.some((r) => r.id === id));
  return { state: missing.reduce((acc, id) => Rules.floorResult(acc, id, false, null), s), ev: { kind: 'floorEnd' } };
}
