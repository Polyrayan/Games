// « Chut, Mamie dort ! » sur le téléphone de chaque joueur.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import { BEDROOM } from './bedroom.js';
import { DEFAULT_VOICE, SILENCE_DB, TOO_QUIET, levelFor, loudest } from './loudness.js';
import { createMic } from './mic.js';
import { fingerLevel, holdButton } from './recorder.js';
import { NOISES, ROUNDS, SAFE, ranking, roundOver, winners } from './referee.js';

const RISE_MS = 1700, RANKING_MS = 3800, STIR_AT = 55, HURRY_MS = 13000;

Sound.add({
  ronfle: ({ noise, t }) => { noise(t, 1, 0.5, 'bandpass', 170, 330, 3, 0.5); noise(t + 1.15, 0.9, 0.18, 'bandpass', 1500, 700, 2, 0.2); },
  monte: ({ tone, t }) => { for (let i = 0; i < 12; i++) tone('triangle', 200 + i * 45, 215 + i * 45, t + i * 0.13, 0.1, 0.3); },
  ouf: ({ tone, t }) => [523, 659, 784].forEach((hz, i) => tone('triangle', hz, hz, t + i * 0.09, 0.3, 0.45)),
  timide: ({ tone, t }) => [330, 262].forEach((hz, i) => tone('sine', hz, hz * 0.94, t + i * 0.2, 0.25, 0.5)),
  mamie: ({ tone, noise, t }) => { [0, 0.22, 0.44].forEach((d) => tone('sawtooth', 520, 820, t + d, 0.2, 0.5)); noise(t, 0.5, 0.7, 'lowpass', 1800, 200); },
});

const SCENE = `<header><p class="manche"></p><h2 aria-live="polite"></h2><p class="detail"></p></header>
${BEDROOM}
<div class="jauge" role="img"><i class="niveau"></i><i class="barre"></i><i class="reveil" hidden>⏰</i></div>
<p class="legende"></p><ol class="scores"></ol><footer></footer>`;

