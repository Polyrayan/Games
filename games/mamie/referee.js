// « Chut, Mamie dort ! » : chacun son tour, faire un bruit plus fort que le précédent sans réveiller Mamie.
// Chaque téléphone mesure son propre bruit, de 0 à 100 ; l'arbitre seul sait à partir de combien elle se réveille.
export const ROUNDS = 5, FLOOR = 10, SAFE = 40, SHY_COST = 20;
export const NOISES = [
  ['🐄', 'une vache'], ['🐱', 'un chat amoureux'], ['👻', 'un fantôme'], ['🎤', 'un chanteur d’opéra'], ['🤧', 'un éternuement'],
  ['🚒', 'une sirène de pompiers'], ['🐓', 'un coq'], ['🧙', 'un rire de sorcière'], ['🐺', 'un loup'], ['🏍️', 'une mobylette'],
  ['🦆', 'un canard vexé'], ['👶', 'un bébé qui pleure'],
];
const DEEPEST = 90; // le réveil est tiré entre SAFE et DEEPEST
const MS = { mic: 45000, round: 5000, turn: 20000, verdict: 5000, end: 8500 };
const AWAY_MS = 4000;

export const ranking = (players) => [...players].sort((a, b) => b.total - a.total);
export const roundOver = (s) => s.last !== null && (s.last.result === 'wake' || s.last.result === 'calm');

const phaseMs = (s) => MS[s.phase === 'verdict' && roundOver(s) ? 'end' : s.phase];
const enter = (s, phase, { now }) => { const next = { ...s, phase }; return { ...next, until: now + phaseMs(next) }; };
function shuffle(list, rng) {
  return list.map((value) => ({ value, key: rng() })).sort((a, b) => a.key - b.key).map((x) => x.value);
}
function round(s, number, who, ctx) {
  const wakeAt = SAFE + Math.floor(ctx.rng() * (DEEPEST - SAFE + 1));
  const players = s.players.map((p) => ({ ...p, pot: 0 }));
  return enter({ ...s, players, round: number, who, wakeAt, bar: FLOOR, shy: 0, last: null }, 'round', ctx);
}

export function create(names, ctx) {
  const noises = shuffle(NOISES.map((_, i) => i), ctx.rng).slice(0, ROUNDS);
  const players = names.map((name, id) => ({ id, name, total: 0, pot: 0, woke: 0 }));
  return enter({ players, noises, ready: [], round: 0, who: 0, wakeAt: null, bar: FLOOR, shy: 0, last: null }, 'mic', ctx);
}
export function wait(s, { now }) {
  const ms = s.until - now;
  return s.phase === 'turn' ? { ms, who: s.who, awayMs: Math.min(ms, AWAY_MS) } : { ms };
}
export function winners(s) {
  if (s.phase !== 'over') return null;
  const top = ranking(s.players)[0].total;
  return s.players.filter((p) => p.total === top).map((p) => p.id);
}
export const revive = (s, ctx) => enter(s, s.phase, ctx);

// Le seuil n'est montré qu'une fois la manche finie.
export function view(s) {
  const { wakeAt, until, ...visible } = s;
  return roundOver(s) ? { ...visible, wakeAt } : visible;
}

function judge(s, level) {
  if (level >= s.wakeAt) return 'wake';
  if (level > s.bar) return 'ok';
  return s.shy + 1 >= s.players.length ? 'calm' : 'shy'; // plus personne n'ose : Mamie a gagné sa nuit
}
function newPot(pot, result, level) {
  if (result === 'wake') return 0;
  return result === 'ok' ? pot + level : Math.max(0, pot - SHY_COST);
}
function noise(s, level, ctx) {
  const result = judge(s, level), ends = result === 'wake' || result === 'calm';
  const players = s.players.map((p) => {
    const mine = p.id === s.who;
    const pot = mine ? newPot(p.pot, result, level) : p.pot;
    return { ...p, pot, total: p.total + (ends ? pot : 0), woke: p.woke + (mine && result === 'wake' ? 1 : 0) };
  });
  const last = { who: s.who, level, result, bar: s.bar, change: players[s.who].pot - s.players[s.who].pot };
  const next = { ...s, players, last, bar: result === 'ok' ? level : s.bar, shy: result === 'ok' ? 0 : s.shy + 1 };
  return { state: enter(next, 'verdict', ctx), ev: { kind: 'noise' } };
}

export function receive(s, pid, m, ctx) {
  if (s.phase === 'mic' && m.t === 'ready' && !s.ready.includes(pid)) {
    const ready = [...s.ready, pid];
    if (ready.length === s.players.length) return { state: firstRound({ ...s, ready }, ctx), ev: { kind: 'round' } };
    return { state: { ...s, ready }, tell: { t: 'ready', who: pid }, except: pid, keepTimer: true };
  }
  if (s.phase === 'turn' && m.t === 'noise' && pid === s.who && Number.isFinite(m.level)) {
    return noise(s, Math.round(Math.min(100, Math.max(0, m.level))), ctx);
  }
  return null;
}
const firstRound = (s, ctx) => round(s, 0, Math.floor(ctx.rng() * s.players.length), ctx);

export function timeout(s, ctx) {
  if (s.phase === 'mic') return { state: firstRound(s, ctx), ev: { kind: 'round' } };
  if (s.phase === 'round') return { state: enter(s, 'turn', ctx), ev: { kind: 'turn' } };
  if (s.phase === 'turn') return noise(s, 0, ctx); // pas un bruit : trop timide
  const who = (s.who + 1) % s.players.length;
  if (!roundOver(s)) return { state: enter({ ...s, who, last: null }, 'turn', ctx), ev: { kind: 'turn' } };
  if (s.round + 1 < ROUNDS) return { state: round(s, s.round + 1, who, ctx), ev: { kind: 'round' } };
  return { state: { ...s, phase: 'over' }, ev: { kind: 'over' } };
}
