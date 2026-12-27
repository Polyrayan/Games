// « À point ! » : retirer sa merguez juste avant qu'elle ne brûle. Chaque téléphone mesure son propre
// temps, donc une connexion lente ne pénalise personne ; l'arbitre compte les points.
export const LEVELS = {
  1: { icon: '☀️', name: 'Plein soleil', rule: 'Tu vois les secondes. Retire ta merguez juste avant 0 !' },
  2: { icon: '💨', name: 'La fumée', rule: 'Au bout de 2 secondes, tu ne vois plus rien. Compte dans ta tête !' },
  3: { icon: '🌬️', name: 'Le coup de vent', rule: 'De la fumée, et quand le vent souffle, ça cuit 2 fois plus vite !' },
  4: { icon: '🌙', name: 'Nuit noire', rule: 'Points doubles ! Sitôt ta merguez retirée, embête les autres.' },
};
export const ROUNDS = [1, 2, 2, 3, 3, 4]; // niveau de chaque manche
export const PRANKS = { poule: '🐔', fumee: '💨', cri: '📢' };
export const PRANKS_EACH = 3;
export const LATE_MS = 3000; // sans chiffres, on peut croire qu'il reste du temps
const MIN_S = 5, MAX_S = 20, NETWORK_MS = 2000, BEAT_MS = 1300;
const FULL = 1000, HALF_MS = 1500, BONUS = 300; // à 1,5 s du bord, la moitié des points

// Rythme de la révélation, partagé avec l'écran.
export const REVEAL = { intro: 1300, burnt: 1500, read: 3200, ranking: 4500 };
export const revealStep = (count) => Math.min(800, 6000 / count);
const revealMs = (count) => REVEAL.intro + count * revealStep(count) + REVEAL.burnt + REVEAL.read + REVEAL.ranking;
const readyMs = (round) => (round === 0 ? 8000 : 5000);

export const levelOf = (s) => ROUNDS[s.round];
export const ranking = (players) => [...players].sort((a, b) => b.total - a.total);
// Plus on est près, plus ça rapporte ; mais toute merguez sauvée vaut quelque chose.
export const pointsFor = (left) => (left > 0 ? Math.round((FULL * HALF_MS) / (HALF_MS + left - 1)) : 0);
// Niveau 3 : pendant la rafale, le temps de cuisson compte double.
export const gusting = (past, gust) => Boolean(gust) && past >= gust.at && past < gust.at + gust.ms;
export const cookedAt = (past, gust) => past + (gust ? Math.min(gust.ms, Math.max(0, past - gust.at)) : 0);

// Du plus proche de la perfection au plus prudent, puis les merguez brûlées.
export function score(players, stops, factor) {
  const all = players.map((p) => ({ id: p.id, left: stops[p.id] ?? null }));
  const saved = all.filter((r) => r.left > 0).sort((a, b) => a.left - b.left);
  const burnt = all.filter((r) => !(r.left > 0));
  return [
    ...saved.map((r) => {
      const best = r.left === saved[0].left;
      return { ...r, best, points: factor * (pointsFor(r.left) + (best ? BONUS : 0)) };
    }),
    ...burnt.map((r) => ({ ...r, best: false, points: 0 })),
  ];
}

const ready = (s, round, { now }) => ({ ...s, phase: 'ready', round, stops: {}, pranks: {}, results: [], until: now + readyMs(round) });
// Elle commence après la disparition des chiffres et finit avant que ça ne brûle.
export function makeGust(duration, rng) {
  const ms = Math.round(1000 + rng() * Math.min(2000, (duration - 5000) / 2));
  return { at: Math.round(2500 + rng() * (duration - 2 * ms - 3000)), ms };
}
function cook(s, { rng, now }) {
  const duration = 1000 * Math.min(MAX_S, MIN_S + Math.floor(rng() * (MAX_S - MIN_S + 1)));
  return { ...s, phase: 'cook', duration, gust: levelOf(s) === 3 ? makeGust(duration, rng) : null, until: now + duration + LATE_MS + NETWORK_MS };
}
function reveal(s, { now }) {
  const results = score(s.players, s.stops, levelOf(s) === 4 ? 2 : 1), [first] = results;
  const players = s.players.map((p) => ({ ...p, total: p.total + results.find((r) => r.id === p.id).points }));
  const record = first.best && (!s.record || first.left < s.record.left) ? { id: first.id, left: first.left } : s.record;
  return { state: { ...s, phase: 'reveal', players, results, record, until: now + revealMs(players.length) }, ev: { kind: 'reveal' } };
}

export const create = (names, ctx) =>
  ready({ players: names.map((name, id) => ({ id, name, total: 0 })), duration: 0, gust: null, record: null }, 0, ctx);
export const wait = (s, { now }) => ({ ms: s.until - now });
export function winners(s) {
  if (s.phase !== 'over') return null;
  const top = ranking(s.players)[0].total;
  return s.players.filter((p) => p.total === top).map((p) => p.id);
}
// Une cuisson interrompue ne compte pas : on la recommence.
export const revive = (s, ctx) => (s.phase === 'reveal' ? { ...s, until: ctx.now + revealMs(s.players.length) } : ready(s, s.round, ctx));

// Pendant la cuisson, on voit qui a retiré la sienne, jamais à quel moment.
export function view(s) {
  const { stops, pranks, until, ...visible } = s;
  return { ...visible, out: Object.keys(stops).map(Number) };
}
export function receive(s, pid, m, ctx) {
  if (s.phase !== 'cook') return null;
  const done = Object.hasOwn(s.stops, pid);
  if (m.t === 'stop' && !done && Number.isFinite(m.left)) {
    const left = Math.min(s.duration, Math.max(-LATE_MS, Math.ceil(m.left)));
    const next = { ...s, stops: { ...s.stops, [pid]: left } };
    const all = Object.keys(next.stops).length === s.players.length;
    // Tout le monde a fini : un temps d'arrêt, que le dernier voie sa merguez, puis la révélation.
    return { state: all ? { ...next, until: ctx.now + BEAT_MS } : next, tell: { t: 'out', who: pid }, except: pid, keepTimer: !all };
  }
  const used = s.pranks[pid] ?? 0;
  if (m.t === 'prank' && done && levelOf(s) === 4 && used < PRANKS_EACH && typeof m.kind === 'string' && Object.hasOwn(PRANKS, m.kind)) {
    return { state: { ...s, pranks: { ...s.pranks, [pid]: used + 1 } }, tell: { t: 'prank', kind: m.kind, who: pid }, except: pid, keepTimer: true };
  }
  return null;
}
export function timeout(s, ctx) {
  if (s.phase === 'ready') return { state: cook(s, ctx), ev: { kind: 'cook' } };
  if (s.phase === 'cook') return reveal(s, ctx);
  if (s.round + 1 < ROUNDS.length) return { state: ready(s, s.round + 1, ctx), ev: { kind: 'ready' } };
  return { state: { ...s, phase: 'over' }, ev: { kind: 'over' } };
}
