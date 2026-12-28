// « Plein le sac ! » : chacun cache des briques dans son sac, les autres parient sur le nombre.
// Deviner est la seule façon de construire sa maison, à part la prime du sac resté mystérieux.
export const BONUS = 2; // personne n'a le chiffre exact : pour le porteur du sac
export const DUELS_MAX = 3; // ensuite, victoire partagée : une partie doit finir
export const FILL_MS = 10000, BET_MS = 15000;
const READY_MS = 9000, DUEL_MS = 5000, NETWORK_MS = 1500, BEAT_MS = 700;

// Rythme de la révélation, partagé avec l'écran. Un faux arrêt dure autant que le vrai.
export const REVEAL = { intro: 1500, brick: 480, hold: 1500, result: 5500 };
const revealMs = (s) => REVEAL.intro + s.found * REVEAL.brick + (s.pause ? 2 : 1) * REVEAL.hold + REVEAL.result;

export const sackMax = (count) => (count <= 6 ? 6 : 12);
export const roundsFor = (count) => (count <= 6 ? 5 : 3);

// Le tapis : à chance égale, gain égal.
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
export function betsFor(max) {
  const all = range(1, max), third = max / 3;
  const slices = (kind, letter, size, gain) => range(1, max / size).map((i) => {
    const nums = range((i - 1) * size + 1, i * size);
    return { id: letter + i, kind, label: size === 1 ? String(i) : `${nums[0]}-${nums.at(-1)}`, gain, nums };
  });
  return [
    { id: 'pair', kind: 'parity', label: 'Pair', gain: 1, nums: all.filter((n) => n % 2 === 0) },
    { id: 'impair', kind: 'parity', label: 'Impair', gain: 1, nums: all.filter((n) => n % 2) },
    ...slices('third', 't', third, 2),
    ...(max === 12 ? slices('duo', 'd', 2, 4) : []), // avec 6 briques, la tranche est déjà un duo
    ...slices('exact', 'n', 1, max === 12 ? 8 : 4),
  ];
}
// Au départage, seul le chiffre exact compte.
export const allowedBets = (s) => betsFor(s.max).filter((b) => !s.duel || b.kind === 'exact');
export const ranking = (players) => [...players].sort((a, b) => b.bricks - a.bricks);

const carriers = (s) => s.tied ?? s.players.map((p) => p.id);
function phaseMs(s) {
  if (s.phase === 'ready') return s.duel ? DUEL_MS : READY_MS;
  if (s.phase === 'fill') return FILL_MS + NETWORK_MS;
  return s.phase === 'bet' ? BET_MS + NETWORK_MS : revealMs(s);
}
const enter = (s, { now }) => ({ ...s, until: now + phaseMs(s) });
const step = (s, ctx) => ({ state: enter(s, ctx), ev: { kind: s.phase } });
const cleared = { bets: {}, gains: {}, found: null, pause: null };

const fill = (s, ctx) => step({ ...s, ...cleared, phase: 'fill', sacks: {}, queue: [], who: null }, ctx);
const betOn = (s, queue, ctx) => step({ ...s, ...cleared, phase: 'bet', who: queue[0], queue: queue.slice(1) }, ctx);

function closeSacks(s, ctx) {
  const ids = carriers(s), from = s.duel ? 0 : s.round % ids.length; // le premier à passer change à chaque manche
  const sacks = Object.fromEntries(ids.map((id) => [id, s.sacks[id] || 1 + Math.floor(ctx.rng() * s.max)]));
  return betOn({ ...s, sacks }, [...ids.slice(from), ...ids.slice(0, from)], ctx);
}
function reveal(s, ctx) {
  const found = s.sacks[s.who], table = betsFor(s.max);
  const right = Object.entries(s.bets).map(([id, bet]) => ({ ...table.find((b) => b.id === bet), id: Number(id) }))
    .filter((b) => b.nums.includes(found)).map(({ id, kind, gain }) => ({ id, kind, gain }));
  const exact = right.filter((b) => b.kind === 'exact').length;
  const gains = s.duel ? {} : Object.fromEntries([...right.map((b) => [b.id, b.gain]), ...(exact ? [] : [[s.who, BONUS]])]);
  const pause = found > 1 && ctx.rng() < 0.5 ? 1 + Math.floor(ctx.rng() * (found - 1)) : null;
  return step({
    ...s, phase: 'reveal', found, pause, gains, exact,
    hits: { ...s.hits, [s.who]: exact },
    history: s.history.map((h, id) => (id === s.who ? [...h, found] : h)),
    players: s.players.map((p) => ({ ...p, bricks: p.bricks + (gains[p.id] ?? 0) })),
  }, ctx);
}
function endRound(s, ctx) {
  if (!s.duel && s.round + 1 < s.rounds) return fill({ ...s, round: s.round + 1 }, ctx);
  const ids = carriers(s), top = Math.max(...s.players.map((p) => p.bricks)), least = Math.min(...ids.map((id) => s.hits[id]));
  const tied = ids.filter((id) => (s.duel ? s.hits[id] === least : s.players[id].bricks === top));
  if (tied.length === 1 || s.duel === DUELS_MAX) return { state: { ...s, phase: 'over', tied }, ev: { kind: 'over' } };
  return step({ ...s, ...cleared, phase: 'ready', duel: s.duel + 1, tied, sacks: {}, who: null }, ctx);
}

export const create = (names, ctx) => enter({
  ...cleared, phase: 'ready', round: 0, rounds: roundsFor(names.length), max: sackMax(names.length),
  players: names.map((name, id) => ({ id, name, bricks: 0 })), history: names.map(() => []),
  sacks: {}, queue: [], who: null, exact: 0, hits: {}, duel: 0, tied: null,
}, ctx);
export const wait = (s, { now }) => ({ ms: s.until - now });
export const winners = (s) => (s.phase === 'over' ? s.tied : null);
export const revive = enter;

// Les sacs ne quittent jamais l'arbitre, et les paris seulement à la révélation.
export function view(s, pid) {
  const { sacks, bets, until, ...visible } = s;
  return {
    ...visible, placed: Object.keys(bets).map(Number), bet: bets[pid] ?? null,
    ...(s.phase === 'fill' ? { sack: sacks[pid] ?? 0 } : {}),
    ...(s.phase === 'reveal' ? { bets } : {}),
  };
}
export function receive(s, pid, m, ctx) {
  if (s.phase === 'fill' && m.t === 'fill' && carriers(s).includes(pid) && Number.isInteger(m.n) && m.n >= 0 && m.n <= s.max) {
    return { state: { ...s, sacks: { ...s.sacks, [pid]: m.n } }, keepTimer: true }; // sans rien dire aux autres
  }
  if (s.phase === 'bet' && m.t === 'bet' && pid !== s.who && !Object.hasOwn(s.bets, pid) && allowedBets(s).some((b) => b.id === m.id)) {
    const bets = { ...s.bets, [pid]: m.id }, all = Object.keys(bets).length === s.players.length - 1;
    return { state: { ...s, bets, until: all ? ctx.now + BEAT_MS : s.until }, tell: { t: 'bet', who: pid }, except: pid, keepTimer: !all };
  }
  return null;
}
export function timeout(s, ctx) {
  if (s.phase === 'ready') return fill(s, ctx);
  if (s.phase === 'fill') return closeSacks(s, ctx);
  if (s.phase === 'bet') return reveal(s, ctx);
  return s.queue.length ? betOn(s, s.queue, ctx) : endRound(s, ctx);
}
