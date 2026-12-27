// « À point ! » sur le téléphone de chaque joueur.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { finalContent, playReveal, showResults } from './board.js';
import { LATE_MS, LEVELS, PRANKS, PRANKS_EACH, ROUNDS, cookedAt, gusting, levelOf, ranking, winners } from './referee.js';
import { sausage, skin } from './sausage.js';

const HIDE_MS = 2000; // au-delà, plus de chiffres (sauf niveau 1)
const ARM_MS = 700; // évite de retirer sa merguez par un double appui
const PRANK_MS = 1500;
const SHOUTS = { poule: 'Cot cot !', fumee: 'Kof kof !', cri: 'RETIRE-LA !' };

Sound.add({
  sizzle: ({ noise, t }) => { noise(t, 1, 0.05, 'highpass', 5200, 6500, 0.5, 0.3); noise(t + Math.random() * 0.6, 0.04, 0.16, 'bandpass', 3200, 2400, 2); },
  tic: ({ tone, t }) => tone('square', 1500, 1100, t, 0.045, 0.3),
  vent: ({ noise, t }) => noise(t, 1.1, 0.7, 'bandpass', 420, 900, 2.5, 0.35),
  go: ({ noise, t }) => noise(t, 0.7, 0.5, 'bandpass', 500, 3800, 0.8, 0.05),
  lift: ({ tone, noise, t }) => { tone('triangle', 420, 980, t, 0.14, 0.6); noise(t + 0.1, 0.08, 0.4, 'highpass', 3000, 5000); },
  other: ({ tone, t }) => tone('triangle', 760, 980, t, 0.09, 0.22),
  plate: ({ tone, t }) => { tone('sine', 1320, 1240, t, 0.2, 0.35); tone('sine', 2100, 2050, t, 0.12, 0.15); },
  ding: ({ tone, t }) => [784, 988, 1319].forEach((hz, i) => tone('triangle', hz, hz, t + i * 0.09, 0.4, 0.45)),
  drum: ({ noise, t }) => { for (let i = 0; i < 16; i++) noise(t + i * 0.07, 0.07, 0.12 + i * 0.02, 'bandpass', 320, 220, 1.5); },
  burn: ({ tone, noise, t }) => { noise(t, 1.1, 0.8, 'lowpass', 3200, 150, 0.8, 0.03); tone('sawtooth', 240, 60, t, 0.8, 0.35); },
  poule: ({ tone, t }) => [0, 0.16, 0.32].forEach((d, i) => tone('sawtooth', i < 2 ? 620 : 700, i < 2 ? 480 : 1250, t + d, i < 2 ? 0.09 : 0.32, 0.4)),
  fumee: ({ noise, t }) => [0, 0.24].forEach((d) => noise(t + d, 0.17, 0.8, 'bandpass', 700, 380, 1.2)),
  cri: ({ tone, t }) => [0, 0.2].forEach((d) => tone('sawtooth', 660, 880, t + d, 0.17, 0.5)),
});

const SCENE = `<div class="ciel" aria-hidden="true"><b class="astre"></b><svg viewBox="0 0 360 90" preserveAspectRatio="none"><path class="loin" d="M0 90V50Q60 10 130 42T270 30T360 46V90z"/><path class="pres" d="M0 90V66Q90 34 190 62T360 56V90z"/></svg>
<svg class="guirlande" viewBox="0 0 360 60" preserveAspectRatio="none"><path d="M0 6Q90 56 180 14T360 8"/></svg></div>
<header><p class="manche"></p><h2 aria-live="polite"></h2><p class="detail"></p></header>
<div class="chrono"></div><div class="mienne"></div>
<ul class="grille"></ul><ol class="table"></ol>
<div class="fumee" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
<div class="coup" aria-hidden="true" hidden></div><footer></footer>`;

