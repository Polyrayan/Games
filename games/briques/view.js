// « Plein le sac ! » sur le téléphone de chaque joueur.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { CARRIER, betMat, bricks, street } from './drawing.js';
import { BET_MS, BONUS, FILL_MS, REVEAL, betsFor, ranking, winners } from './referee.js';

const { el, plural } = UI;
const HURRY_S = 3;

Sound.add({
  brique: ({ tone, noise, t }) => { tone('triangle', 210, 90, t, 0.13, 0.8); noise(t, 0.09, 0.6, 'bandpass', 900, 420, 1.4); },
  suspense: ({ tone, t }) => { for (let i = 0; i < 6; i++) tone('sine', 98, 92, t + i * 0.22, 0.16, 0.5); },
  encore: ({ tone, t }) => [330, 494].forEach((hz, i) => tone('square', hz, hz * 1.1, t + i * 0.08, 0.12, 0.25)),
  sac: ({ noise, t }) => noise(t, 0.45, 0.5, 'bandpass', 380, 1500, 0.9, 0.08),
  mise: ({ tone, t }) => tone('triangle', 620, 900, t, 0.09, 0.4),
  jeton: ({ tone, t }) => tone('triangle', 760, 860, t, 0.06, 0.15),
  presse: ({ tone, t }) => tone('square', 1300, 1000, t, 0.05, 0.2),
  gain: ({ tone, t }) => [523, 659, 784, 1047].forEach((hz, i) => tone('triangle', hz, hz, t + i * 0.08, 0.3, 0.4)),
});

const SCENE = `<header><p class="manche"></p><h2 aria-live="polite"></h2><p class="detail"></p></header>
<div class="chrono" aria-hidden="true"><i></i><b></b></div><div class="scene"></div><footer></footer>`;

