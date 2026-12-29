// « Le Cancre » sur le téléphone de chaque joueur : la copie, la table, puis le tableau noir.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import './sounds.js';
import { ANSWER_MAX, clean } from './answers.js';
import { DUNCE, HANDS, classroom, face, fit, ladder, progress, report } from './drawing.js';
import { CLAIM_MS, JUDGE_MS, REVEAL, ROUNDS, TOP, WRITE_MS, still, winners } from './referee.js';
import { leaders, verdict } from './verdict.js';

export { mountTv } from './tv.js';

const { el } = UI;
const HURRY_S = 5;
// Le chrono est un crayon qui s'use.
const SCENE = `<div class="chrono" aria-hidden="true"><span><i></i></span><b></b></div>
<header><h2 aria-live="polite"></h2><p class="detail" aria-live="polite"></p></header><div class="scene"></div><footer></footer>`;

export function mount({ root, send, finish }) {
  const timeline = UI.createTimeline();
  root.innerHTML = SCENE;
  const [title, detail, clock, pencil, digits, stage, footer] =
    ['h2', '.detail', '.chrono', '.chrono i', '.chrono b', '.scene', 'footer'].map((s) => root.querySelector(s));
  let game = null, me = null, ticking = null, heard = new Set(), refresh = null;

  function say(text, more = '', written = false) {
    title.textContent = text; detail.textContent = more;
    title.classList.toggle('ecrit', written);
    fit(title, written ? text : '');
  }
  const note = (text, tone = '') => footer.replaceChildren(...(text ? [el('p', text, { className: 'sort ' + tone })] : []));
  const nameOf = (id) => (id === me ? 'Toi' : game.players[id].name);
  function quiet() { clearInterval(ticking); clock.hidden = true; }

  // L'arbitre donne le temps restant : juste même après une coupure ou une mise en veille.
  function countdown(ms, onEnd = () => {}) {
    if (!game.left) return;
    const end = Date.now() + game.left;
    let shown = null;
    const tick = () => {
      const left = Math.max(0, end - Date.now()), s = Math.ceil(left / 1000);
      pencil.style.transform = `translateX(${(left / ms - 1) * 100}%)`;
      if (s === shown) return;
      shown = s; digits.textContent = s;
      clock.classList.toggle('presse', s <= HURRY_S);
      if (s > 0 && s <= HURRY_S) Sound.play('presse');
      if (!left) { clearInterval(ticking); onEnd(); }
    };
    clock.hidden = false;
    tick();
    ticking = setInterval(tick, 100);
  }
  // La classe, où s'allument ceux qui ont déjà répondu, voté ou validé.
  function attendance(ids, text) {
    heard = new Set(ids);
    const box = el('section', '', { className: 'presence' }), line = el('p', ''), pupils = classroom(game.players, heard, me);
    refresh = () => {
      line.textContent = `${text} : ${heard.size} sur ${game.players.length}`;
      pupils.querySelectorAll('li').forEach((li) => li.classList.toggle('fait', heard.has(Number(li.dataset.id))));
    };
    refresh();
    box.append(pupils, line);
    return box;
  }
  function hear(pid) { heard = new Set([...heard, pid]); if (refresh) refresh(); }

  function update({ state, me: pid, ev }) {
    const live = timeline.start();
    quiet();
    game = state; me = pid; refresh = null;
    root.dataset.phase = game.phase;
    // Pendant la révélation, la nouvelle marche gâcherait la surprise.
    const step = me === null ? null : game.phase === 'reveal' ? game.moves[me].from : game.players[me].step;
    UI.$('chips').replaceChildren(el('span', game.phase === 'ready' ? 'Au tableau !' : `Question ${game.round + 1}`), ...(step === null ? [] : [progress(step)]));
    stage.replaceChildren(); footer.replaceChildren(); stage.scrollTop = 0;
    ({ ready, write: () => write(ev), judge: () => (game.claim ? vote(ev) : judge(ev)), reveal: () => reveal(live, ev), over })[game.phase]();
  }

  // --- Accueil ---
  function ready() {
    Sound.play('sonnerie');
    say('Le Cancre', 'Ne réponds pas juste. Réponds comme les autres.', true);
    const hero = el('div', '', { className: 'heros' }), rules = el('ul', '', { className: 'regles' });
    hero.innerHTML = DUNCE + HANDS;
    rules.append(...[
      ['+1', 'bien', 'Majorité', `Tu montes d’une marche. Le premier à ${TOP} gagne.`],
      ['↓', 'mal', 'Minorité', 'Tu retombes à ton dernier palier.'],
      ['=', '', 'Égalité', 'Personne ne monte, les minoritaires retombent.'],
    ].map(([sign, tone, head, text]) => {
      const item = el('li', '', { className: tone }), words = el('p', text);
      words.prepend(el('b', head));
      item.append(el('i', sign), words);
      return item;
    }));
    hero.append(rules);
    stage.append(hero);
  }

  // --- La copie ---
  function write(ev) {
    say(game.question, 'Que vont écrire les autres ?');
    if (ev) Sound.play('craie');
    const pupils = attendance(game.placed, 'Copies rendues');
    if (me === null) { stage.append(pupils); note('Tu joueras la prochaine partie.'); countdown(WRITE_MS); return; }
    let done = game.answer !== null;
    const input = el('input', '', { type: 'text', maxLength: ANSWER_MAX, autocomplete: 'off', enterKeyHint: 'done', value: game.answer ?? game.draft, placeholder: 'Écris ici…' });
    input.setAttribute('aria-label', 'Ta réponse');
    const confirm = el('button', '', { className: 'big', type: 'submit' });
    const form = el('form', '', { onsubmit: (e) => { e.preventDefault(); place(); } });
    // Le bouton suit la ligne d'écriture : le clavier du téléphone cacherait le bas de l'écran.
    form.append(input, confirm);
    const mark = () => {
      const text = clean(input.value);
      input.disabled = done;
      fit(input, input.value);
      form.classList.toggle('rendue', done && Boolean(text));
      confirm.disabled = done || !text;
      confirm.textContent = !done ? 'Rendre ma copie' : text ? 'Copie rendue' : 'Trop tard !';
    };
    input.oninput = () => { send({ t: 'draft', text: input.value }); mark(); };
    function place() {
      const text = clean(input.value);
      if (done || !text) return;
      done = true;
      send({ t: 'answer', text });
      input.blur(); UI.buzz(30); Sound.play('tampon'); hear(me); mark();
    }
    stage.append(form, pupils);
    mark();
    countdown(WRITE_MS, () => { place(); done = true; mark(); });
  }

  // --- La table : sans les nombres ni les auteurs, chacun juge sans savoir à qui ça profite ---
  function judge(ev) {
    const news = { refused: 'Refusé : ce n’est pas la même réponse.', merged: 'Accepté : les réponses sont réunies !' }[ev?.kind];
    const refused = game.refused.includes(me), blocked = me === null || refused;
    const help = me === null ? 'Ils vérifient les réponses.' : refused ? 'Plus de demande pour toi sur cette question.' : 'Deux réponses veulent dire la même chose ? Touche-les.';
    say(game.question, [news, news && !refused ? '' : help].filter(Boolean).join(' '));
    if (ev) Sound.play(ev.kind === 'merged' ? 'monte' : ev.kind === 'refused' ? 'tombe' : 'papier');
    countdown(JUDGE_MS);
    let picked = [], ok = game.oks.includes(me);
    const list = el('div', '', { className: 'reponses' });
    const confirm = UI.bigButton('', () => {
      if (picked.length === 2) { send({ t: 'claim', a: picked[0], b: picked[1] }); return; }
      ok = true; send({ t: 'ok' }); hear(me); mark();
    });
    const mark = () => {
      list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(picked.includes(Number(b.dataset.id)))));
      confirm.disabled = picked.length === 1 || (ok && !picked.length);
      confirm.textContent = picked.length === 2 ? 'C’est la même chose !' : picked.length ? 'Touche la deuxième' : ok ? 'On attend les autres…' : 'Tout est bon';
    };
    const toggle = (id) => {
      picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2);
      Sound.play('papier'); mark();
    };
    list.append(...game.groups.map((g) => {
      const slip = el('button', g.label, { disabled: blocked, className: 'papier' + (g.id === game.mine ? ' moi' : ''), onclick: () => toggle(g.id) });
      slip.dataset.id = g.id;
      if (g.id === game.mine) slip.append(el('small', 'Toi'));
      return fit(slip, g.label);
    }));
    stage.append(list, attendance(game.oks, 'D’accord'));
    if (me !== null) footer.append(confirm);
    mark();
  }
  function vote(ev) {
    const { by, a, b, voted } = game.claim;
    say('C’est la même chose ?', `${by === me ? 'Tu demandes' : `${nameOf(by)} demande`} de compter ces réponses ensemble.`);
    if (ev) { Sound.play('sonnerie'); UI.buzz([60, 40, 60]); }
    countdown(CLAIM_MS);
    const slip = (id) => { const { label } = game.groups.find((g) => g.id === id); return fit(el('b', label, { className: 'papier' }), label); };
    const pair = el('div', '', { className: 'duel' });
    pair.append(slip(a), el('span', '= ?'), slip(b));
    stage.append(pair, attendance(voted, 'Votes'));
    if (me === null) return;
    if (voted.includes(me)) { note('Les autres votent…'); return; }
    const cast = (yes) => { send({ t: 'vote', yes }); Sound.play('tampon'); hear(me); note(yes ? 'Tu as voté : pareil.' : 'Tu as voté : pas pareil.'); };
    const row = el('div', '', { className: 'votes' });
    row.append(UI.bigButton('Pareil', () => cast(true)), UI.bigButton('Pas pareil', () => cast(false)));
    footer.append(row);
  }

  // --- Le tableau noir : une voix à la fois, puis une marche à la fois ---
  async function reveal(live, ev) {
    if (!ev) { conclude(); if (!still(game)) climb()(game.moves.map((m) => m.to)); return; }
    say(game.question, game.groups.length ? 'On compte les voix…' : '');
    const rows = new Map(game.groups.map((g) => [g.id, board(g)]));
    const box = el('ul', '', { className: 'tableau' + (rows.size > 5 ? ' serre' : '') });
    box.append(...[...rows.values()].map((r) => r.row));
    stage.append(box);
    Sound.play('tambour');
    await UI.wait(REVEAL.intro);
    for (const v of game.voices) {
      if (!live()) return;
      Sound.play('voix' + rows.get(v.g).add(v.pid));
      await UI.wait(v.ms);
    }
    if (!live()) return;
    const first = new Set(leaders(game).map((g) => g.id));
    rows.forEach((r, id) => r.row.classList.add(!first.has(id) ? 'perdu' : game.best === null ? 'egal' : 'gagne'));
    conclude();
    box.querySelector('.gagne, .egal')?.scrollIntoView({ block: 'nearest' });
    Sound.play(game.best === null ? 'boo' : 'yeah');
    if (still(game)) return; // l'explication reste affichée jusqu'à la question suivante
    await UI.wait(REVEAL.verdict);
    if (live()) await animateClimb(live);
  }
  function board(g) {
    const row = el('li', ''), score = el('b', '0'), voters = el('div', '', { className: 'votants' });
    let count = 0;
    row.append(score, fit(el('span', g.label, { className: 'mot' }), g.label), voters);
    return { row, add: (pid) => {
      const voter = el('span', '');
      voter.append(face(pid), el('small', nameOf(pid)));
      voters.append(voter);
      score.textContent = ++count;
      row.style.setProperty('--part', count / game.players.length);
      row.classList.toggle('bond', count % 2 === 1); row.classList.toggle('bond2', count % 2 === 0);
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return count;
    } };
  }
  function conclude() {
    const said = verdict(game, me);
    say(said.title, said.detail, said.written);
    note(said.fate, said.tone);
  }
  function climb() {
    const { root: scene, place } = ladder(game.players, me);
    stage.replaceChildren(scene);
    return place;
  }
  // Tout le monde bouge d'une marche par temps, jusqu'à sa place.
  async function animateClimb(live) {
    const place = climb(), far = (m) => Math.abs(m.to - m.from), beats = Math.max(...game.moves.map(far));
    for (let n = 0; n <= beats; n++) {
      if (!live()) return;
      place(game.moves.map((m) => m.from + Math.sign(m.to - m.from) * Math.min(n, far(m))));
      if (n && me !== null && n <= far(game.moves[me])) Sound.play(game.moves[me].to > game.moves[me].from ? 'monte' : 'tombe');
      await UI.wait(REVEAL.step);
    }
  }

  // --- Le bulletin ---
  function over() {
    const best = winners(game), names = best.map((id) => game.players[id].name).join(', ');
    Sound.play('yeah');
    finish({
      title: best.length > 1 ? `Victoire partagée : ${names} !` : best.includes(me) ? 'Tu penses comme tout le monde !' : `${names} pense comme tout le monde !`,
      detail: game.players[best[0]].step < TOP ? `${ROUNDS} questions, la cloche a sonné.` : '',
      content: [report(game.players, me)],
    });
  }

  function tell(m) {
    if (!['answer', 'vote', 'ok'].includes(m.t) || heard.has(m.who)) return;
    hear(m.who); Sound.play('recu');
  }
  return { update, tell, stop: () => { timeline.cut(); quiet(); } };
}
