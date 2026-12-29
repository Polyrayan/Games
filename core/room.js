// L'arbitre commun : tourne sur le téléphone de l'hôte. Il garde l'équipe et les trophées d'un jeu
// à l'autre, et confie les règles au jeu en cours. Il ne connaît ni le réseau, ni l'écran, ni aucun jeu.
// Ce qu'un jeu doit fournir est décrit dans games/README.md.
const MAX = 12, NAME_MAX = 12, SCREENS_MAX = 4;
const RESUME_MS = 60000, FROZEN_MS = 2000, STALE_MS = 10 * 60000;

export function createRoom({
  send, games, rng = Math.random, setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now, saved = null, onChange = () => {},
  memory = {}, onMemory = () => {}, // ce que chaque jeu retient d'une partie à l'autre
}) {
  let seats = saved ? saved.seats.map((s) => ({ ...s, conn: null })) : []; // { token, name, conn, pid, wins }
  let screens = []; // connexions des télés : elles regardent, sans prendre de place dans l'équipe
  let play = saved ? restore(saved) : null; // { id, state, over }
  let turn = saved ? saved.turn + 1 : 0; // numéro d'étape : écarte les messages en retard
  let timer = null, due = Infinity;
  const graceEnd = saved ? now() + RESUME_MS : 0; // après un rechargement, le temps que chacun revienne
  if (!play) seats = seats.map((s) => ({ ...s, pid: null }));

  // Le lendemain, on retrouve l'équipe et ses trophées, pas une manche oubliée.
  function restore(s) {
    return s.play && Object.hasOwn(games, s.play.id) && now() - s.at < STALE_MS ? s.play : null;
  }

  const rules = () => games[play.id];
  const context = () => ({ rng, now: now() });
  const seatOf = (conn) => seats.find((s) => s.conn === conn);
  const patchSeat = (token, patch) => { seats = seats.map((s) => (s.token === token ? { ...s, ...patch } : s)); };
  const online = () => seats.filter((s) => s.conn !== null);

  // --- Diffusion ---
  function sync(ev = null) {
    const team = seats.map((s) => ({ name: s.name, on: s.conn !== null, pid: s.pid, wins: s.wins }));
    const show = (conn, pid) => send(conn, {
      t: 'sync', turn, ev, team, you: pid,
      play: play && { ...play, state: rules().view ? rules().view(play.state, pid, context()) : play.state },
    });
    online().forEach((s) => show(s.conn, s.pid));
    screens.forEach((conn) => show(conn, null));
    onChange({ seats: seats.map(({ token, name, pid, wins }) => ({ token, name, pid, wins })), play, turn, at: now() });
  }
  function step(state, ev) {
    const winners = rules().winners(state);
    if (winners) seats = seats.map((s) => (winners.includes(s.pid) ? { ...s, wins: s.wins + 1 } : s));
    play = { ...play, state, over: Boolean(winners) };
    turn++;
    if (rules().remember) {
      memory = { ...memory, [play.id]: rules().remember(state, memory[play.id] ?? null) };
      onMemory(memory);
    }
    sync(ev); arm();
  }
  // Réponse d'un jeu : avec « ev », nouvelle étape pour tous ; sans, simple mise à jour discrète.
  function apply(outcome) {
    if (!outcome) return;
    if (outcome.ev) { step(outcome.state, outcome.ev); return; }
    play = { ...play, state: outcome.state };
    if (outcome.tell) {
      const told = online().filter((s) => s.pid === null || s.pid !== outcome.except).map((s) => s.conn);
      [...told, ...screens].forEach((conn) => send(conn, { t: 'tell', turn, m: outcome.tell }));
    }
    if (!outcome.keepTimer) arm();
  }

  // --- Minuterie : personne ne doit pouvoir bloquer la partie ---
  const waiting = () => (play && !play.over ? rules().wait(play.state, context()) : null);
  function arm() {
    clearTimer(timer);
    due = Infinity;
    const w = waiting();
    if (!w) return;
    const seat = w.who === undefined ? null : seats.find((s) => s.pid === w.who);
    const ms = seat && seat.conn === null ? w.awayMs ?? w.ms : w.ms;
    const missing = seats.some((s) => s.pid !== null && s.conn === null);
    const delay = Math.max(0, ms, missing ? graceEnd - now() : 0);
    due = now() + delay;
    timer = setTimer(() => (frozen() ? thaw() : apply(rules().timeout(play.state, context()))), delay);
  }
  // Échéance très dépassée : le téléphone hôte dormait, personne n'est fautif.
  const frozen = () => now() - due > FROZEN_MS;
  function thaw() {
    if (rules().revive) {
      play = { ...play, state: rules().revive(play.state, context()) };
      turn++; sync(); // les écrans doivent suivre l'état recalculé
    }
    arm();
  }
  const wake = () => { if (frozen()) thaw(); else arm(); };
  function presence(pid) {
    const w = waiting();
    if (w && pid !== null && w.who === pid) arm();
  }

  // --- Choix du jeu (hôte) ---
  function start(id) {
    if (!Object.hasOwn(games, id) || (play && !play.over)) return;
    const playing = online().slice(0, MAX);
    if (playing.length < 2) return;
    seats = seats.map((s) => { const i = playing.indexOf(s); return { ...s, pid: i < 0 ? null : i }; });
    play = { id, state: null, over: false };
    step(games[id].create(playing.map((s) => s.name), { ...context(), past: memory[id] ?? null }), { kind: 'start' });
  }
  function menu() {
    if (!play) return;
    clearTimer(timer);
    due = Infinity; play = null; turn++;
    seats = seats.map((s) => ({ ...s, pid: null }));
    sync();
  }

  // --- Équipe ---
  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
  const cleanName = (raw) => String(raw ?? '').trim().slice(0, NAME_MAX) || 'Mystère';
  function uniqueName(base, token) {
    const others = seats.filter((s) => s.token !== token);
    let name = base;
    for (let n = 2; others.some((s) => sameName(s.name, name)); n++) name = `${base.slice(0, NAME_MAX - 3)} ${n}`;
    return name;
  }
  function welcomeScreen(conn) {
    if (!screens.includes(conn)) {
      if (screens.length >= SCREENS_MAX) { send(conn, { t: 'full' }); return; }
      screens = [...screens, conn];
    }
    sync();
  }
  function hello(conn, msg) {
    if (msg.tv === true && !seatOf(conn)) { welcomeScreen(conn); return; }
    const token = String(msg.token ?? '').slice(0, 64), name = cleanName(msg.name);
    if (!token) return;
    const known = seats.find((s) => s.token === token)
      // Même prénom, autre navigateur : la personne retrouve sa place et ses trophées.
      ?? seats.find((s) => s.conn === null && sameName(s.name, name));
    if (known) {
      patchSeat(known.token, { token, conn, ...(known.pid === null ? { name: uniqueName(name, known.token) } : {}) });
    } else {
      if (seats.length >= MAX) {
        const gone = seats.find((s) => s.conn === null && s.pid === null);
        if (!gone) { send(conn, { t: 'full' }); return; }
        seats = seats.filter((s) => s !== gone);
      }
      seats = [...seats, { token, name: uniqueName(name, token), conn, pid: null, wins: 0 }];
    }
    sync();
    if (now() < graceEnd) arm(); else presence(seatOf(conn).pid);
  }
  function leave(conn) {
    screens = screens.filter((c) => c !== conn);
    const seat = seatOf(conn);
    if (!seat) return;
    patchSeat(seat.token, { conn: null });
    sync(); presence(seat.pid);
  }

  function receive(conn, msg, isHost = false) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') { hello(conn, msg); return; }
    const seat = seatOf(conn);
    if (!seat) return;
    if (msg.t === 'start') { if (isHost) start(msg.game); return; }
    if (msg.t === 'menu') { if (isHost) menu(); return; }
    if (msg.t !== 'play' || !play || play.over || msg.turn !== turn || seat.pid === null) return;
    if (msg.m && typeof msg.m === 'object') apply(rules().receive(play.state, seat.pid, msg.m, context()));
  }

  if (waiting()) thaw(); // reprise : les heures gardées dans l'état sont périmées
  return { receive, leave, wake, stop: () => clearTimer(timer) };
}