export function mount({ root, send, finish }) {
  const scene = UI.createTimeline();
  root.innerHTML = SCENE;
  const q = (s) => root.querySelector(s);
  const [roundLabel, title, detail, clock, mine, grill, table, prankBox, footer] =
    ['.manche', 'h2', '.detail', '.chrono', '.mienne', '.grille', '.table', '.coup', 'footer'].map(q);
  let game = null, me = null, out = new Set();
  let run = null; // ma cuisson : { turn, startAt, stopped, left }, gardée si la connexion se coupe un instant
  let frame = 0, sizzle = null, prankTimer = null;

  const say = (text, more = '') => { title.textContent = text; detail.textContent = more; };
  const sound = (name) => Sound.play(name);
  function quiet() {
    cancelAnimationFrame(frame); clearInterval(sizzle); clearTimeout(prankTimer);
    prankBox.hidden = true;
  }

  function update({ state, me: pid, ev, turn }) {
    const live = scene.start();
    quiet();
    game = state; me = pid; out = new Set(state.out);
    const level = levelOf(game);
    Object.assign(root.dataset, { phase: game.phase, level, blind: 'non', vent: 'non' });
    roundLabel.textContent = `Manche ${game.round + 1} sur ${ROUNDS.length} · ${LEVELS[level].icon} ${LEVELS[level].name}`;
    // Pendant la révélation, le nouveau total gâcherait la surprise.
    UI.$('chips').textContent = me === null || game.phase === 'reveal' ? '' : `Ton score : ${game.players[me].total.toLocaleString('fr-FR')}`;
    clock.textContent = ''; footer.replaceChildren(); mine.replaceChildren(); table.replaceChildren();
    ({ ready, cook: () => cook(turn, ev), reveal: () => reveal(live, ev), over: () => over(live, ev) })[game.phase]();
  }

  // --- Avant la cuisson ---
  function ready() {
    const level = levelOf(game);
    say(LEVELS[level].name, LEVELS[level].rule);
    clock.textContent = LEVELS[level].icon;
    drawMine(0, 'calm'); drawGrill();
    footer.replaceChildren(UI.el('p', me === null ? 'Tu joueras la prochaine partie.' : 'Prépare ton pouce…'));
    sound('go');
  }

  // --- Cuisson ---
  function cook(turn, ev) {
    if (run?.turn !== turn) run = ev ? { turn, startAt: Date.now(), stopped: false } : null;
    drawMine(0, 'worried'); drawGrill();
    sizzle = setInterval(() => sound(root.dataset.vent === 'oui' ? 'vent' : 'sizzle'), 850);
    if (me === null || !run) { say(me === null ? 'Ça grille !' : 'Te revoilà !', me === null ? 'Tu joueras la prochaine partie.' : 'Tu reprends à la prochaine merguez.'); clock.textContent = '👀'; return; }
    if (out.has(me)) run = { ...run, stopped: true };
    else if (run.stopped) { out = new Set([...out, me]); send({ t: 'stop', left: run.left }); } // perdu dans la coupure
    if (run.stopped) { afterStop(); } else { say('Ça grille !', levelOf(game) === 4 ? 'Retiens bien la durée !' : 'Retire-la juste avant 0.'); drawButton(); }
    tick();
  }
  const elapsed = () => Date.now() - run.startAt;
  const remaining = () => game.duration - cookedAt(elapsed(), game.gust);
  // Le chronomètre, redessiné à chaque image. Dès que les chiffres disparaissent, plus rien ne trahit le temps.
  function tick() {
    frame = requestAnimationFrame(tick);
    const level = levelOf(game), past = elapsed(), left = remaining(), windy = gusting(past, game.gust);
    const blind = level > 1 && past >= HIDE_MS;
    const text = blind ? (windy ? '×2' : '?') : level === 4 ? `${game.duration / 1000} s` : String(Math.max(0, Math.ceil(left / 1000)));
    if (clock.textContent !== text) {
      clock.textContent = text;
      if (!blind && level < 4) sound('tic');
      if (blind) root.dataset.blind = 'oui';
      root.dataset.vent = windy ? 'oui' : 'non';
      if (windy) { sound('vent'); UI.buzz(120); }
    }
    if (level === 1 && !run.stopped) mine.firstChild.style.setProperty('--skin', skin(past / game.duration));
    if (!run.stopped && left <= (level === 1 ? 0 : -LATE_MS)) burn(level === 1 ? 0 : -LATE_MS);
  }
  function drawButton() {
    const button = UI.el('button', 'RETIRE !', { className: 'pince', disabled: true });
    const stop = () => { if (!button.disabled && !run.stopped) pull(remaining()); };
    button.onpointerdown = stop; // au contact du doigt, pas au relâchement
    button.onclick = stop; // clavier et lecteurs d'écran
    const live = run;
    setTimeout(() => { if (run === live) button.disabled = false; }, Math.max(0, ARM_MS - elapsed()));
    footer.replaceChildren(button);
  }
  function settle(left) {
    run = { ...run, stopped: true, left };
    out = new Set([...out, me]);
    clearTimeout(prankTimer); prankBox.hidden = true;
    send({ t: 'stop', left });
  }
  function pull(left) {
    settle(left);
    sound('lift'); UI.buzz(40);
    mine.firstChild.classList.add('retiree');
    afterStop();
  }
  function burn(left) {
    settle(left);
    sound('burn'); UI.buzz([200, 60, 200]);
    drawMine(2, 'dead'); mine.classList.add('feu');
    afterStop('Carbonisée !');
  }
  function afterStop(text = 'Retirée !') {
    const left = game.players.length - out.size;
    say(text, left ? `Encore ${left} merguez sur le feu…` : 'Tout le monde a fini !');
    if (levelOf(game) === 4) { if (!footer.querySelector('.coups')) drawPranks(); } else footer.replaceChildren(UI.el('p', text === 'Carbonisée !' ? 'Au moins, elle est bien cuite.' : 'À combien de la catastrophe ? Mystère…'));
  }

  // --- Sales coups ---
  function drawPranks() {
    let stock = PRANKS_EACH;
    const label = UI.el('p', ''), row = UI.el('div', '', { className: 'coups' });
    const count = () => { label.textContent = stock ? `Embête les autres ! Encore ${stock}` : 'Plus de sales coups, savoure.'; };
    row.append(...Object.entries(PRANKS).map(([kind, icon]) => {
      const button = UI.el('button', icon, { onclick: () => {
        if (!stock) return;
        stock--; count(); send({ t: 'prank', kind }); sound('other');
        if (!stock) row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      } });
      button.setAttribute('aria-label', { poule: 'Lâcher une poule', fumee: 'Souffler de la fumée', cri: 'Crier « retire-la »' }[kind]);
      return button;
    }));
    // Le doigt qui vient de retirer la merguez ne doit pas lancer un sale coup.
    row.inert = true;
    setTimeout(() => { row.inert = false; }, 450);
    count(); footer.replaceChildren(label, row);
  }
  function showPrank({ kind, who }) {
    if (!Object.hasOwn(PRANKS, kind) || !run || run.stopped) return; // seuls ceux qui attendent encore sont embêtés
    clearTimeout(prankTimer);
    prankBox.className = 'coup ' + kind;
    prankBox.replaceChildren(UI.el('b', PRANKS[kind]), UI.el('span', SHOUTS[kind]), UI.el('small', `signé ${game.players[who].name}`));
    prankBox.hidden = false;
    sound(kind); UI.buzz(80);
    prankTimer = setTimeout(() => { prankBox.hidden = true; }, PRANK_MS);
  }

  // --- Révélation et fin ---
  function reveal(live, ev) {
    const stage = { box: table, game, me, live, say, sound };
    if (ev) playReveal(stage); else showResults(stage);
  }
  async function over(live, ev) {
    const best = winners(game), names = best.map((id) => game.players[id].name).join(' et '), last = ranking(game.players).at(-1);
    if (ev) {
      say('La merguez d’or…', 'est décernée à…'); clock.textContent = '🏆';
      sound('drum');
      await UI.wait(1800);
      if (!live()) return;
      sound('yeah');
    }
    const beaten = !best.includes(last.id);
    finish({
      title: best.includes(me) ? 'La merguez d’or est à toi !' : `Merguez d’or : ${names} !`,
      detail: beaten ? `Gage : ${last.name} s’occupe de la vaisselle.` : '',
      content: finalContent(game),
    });
  }

  // --- Dessin ---
  function drawMine(cook, face) { mine.className = 'mienne'; if (me !== null) mine.innerHTML = sausage({ cook, face }); }
  function drawGrill() {
    grill.replaceChildren(...game.players.filter((p) => p.id !== me).map((p) => {
      const li = UI.el('li', ''), done = out.has(p.id);
      li.dataset.id = p.id;
      li.innerHTML = sausage({ cook: 0.4 });
      li.append(UI.el('span', p.name));
      if (done) lifted(li);
      return li;
    }));
  }
  function lifted(li) { li.classList.add('sortie'); li.append(UI.el('em', '✓')); }
  function tell(m) {
    if (m.t === 'prank') { showPrank(m); return; }
    if (m.t !== 'out' || out.has(m.who)) return;
    out = new Set([...out, m.who]);
    const li = grill.querySelector(`[data-id="${m.who}"]`);
    if (li) lifted(li);
    sound('other');
    if (!run) return;
    if (run.stopped) { afterStop(title.textContent); return; }
    const left = game.players.length - out.size;
    detail.textContent = left === 1 ? 'Il ne reste que TOI sur le feu !' : `${game.players[m.who].name} a retiré la sienne !`;
  }

  return { update, tell, stop: () => { scene.cut(); quiet(); } };
}