export function mount({ root, send, finish }) {
  const scene = UI.createTimeline(), mic = createMic();
  root.innerHTML = SCENE;
  const [roundLabel, title, detail, gauge, fill, bar, alarm, legend, scores, footer] =
    ['.manche', 'h2', '.detail', '.jauge', '.niveau', '.barre', '.reveil', '.legende', '.scores', 'footer'].map((s) => root.querySelector(s));
  let game = null, me = null, voice = DEFAULT_VOICE, recorder = null;
  let refused = false; // micro refusé : ne pas reposer la question à chaque tour
  let sent = false, retried = false, hurry = null; // mon tour en cours

  const say = (text, more = '') => { title.textContent = text; detail.textContent = more; };
  const note = (text) => footer.replaceChildren(UI.el('p', text));
  const nameOf = (id) => game.players[id].name;
  const mood = (value) => { root.dataset.mood = value; };
  function quiet() { if (recorder) recorder.cancel(); recorder = null; clearTimeout(hurry); }

  function drawGauge(level, barAt) {
    fill.style.width = `${level}%`;
    bar.style.left = `${barAt}%`;
    alarm.hidden = game.wakeAt === undefined;
    gauge.setAttribute('aria-label', `Bruit à battre : ${barAt} sur 100`);
    legend.textContent = `Bruit à battre : ${barAt}`;
  }
  function drawScores(key) {
    const list = key === 'total' ? ranking(game.players) : game.players;
    scores.className = 'scores ' + key;
    scores.replaceChildren(...list.map((p) => {
      const li = UI.el('li', '', { className: (p.id === me ? 'moi ' : '') + (key === 'pot' && p.id === game.who ? 'actif' : '') });
      li.append(UI.el('span', p.name), UI.el('b', p[key]));
      return li;
    }));
  }

  function update({ state, me: pid, ev }) {
    const live = scene.start();
    quiet();
    game = state; me = pid; sent = false; retried = false;
    root.dataset.phase = game.phase;
    const noise = NOISES[game.noises[game.round]];
    roundLabel.textContent = game.phase === 'mic' ? 'Réglage des micros' : `Manche ${game.round + 1} sur ${ROUNDS} · ${noise[0]} ${noise[1]}`;
    UI.$('chips').textContent = me === null || game.phase === 'verdict' ? '' : `Ton score : ${game.players[me].total}`;
    footer.replaceChildren(); scores.replaceChildren();
    fill.classList.remove('monte');
    drawGauge(0, game.last ? game.last.bar : game.bar);
    mood('dort');
    ({ mic: setup, round: () => intro(noise), turn: () => turn(live, noise), verdict: () => verdict(live, ev), over: () => over(live, ev) })[game.phase]();
  }

  // --- Réglage : la voix normale de chacun sert de référence ---
  function setup() {
    if (me === null) { say('Mamie va se coucher', 'Tu joueras la prochaine partie.'); return; }
    if (game.ready.includes(me)) { waitOthers(); return; }
    say('Mamie va se coucher', 'Le jeu se joue à la voix. Il écoute le volume, rien n’est enregistré.');
    const button = UI.bigButton('Activer le micro', async () => {
      button.disabled = true;
      const live = scene.start();
      const ok = await openMic();
      if (!live()) return; // écran verrouillé ou manche lancée entre-temps
      refused = !ok;
      if (ok) calibrate(); else becomeReady();
    });
    footer.replaceChildren(button);
  }
  async function openMic() {
    try { await mic.open(); return true; } catch (e) { console.warn('Micro', e); return false; }
  }
  function calibrate(hint = 'Dis-le normalement, téléphone devant toi.') {
    say('« Bonne nuit Mamie ! »', hint);
    recorder = holdButton({
      mic, text: 'Maintiens et dis-le', busyText: 'J’écoute…',
      onShort: () => { detail.textContent = 'Garde le doigt appuyé pendant que tu parles.'; },
      onDone: ({ samples }) => {
        const db = samples ? loudest(samples) : -Infinity;
        if (samples && db < TOO_QUIET) { calibrate('Je n’ai rien entendu. Un peu plus fort ?'); return; }
        if (samples) voice = db;
        becomeReady();
      },
    });
    footer.replaceChildren(recorder.button);
  }
  function becomeReady() {
    quiet();
    game = { ...game, ready: [...game.ready, me] };
    send({ t: 'ready' });
    if (game.phase === 'mic') waitOthers();
  }
  function waitOthers() {
    const left = game.players.length - game.ready.length;
    say(mic.alive() ? 'Micro réglé !' : 'Pas de micro ? Pas grave !', mic.alive() ? '' : 'Tu joueras au doigt : plus tu appuies longtemps, plus c’est fort.');
    note(left ? `On attend encore ${UI.plural(left, 'joueur')}…` : 'C’est parti !');
  }

  // --- La manche ---
  function intro([icon, name]) {
    say(`Imite ${name} ${icon}`, `Chacun son tour, plus fort que le précédent. Sous ${SAFE}, Mamie dort toujours.`);
    note(`${game.who === me ? 'Tu commences' : `${nameOf(game.who)} commence`} !`);
    Sound.play('ronfle');
  }
  async function turn(live, noise) {
    const [icon, name] = noise;
    drawScores('pot');
    if (game.who !== me) {
      say(`Au tour de ${nameOf(game.who)}`, `Il faut battre ${game.bar}.`);
      note(me === null ? 'Tu joueras la prochaine partie.' : 'Chut ! Pas un bruit…');
      return;
    }
    say(`À toi ! Bats ${game.bar}`, `Imite ${name} ${icon}, juste un peu plus fort.`);
    UI.buzz(60);
    clearTimeout(hurry);
    hurry = setTimeout(() => { if (!sent) title.textContent = 'Vite, à toi !'; }, HURRY_MS);
    if (!refused) await openMic(); // déjà ouvert, sauf après une mise en veille
    if (!live()) return;
    recorder = holdButton({
      mic, text: mic.alive() ? 'Maintiens et fais ton bruit' : 'Maintiens : ça monte !', busyText: mic.alive() ? 'Vas-y !' : 'Lâche au bon moment…',
      onShort: () => { detail.textContent = 'Trop court ! Garde le doigt appuyé.'; },
      onDone: ({ samples, ms }) => {
        const db = samples ? loudest(samples) : null;
        if (db === SILENCE_DB && !retried) { // micro endormi par le téléphone : on le rouvre, sans pénaliser
          retried = true; mic.close();
          pause('Le micro s’était endormi.');
          return;
        }
        sent = true;
        send({ t: 'noise', level: samples ? levelFor(db, voice) : fingerLevel(ms) });
      },
    });
    footer.replaceChildren(recorder.button);
  }

  // Interrompu avant d'avoir joué (écran verrouillé, appel…) : un bouton pour reprendre où on en était.
  function pause(reason) {
    const waiting = game && me !== null && (game.phase === 'mic' ? !game.ready.includes(me) : game.phase === 'turn' && game.who === me && !sent);
    if (!waiting) return;
    scene.cut(); quiet();
    if (game.phase === 'mic') { setup(); return; }
    say(`À toi ! Bats ${game.bar}`, reason);
    footer.replaceChildren(UI.bigButton('Reprendre', () => turn(scene.start(), NOISES[game.noises[game.round]])));
  }

  // --- Le verdict : la jauge monte sous les yeux de tous ---
  async function verdict(live, ev) {
    const { who, level, result, bar: before } = game.last, mine = who === me;
    alarm.hidden = true;
    if (ev && level > 0) {
      say(mine ? 'Alors, ce bruit ?' : `Le bruit de ${nameOf(who)}…`);
      Sound.play('monte');
      fill.getBoundingClientRect(); // la montée doit partir de zéro
      fill.classList.add('monte');
      fill.style.width = `${level}%`;
      await UI.wait(RISE_MS);
      if (!live()) return;
    }
    drawGauge(level, before);
    alarm.style.left = `${game.wakeAt ?? 0}%`;
    legend.textContent = `Bruit : ${level}${game.wakeAt === undefined ? '' : ` · réveil à ${game.wakeAt}`}`;
    drawScores('pot');
    tellResult({ result, level, mine, name: nameOf(who) });
    if (!roundOver(game)) return;
    await UI.wait(RANKING_MS);
    if (live()) { drawScores('total'); legend.textContent = 'Classement général'; }
  }
  function tellResult({ result, level, mine, name }) {
    const loss = -game.last.change;
    if (result === 'wake') {
      mood('debout'); Sound.play('mamie');
      if (mine) UI.buzz([300, 80, 300]);
      say('« QUI A FAIT ÇA ?! »', mine ? 'C’est toi ! Tu perds tes points de la manche.' : `C’est ${name} ! Ses points de la manche s’envolent.`);
    } else if (result === 'ok') {
      mood(level >= STIR_AT ? 'bouge' : 'dort'); Sound.play('ouf');
      say(level >= STIR_AT ? 'Mamie a bougé…' : 'Elle dort toujours', `+${level} pour ${mine ? 'toi' : name}.`);
    } else {
      Sound.play(result === 'calm' ? 'ronfle' : 'timide');
      const cost = loss ? `${loss} points de moins pour ${mine ? 'toi' : name}.` : '';
      if (result === 'calm') say('Plus personne n’ose !', `Mamie passe une bonne nuit. ${cost}`);
      else say(level ? 'Trop timide !' : 'On n’a rien entendu !', cost || 'Rien à perdre cette fois.');
    }
  }

  async function over(live, ev) {
    mic.close();
    const best = winners(game), table = ranking(game.players), last = table.at(-1);
    legend.textContent = '';
    if (ev) {
      say('Le petit-enfant préféré…', 'Mamie a fait son choix.');
      Sound.play('monte');
      await UI.wait(1800);
      if (!live()) return;
      Sound.play('yeah');
    }
    const list = UI.el('ol', '', { className: 'ranks' });
    list.append(...table.map((p) => UI.el('li', `${p.name} : ${p.total}${p.woke ? ` (réveils : ${p.woke})` : ''}`)));
    finish({
      title: best.includes(me) ? 'Tu es le chouchou de Mamie !' : `Chouchou de Mamie : ${best.map(nameOf).join(' et ')} !`,
      detail: best.includes(last.id) ? '' : `Gage : ${last.name} appelle sa vraie mamie demain.`,
      content: [list],
    });
  }

  function tell(m) {
    if (m.t !== 'ready' || game.phase !== 'mic' || game.ready.includes(m.who)) return;
    game = { ...game, ready: [...game.ready, m.who] };
    if (game.ready.includes(me)) waitOthers();
  }
  return {
    update, tell,
    stop: () => { scene.cut(); quiet(); },
    hide: () => { mic.close(); pause('Tu étais parti ? Mamie dort encore.'); },
    destroy: () => mic.close(),
  };
}
