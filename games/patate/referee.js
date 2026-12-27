// « La patate chaude » : on refile la patate avant qu'elle n'explose. Personne ne sait quand.
const LIVES = 2, FUSE_MIN_MS = 9000, FUSE_MAX_MS = 22000, PAUSE_MS = 4500;

export const alive = (s) => s.players.filter((p) => p.lives > 0);
// On ne la rend pas à celui qui vient de la donner, sauf en duel.
export const canGive = (s, to) => to !== s.holder && (to !== s.from || alive(s).length === 2) && alive(s).some((p) => p.id === to);

const light = (s, { rng, now }) => ({ ...s, boomAt: now + FUSE_MIN_MS + rng() * (FUSE_MAX_MS - FUSE_MIN_MS) });
function round(s, ctx) {
  const left = alive(s);
  return light({ ...s, phase: 'hot', from: null, holder: left[Math.floor(ctx.rng() * left.length)].id }, ctx);
}

export const create = (names, ctx) =>
  round({ players: names.map((name, id) => ({ id, name, lives: LIVES })), winner: null, nextAt: 0 }, ctx);
export const winners = (s) => (s.phase === 'over' ? [s.winner] : null);
export const wait = (s, { now }) => ({ ms: (s.phase === 'hot' ? s.boomAt : s.nextAt) - now });
export const revive = (s, ctx) => (s.phase === 'hot' ? light(s, ctx) : { ...s, nextAt: ctx.now + PAUSE_MS });

// Les téléphones ne reçoivent jamais l'heure de l'explosion.
export function view(s) {
  const { boomAt, nextAt, ...visible } = s;
  return visible;
}
export function receive(s, pid, m) {
  if (s.phase !== 'hot' || s.holder !== pid || m.t !== 'pass' || !canGive(s, m.to)) return null;
  return { state: { ...s, holder: m.to, from: pid }, ev: { kind: 'pass', from: pid, to: m.to } };
}
export function timeout(s, ctx) {
  if (s.phase === 'boom') return { state: round(s, ctx), ev: { kind: 'round' } };
  const players = s.players.map((p) => (p.id === s.holder ? { ...p, lives: p.lives - 1 } : p));
  const left = players.filter((p) => p.lives > 0);
  const end = left.length === 1 ? { phase: 'over', winner: left[0].id } : { phase: 'boom', nextAt: ctx.now + PAUSE_MS };
  return { state: { ...s, players, ...end }, ev: { kind: 'boom', who: s.holder } };
}