export function mount({ root, send, finish }) {
  const timeline = UI.createTimeline();
  root.innerHTML = SCENE;
  const [label, title, detail, clock, bar, digits, stage, footer] =
    ['.manche', 'h2', '.detail', '.chrono', '.chrono i', '.chrono b', '.scene', 'footer'].map((s) => root.querySelector(s));
  let game = null, me = null, ticking = null, placed = new Set();

  const say = (text, more = '') => { title.textContent = text; detail.textContent = more; };
  const note = (text) => footer.replaceChildren(el('p', text));
  const nameOf = (id) => game.players[id].name;
  const sound = (name) => Sound.play(name);
  const carrier = () => { const box = el('div', '', { className: 'heros' }); box.innerHTML = CARRIER; return box; };
  function quiet() { clearInterval(ticking); clock.hidden = true; }

  function countdown(ms, { silent, onEnd }) {
    const end = Date.now() + ms;
    let shown = null;
    const tick = () => {
      const left = Math.max(0, end - Date.now()), s = Math.ceil(left / 1000);
      bar.style.transform = `scaleX(${left / ms})`;
      if (s === shown) return;
      shown = s; digits.textContent = s;
      clock.classList.toggle('presse', s <= HURRY_S);
      if (!silent && s > 0 && s <= HURRY_S) sound('presse');
      if (!left) { clearInterval(ticking); onEnd(); }
    };
    clock.hidden = false;
    tick();
    ticking = setInterval(tick, 100);
  }

  function update({ state, me: pid, ev }) {
    const live = timeline.start();
    quiet();
    game = state; me = pid; placed = new Set(state.placed);
    root.dataset.phase = game.phase;
    label.textContent = game.duel ? 'Sac de départage' : `Manche ${game.round + 1} sur ${game.rounds}`;
    // Pendant la révélation, le nouveau total gâcherait la surprise.
    UI.$('chips').textContent = me === null || game.phase === 'reveal' ? '' : `Ta maison : ${plural(game.players[me].bricks, 'brique')}`;
    stage.replaceChildren(); footer.replaceChildren();
    ({ ready, fill: () => fill(ev), bet: () => bet(ev), reveal: () => reveal(live, ev), over })[game.phase]();
  }

  // --- Annonce ---
  function ready() {
    sound('sac');
    stage.append(carrier());
    if (game.duel) {
      say('Égalité !', `${game.tied.map(nameOf).join(', ')} : un dernier sac !`);
      note('Seul le chiffre exact compte. Le sac le moins deviné gagne la partie.');
      return;
    }
    say('Plein le sac !', 'La plus haute maison gagne.');
    const rules = el('ol', '', { className: 'regles' });
    rules.append(
      el('li', `Cache de 1 à ${game.max} briques dans ton sac.`),
      el('li', 'Parie sur le sac des autres : plus c’est osé, plus ça rapporte.'),
      el('li', `Personne n’a ton chiffre exact ? ${BONUS} briques pour toi.`),
    );
    stage.append(rules);
  }

  // --- Remplissage : ni son ni vibration, rien ne doit trahir le nombre ---
  function fill(ev) {
    const plays = me !== null && (!game.tied || game.tied.includes(me));
    if (!plays) {
      say(me === null ? 'Tu regardes' : 'Ils se départagent', 'Les sacs se remplissent en secret…');
      stage.append(carrier());
      if (ev) countdown(FILL_MS, { silent: true, onEnd: () => {} });
      return;
    }
    say('Remplis ton sac', 'Cache ton écran !');
    let n = game.sack;
    const sack = el('button', '', { className: 'remplir', onclick: () => set(n + 1) });
    sack.innerHTML = CARRIER;
    sack.setAttribute('aria-label', 'Ajouter une brique');
    const count = el('b', ''), pile = el('div', '', { className: 'pile' });
    count.setAttribute('aria-live', 'polite');
    const less = el('button', '−', { onclick: () => set(n - 1) }), more = el('button', '+', { onclick: () => set(n + 1) });
    less.setAttribute('aria-label', 'Retirer une brique'); more.setAttribute('aria-label', 'Ajouter une brique');
    const row = el('div', '', { className: 'compte' });
    row.append(less, count, more);
    function draw() {
      count.textContent = `${n} / ${game.max}`;
      pile.replaceChildren(...bricks(n));
      less.disabled = n === 0; more.disabled = n === game.max;
      note(n ? 'Tu peux changer d’avis jusqu’au bout.' : 'Sac vide à la fin ? Le hasard le remplira.');
    }
    function set(next) {
      if (next < 0 || next > game.max) return;
      n = next; draw(); send({ t: 'fill', n });
    }
    stage.append(sack, pile, row);
    draw();
    if (ev) {
      countdown(FILL_MS, { silent: true, onEnd: () => {
        [sack, less, more].forEach((b) => { b.disabled = true; });
        say('Sacs fermés !', 'Prends l’air innocent.');
      } });
    }
  }

  // --- Paris ---
  const drawPlaced = () => {
    const box = stage.querySelector('.parieurs');
    if (box) box.textContent = `${placed.size} / ${game.players.length - 1} ont parié`;
  };
  function bet(ev) {
    const mine = game.who === me, past = game.history[game.who];
    say(mine ? 'C’est ton sac !' : `Le sac de ${nameOf(game.who)}`, past.length ? `Avant : ${past.join(' · ')}` : 'Son tout premier sac');
    sound('sac');
    const hero = carrier();
    hero.append(el('p', '', { className: 'parieurs' }));
    stage.append(hero);
    drawPlaced();
    let choice = null, done = game.bet !== null;
    const time = (onEnd) => { if (ev) countdown(BET_MS, { onEnd }); };
    if (mine || me === null) {
      note(mine ? 'Reste de marbre. Ils te regardent tous.' : 'Tu joueras la prochaine partie.');
      time(() => {});
      return;
    }
    const mat = betMat(game, (picked) => { if (done) return; choice = picked; mark(); sound('mise'); });
    const confirm = UI.bigButton('Choisis ton pari', () => place());
    function mark() {
      mat.querySelectorAll('button').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.id === choice?.id));
        b.disabled = done;
      });
      confirm.disabled = done || !choice;
      confirm.textContent = done ? `Pari posé : ${choice.label}` : choice ? `Parier sur ${choice.label}` : 'Choisis ton pari';
    }
    function place() {
      if (done || !choice) return;
      done = true; placed = new Set([...placed, me]);
      send({ t: 'bet', id: choice.id });
      UI.buzz(30); mark(); drawPlaced();
    }
    if (done) choice = betsFor(game.max).find((b) => b.id === game.bet);
    stage.append(mat); footer.append(confirm);
    mark();
    // Temps écoulé : un pari choisi mais pas validé compte quand même.
    time(() => {
      if (choice) place();
      else { done = true; mark(); confirm.textContent = 'Trop tard !'; }
    });
  }

  // --- Révélation : le sac se vide brique par brique ---
  async function reveal(live, ev) {
    const counter = el('b', '0', { className: 'compteur' }), pile = el('div', '', { className: 'pile' });
    const hero = carrier();
    hero.append(counter);
    const show = (n) => { counter.textContent = n; pile.replaceChildren(...bricks(n, 1)); };
    if (!ev) { show(game.found); stage.append(hero, pile); verdict(); return; }
    let houses = street(game, me, true);
    stage.append(hero, pile, houses);
    say(game.who === me ? 'On vide ton sac !' : `On vide le sac de ${nameOf(game.who)} !`, 'Les paris sont affichés sur les maisons.');
    const table = betsFor(game.max);
    await UI.wait(REVEAL.intro);
    for (let n = 1; n <= game.found; n++) {
      if (!live()) return;
      show(n); sound('brique');
      hero.classList.toggle('secoue', n % 2 === 1); hero.classList.toggle('secoue2', n % 2 === 0);
      // Un pari dépassé par le compte est perdu.
      for (const [id, key] of Object.entries(game.bets)) {
        if (Math.max(...table.find((b) => b.id === key).nums) < n) houses.querySelector(`[data-id="${id}"]`).classList.add('perdu');
      }
      await UI.wait(REVEAL.brick);
      if (n !== game.pause) continue;
      if (!live()) return;
      suspense();
      await UI.wait(REVEAL.hold);
      if (!live()) return;
      say('Ah ben non !', 'Il en restait !'); sound('encore');
    }
    if (!live()) return;
    suspense();
    await UI.wait(REVEAL.hold);
    if (!live()) return;
    houses.remove();
    verdict();
    const won = game.gains[me] > 0 || (game.duel && game.who === me && !game.exact);
    sound(won ? 'gain' : game.exact ? 'yeah' : 'boo');
    if (won) UI.buzz([60, 40, 60]);
  }
  function suspense() { say('C’est tout ?', '…'); sound('suspense'); }
  function verdict() {
    const mine = game.who === me, who = nameOf(game.who);
    const missed = game.duel ? 'Personne n’a le chiffre exact.' : `Personne n’a le chiffre exact : +${BONUS} pour ${mine ? 'toi' : who}\u00a0!`;
    const gain = game.gains[me] ?? 0;
    say(`${plural(game.found, 'brique')} !`, game.exact ? `Chiffre exact trouvé par ${plural(game.exact, 'joueur')}.` : missed);
    stage.append(street(game, me));
    if (me !== null && !game.duel) note(gain ? `Tu poses ${plural(gain, 'brique')} !` : mine ? 'Démasqué ! Rien pour toi.' : 'Rien pour toi cette fois.');
  }

  // --- Fin ---
  function over() {
    const best = winners(game), names = best.map(nameOf).join(', ');
    sound('yeah');
    const list = el('ol', '', { className: 'ranks' });
    list.append(...ranking(game.players).map((p) => el('li', `${p.name} : ${plural(p.bricks, 'brique')}`)));
    finish({
      title: best.length > 1 ? `Victoire partagée : ${names} !` : best.includes(me) ? 'La plus belle maison est à toi !' : `${names} a la plus belle maison !`,
      detail: game.duel ? 'Il a fallu départager les ex æquo.' : '',
      content: [list],
    });
  }

  function tell(m) {
    if (m.t !== 'bet' || placed.has(m.who)) return;
    placed = new Set([...placed, m.who]);
    drawPlaced(); sound('jeton');
  }
  return { update, tell, stop: () => { timeline.cut(); quiet(); } };
}
