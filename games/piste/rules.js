// Règles du jeu, sans affichage ni son. Chaque fonction renvoie un nouvel état.
const MOVES = ['left', 'down', 'up', 'right', 'clap', 'stomp', 'spin', 'hands'];
const START_LIVES = 2;
const FLOOR = { minLength: 4, minTurns: 3, chance: 0.3 };

const shuffle = (list, rng) =>
  list.map((v) => [rng(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

const player = (s, id) => s.players.find((p) => p.id === id);
const alive = (s) => s.players.filter((p) => p.lives > 0);

function create(names, rng = Math.random) {
  const clean = names.map((n) => String(n).trim()).filter(Boolean);
  if (clean.length < 2) throw new Error('Il faut au moins 2 joueurs.');
  const players = shuffle(clean.map((name, id) => ({ id, name, lives: START_LIVES })), rng);
  return {
    players, current: players[0].id, resume: null, seq: [], pos: 0,
    phase: 'turn', turnsSinceFloor: 0, floor: null, chooser: null, winner: null, last: null,
  };
}

function nextAlive(s, id) {
  const n = s.players.length;
  const from = s.players.findIndex((p) => p.id === id);
  for (let i = 1; i <= n; i++) {
    const p = s.players[(from + i) % n];
    if (p.lives > 0) return p.id;
  }
  return id;
}

const loseLife = (s, ids) => ({
  ...s,
  players: s.players.map((p) => (ids.includes(p.id) ? { ...p, lives: p.lives - 1 } : p)),
});

function finishIfWon(s) {
  const left = alive(s);
  return left.length === 1 ? { ...s, phase: 'over', winner: left[0].id } : s;
}

function endTurn(s) {
  const resume = s.resume !== null && player(s, s.resume).lives > 0 ? s.resume : null;
  return finishIfWon({
    ...s, current: resume ?? nextAlive(s, s.current), resume: null, pos: 0,
    turnsSinceFloor: s.turnsSinceFloor + 1,
  });
}

function maybeFloor(s, rng) {
  const ready = s.seq.length >= FLOOR.minLength && s.turnsSinceFloor >= FLOOR.minTurns;
  return ready && rng() < FLOOR.chance ? startFloor(s) : s;
}

function startFloor(s) {
  const queue = alive(s).map((p) => p.id);
  return { ...s, phase: 'floor', pos: 0, turnsSinceFloor: 0, floor: { queue, results: [] } };
}

// Le joueur qui a le téléphone en main.
const active = (s) => (s.phase === 'floor' ? s.floor.queue[s.floor.results.length] : s.current);

function press(s, move, ms = 0, rng = Math.random) {
  if (!MOVES.includes(move)) throw new Error('Mouvement inconnu : ' + move);
  if (s.phase === 'floor') return pressFloor(s, move, ms);
  if (s.phase !== 'turn') return s;
  if (s.pos === s.seq.length) {
    const added = endTurn({ ...s, seq: [...s.seq, move] });
    return { ...maybeFloor(added, rng), last: 'added' };
  }
  return move === s.seq[s.pos] ? { ...s, pos: s.pos + 1, last: 'hit' } : fail(s);
}

// Erreur ou temps écoulé.
function fail(s) {
  if (s.phase === 'floor') return recordFloor(s, false, null);
  if (s.phase !== 'turn') return s;
  const hurt = loseLife(s, [s.current]);
  // La partie est finie : on garde la chorégraphie entière pour le gage.
  const keep = alive(hurt).length === 1 ? s.seq.length : Math.ceil(s.seq.length / 2);
  const seq = s.seq.slice(0, keep);
  return { ...endTurn({ ...hurt, seq }), last: 'miss' };
}

function pressFloor(s, move, ms) {
  if (move !== s.seq[s.pos]) return recordFloor(s, false, null);
  const pos = s.pos + 1;
  return pos === s.seq.length ? recordFloor(s, true, ms) : { ...s, pos, last: 'hit' };
}

// Piste jouée par tous en même temps : chacun rend son résultat, dans n'importe quel ordre.
function floorResult(s, id, ok, ms) {
  const expected = s.phase === 'floor' && s.floor.queue.includes(id) && !s.floor.results.some((r) => r.id === id);
  return expected ? recordFloor(s, ok, ok ? ms : null, id) : s;
}

function recordFloor(s, ok, ms, id = active(s)) {
  const results = [...s.floor.results, { id, ok, ms }];
  const next = { ...s, pos: 0, floor: { ...s.floor, results }, last: ok ? 'floorOk' : 'floorMiss' };
  return results.length === s.floor.queue.length ? resolveFloor(next) : next;
}

function resolveFloor(s) {
  const good = s.floor.results.filter((r) => r.ok);
  if (!good.length) return { ...s, phase: 'turn' }; // tout le monde s'est trompé : personne ne perd
  const hurt = loseLife(s, s.floor.results.filter((r) => !r.ok).map((r) => r.id));
  const best = good.reduce((a, b) => (b.ms < a.ms ? b : a));
  const current = player(hurt, s.current).lives > 0 ? s.current : nextAlive(hurt, s.current);
  return finishIfWon({ ...hurt, current, phase: 'choose', chooser: best.id });
}

// Le plus rapide désigne qui joue tout de suite, puis l'ordre normal reprend.
function choose(s, id) {
  const target = player(s, id);
  if (s.phase !== 'choose' || !target || target.lives < 1 || id === s.chooser) return s;
  return {
    ...s, phase: 'turn', chooser: null, pos: 0,
    current: id, resume: id === s.current ? null : s.current,
  };
}

export { MOVES, START_LIVES, create, press, fail, choose, startFloor, floorResult, active, player, alive };
