// « Le Cancre » sur le téléviseur : toute la classe, le professeur au tableau. On regarde, on ne joue pas.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { face, fit, ladder } from './drawing.js';
import { CLAIM_MS, JUDGE_MS, REVEAL, TOP, WRITE_MS, still, winners } from './referee.js';
import { TEACHER, confetti, pupil } from './tv-drawing.js';
import { leaders, verdict } from './verdict.js';

const { el } = UI;
const LETTER_MS = 65, HURRY_S = 5, ONE_ROW = 6;
const ROOM = `<div class="salle"><div class="horloge" hidden><b></b></div><p class="affiche"></p>
<section class="ardoise" aria-live="polite"></section><div class="prof">${TEACHER}</div><div class="rangs"></div></div>`;

export function mountTv({ root }) {
  const timeline = UI.createTimeline();
  root.classList.add('tele');
  root.innerHTML = ROOM;
  const [room, clock, digits, poster, board, teacher, rows] =
    ['.salle', '.horloge', '.horloge b', '.affiche', '.ardoise', '.prof', '.rangs'].map((s) => root.querySelector(s));
  let game = null, seats = [], names = '', ticking = null, ready = new Set(), writing = new Set();

  function quiet() { clearInterval(ticking); clock.hidden = true; }
  function countdown(ms) {
    if (!game.left) return;
    const end = Date.now() + game.left;
    let shown = null;
    const tick = () => {
      const left = Math.max(0, end - Date.now()), s = Math.ceil(left / 1000);
      if (s === shown) return;
      shown = s; digits.textContent = s;
      clock.style.setProperty('--reste', left / ms);
      clock.classList.toggle('presse', s <= HURRY_S);
      if (s > 0 && s <= HURRY_S) Sound.play('presse');
      if (!left) clearInterval(ticking);
    };
    clock.hidden = false;
    tick();
    ticking = setInterval(tick, 100);
  }

  // --- Les élèves ---
  function seatClass() {
    const all = game.players.map((p) => p.name).join('\n');
    if (all === names) return;
    names = all;
    seats = game.players.map(pupil);
    const back = seats.length > ONE_ROW ? Math.floor(seats.length / 2) : 0;
    const row = (list) => { const r = el('div', '', { className: 'rang' }); r.append(...list.map((s) => s.seat)); return r; };
    rows.replaceChildren(...(back ? [row(seats.slice(0, back))] : []), row(seats.slice(back)));
    rows.classList.toggle('deux', back > 0);
  }
  const dunce = (p) => (p.step === 0 ? ['ane'] : []);
  const settle = (tags = [], label = '') => game.players.forEach((p) => seats[p.id].set([...dunce(p), ...tags], label));
  function drawStates() {
    const done = game.phase === 'write' ? 'Prêt !' : game.claim ? 'A voté' : 'D’accord';
    game.players.forEach((p) => {
      const busy = game.phase === 'write' && !ready.has(p.id);
      const [tag, label] = ready.has(p.id) ? ['pret', done] : busy && writing.has(p.id) ? ['ecrit', 'Écrit…'] : busy ? ['pense', 'Réfléchit'] : ['', ''];
      seats[p.id].set([...dunce(p), tag], label);
    });
  }
  function watch(ids) { ready = new Set(ids); drawStates(); }

  // --- Le professeur ---
  function park(mood = '') { teacher.className = 'prof ' + mood; teacher.style.left = ''; }
  // Il écrit lettre à lettre et avance avec sa craie.
  async function chalk(node, text, live) {
    // Un mot ne se coupe pas : chaque mot est un bloc de lettres.
    const words = text.split(' ').map((word) => {
      const block = el('span', '', { className: 'bloc' });
      block.append(...[...word].map((c) => el('span', c, { className: 'lettre' })));
      return block;
    });
    node.setAttribute('aria-label', text);
    node.append(...words.flatMap((w, i) => (i ? [' ', w] : [w])));
    teacher.className = 'prof ecrit';
    for (const letter of node.querySelectorAll('.lettre')) {
      if (!live()) return;
      const at = letter.getBoundingClientRect();
      teacher.style.left = `${at.right + at.width / 2 - room.getBoundingClientRect().left}px`;
      letter.classList.add('visible');
      if (Math.random() < 0.3) Sound.play('trait');
      await UI.wait(LETTER_MS);
    }
    if (live()) park('attend');
  }

  // --- Le tableau ---
  const heading = (text, written = false) => fit(el('h2', text, { className: written ? 'ecrit' : '' }), written ? text : '');
  const line = (text) => el('p', text, { className: 'ligne' });
  const slip = ({ label }) => fit(el('b', label, { className: 'papier' }), label);

  function update({ state, ev }) {
    const live = timeline.start();
    quiet();
    game = state;
    seatClass();
    room.querySelector('.confettis')?.remove();
    root.dataset.scene = game.phase;
    poster.textContent = game.phase === 'ready' || game.phase === 'over' ? '' : `Question ${game.round + 1}`;
    writing = new Set(game.writing);
    board.replaceChildren(); park();
    ({ ready: welcome, write: () => write(live, ev), judge: () => (game.claim ? vote(ev) : judge(ev)), reveal: () => reveal(live, ev), over })[game.phase]();
  }
  function welcome() {
    Sound.play('sonnerie');
    settle(['entre']);
    const rules = el('ul', '', { className: 'consignes' });
    rules.append(...[['+1', 'Réponse majoritaire : une marche de plus'], ['↓', 'Minoritaire : retour au dernier palier'], ['=', 'Égalité : personne ne monte']]
      .map(([sign, text]) => { const item = el('li', text); item.prepend(el('b', sign)); return item; }));
    board.append(heading('Le Cancre', true), line('Ne répondez pas juste. Répondez comme les autres.'), rules);
  }
  function write(live, ev) {
    watch(game.placed);
    countdown(WRITE_MS);
    const question = el('h2', '', { className: 'ecrit question' });
    board.append(question);
    if (ev) { chalk(question, game.question, live); return; }
    question.textContent = game.question; park('attend');
  }
  function judge(ev) {
    watch(game.oks);
    countdown(JUDGE_MS);
    if (ev) Sound.play(ev.kind === 'merged' ? 'monte' : ev.kind === 'refused' ? 'tombe' : 'papier');
    const news = { refused: 'Refusé : ce n’est pas la même réponse.', merged: 'Accepté : les réponses sont réunies !' }[ev?.kind];
    const slips = el('div', '', { className: 'reponses' });
    slips.append(...game.groups.map(slip));
    board.append(heading(game.question), line(news ?? 'Deux réponses pareilles ? Touchez-les sur votre téléphone.'), slips);
  }
  function vote(ev) {
    watch(game.claim.voted);
    countdown(CLAIM_MS);
    if (ev) Sound.play('sonnerie');
    const pair = el('div', '', { className: 'duel' }), find = (id) => game.groups.find((g) => g.id === id);
    pair.append(slip(find(game.claim.a)), el('span', '= ?'), slip(find(game.claim.b)));
    board.append(heading('C’est la même chose ?'), line(`${game.players[game.claim.by].name} demande de les compter ensemble. Votez !`), pair);
  }

  // --- La révélation ---
  async function reveal(live, ev) {
    const before = game.players.map((p) => ({ ...p, step: game.moves[p.id].from }));
    before.forEach((p) => seats[p.id].set(dunce(p)));
    if (!ev) { conclude(); if (!still(game)) climb()(game.moves.map((m) => m.to)); return; }
    park('montre');
    const rowsOf = new Map(game.groups.map((g) => [g.id, tally(g)]));
    const list = el('ul', '', { className: 'decompte' + (rowsOf.size > 4 ? ' double' : '') + (rowsOf.size > 8 ? ' serre' : '') });
    list.append(...[...rowsOf.values()].map((r) => r.row));
    board.append(heading(game.question), list);
    Sound.play('tambour');
    await UI.wait(REVEAL.intro);
    for (const v of game.voices) {
      if (!live()) return;
      seats[v.pid].hop();
      Sound.play('voix' + rowsOf.get(v.g).add(v.pid));
      await UI.wait(v.ms);
    }
    if (!live()) return;
    const first = new Set(leaders(game).map((g) => g.id));
    rowsOf.forEach((r, id) => r.row.classList.add(!first.has(id) ? 'perdu' : game.best === null ? 'egal' : 'gagne'));
    // Pour annoncer le résultat, il ne reste au tableau que les réponses en tête.
    list.replaceChildren(...[...rowsOf].filter(([id]) => first.has(id)).map(([, r]) => r.row));
    list.classList.toggle('double', first.size > 4); list.classList.toggle('serre', first.size > 8);
    conclude(list);
    Sound.play(game.best === null ? 'boo' : 'yeah');
    if (still(game)) return;
    await UI.wait(REVEAL.verdict);
    if (!live()) return;
    const place = climb(), far = (m) => Math.abs(m.to - m.from), beats = Math.max(...game.moves.map(far));
    for (let n = 0; n <= beats; n++) {
      if (!live()) return;
      place(game.moves.map((m) => m.from + Math.sign(m.to - m.from) * Math.min(n, far(m))));
      if (n) Sound.play(n === 1 && game.best !== null ? 'monte' : 'tombe');
      await UI.wait(REVEAL.step);
    }
  }
  function tally(g) {
    const row = el('li', ''), score = el('b', '0'), voters = el('div', '', { className: 'votants' });
    let count = 0;
    row.append(score, fit(el('span', g.label, { className: 'mot' }), g.label), voters);
    return { row, add: (pid) => {
      voters.append(face(pid));
      score.textContent = ++count;
      row.style.setProperty('--part', count / game.players.length);
      row.classList.toggle('bond', count % 2 === 1); row.classList.toggle('bond2', count % 2 === 0);
      return count;
    } };
  }
  // La classe se retourne : les gagnants sautent de joie, les autres font la moue.
  function conclude(list) {
    const said = verdict(game, null);
    board.replaceChildren(heading(said.title, said.written), line([said.detail, said.fate].filter(Boolean).join(' ')), ...(list ? [list] : []));
    game.players.forEach((p) => {
      const { from, to } = game.moves[p.id], calm = still(game) || (game.best === null && to === from && leaders(game).some((g) => g.members.includes(p.id)));
      seats[p.id].set(['face', to > from ? 'gagne' : calm ? '' : 'perdu', ...dunce(p)]);
    });
    if (game.best !== null) { park('bravo'); room.append(confetti()); } else park('attend');
  }
  function climb() {
    const { root: scene, place } = ladder(game.players, null);
    board.replaceChildren(scene);
    return place;
  }

  // --- La fin ---
  function over() {
    const best = winners(game);
    Sound.play('yeah');
    game.players.forEach((p) => seats[p.id].set(['face', best.includes(p.id) ? 'gagne' : 'perdu', ...dunce(p)]));
    park('bravo'); room.append(confetti());
    const notes = el('ol', '', { className: 'notes' });
    notes.append(...[...game.players].sort((a, b) => b.step - a.step).map((p) => {
      const item = el('li', '');
      item.append(face(p.id, p.step === 0), el('span', p.name), el('b', `${p.step}/${TOP}`));
      return item;
    }));
    const champions = best.map((id) => game.players[id].name).join(', ');
    board.append(heading(best.length > 3 ? 'Victoire partagée !' : `Bravo ${champions} !`, true), notes);
  }

  function tell(m) {
    if (m.t === 'writes') writing = new Set(m.on ? [...writing, m.who] : [...writing].filter((id) => id !== m.who));
    else if (['answer', 'vote', 'ok'].includes(m.t) && !ready.has(m.who)) { ready = new Set([...ready, m.who]); Sound.play('recu'); }
    else return;
    drawStates();
  }
  return { update, tell, stop: () => { timeline.cut(); quiet(); } };
}
