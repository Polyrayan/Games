// « Sur la piste ! » sur le téléphone de chaque joueur.
import * as Sound from '../../core/audio.js';
import * as UI from '../../core/ui.js';
import * as Rules from './rules.js';
import { createStage, recap, setTempo } from './stage.js';

export function mount({ root, send, finish }) {
  const stage = createStage(root), scene = UI.createTimeline();
  let game = null, me = null, turn = 0, pos = 0, left = 0;
  let floorSent = null; // mon résultat, gardé pour le renvoyer après une coupure

  const nameOf = (id) => Rules.player(game, id).name;
  const amIn = () => me !== null && Rules.player(game, me)?.lives > 0;
  const sent = () => floorSent !== null && floorSent.turn === turn; // pas celui d'une piste précédente

  async function update(next) {
    const alive = scene.start(), { ev } = next;
    ({ state: game, me, turn } = next);
    stage.closePad(); setTempo(game.seq.length);
    if (game.phase === 'floor') left = game.floor.queue.length - game.floor.results.length;
    UI.chips(game.players, { over: game.winner, choose: game.chooser, floor: null, turn: game.current }[game.phase]);
    if (ev) await tellStory(ev, alive);
    if (alive()) route(ev);
  }
  async function tellStory(ev, alive) {
    if (ev.kind === 'added') {
      if (ev.who !== me) stage.dance(ev.move);
      await UI.wait(320);
      if (!alive()) return;
      stage.added(nameOf(ev.who), ev.move);
      await UI.wait(1600);
    } else if (ev.kind === 'miss') {
      if (ev.who !== me && ev.played) stage.dance(ev.played);
      await UI.wait(320);
      if (!alive()) return;
      stage.missed(nameOf(ev.who), ev.right, ev.out);
      await UI.wait(1700);
      if (alive() && game.phase !== 'over') await stage.replay(game.seq, 'On garde ce début', alive);
    } else if (ev.kind === 'floorEnd') await floorEnd(alive);
  }
  function route(ev) {
    if (game.phase === 'over') return gameOver();
    if (game.phase === 'choose') return choosing();
    if (game.phase === 'floor') {
      if (!sent()) return countdown();
      send(floorSent.result); // l'arbitre ignore les doublons
      return sayWaiting();
    }
    stage.flash(null);
    if (game.current !== me) {
      stage.say(`C’est à ${nameOf(game.current)}`,
        amIn() ? 'Regarde bien et mémorise !' : me === null ? 'Tu joueras la prochaine partie' : 'Tu es éliminé·e, profite du spectacle');
      return;
    }
    UI.buzz([60, 40, 60]);
    if (ev && ev.kind === 'chosen') Sound.play('alarm');
    UI.veil('À toi de danser !',
      game.seq.length ? `${UI.plural(game.seq.length, 'mouvement')} à refaire, puis tu en ajoutes un.` : 'Choisis le tout premier mouvement.',
      [UI.bigButton('C’est parti !', beginTurn)]);
  }
  function tell(m) {
    if (m.t === 'hit') {
      scene.cut(); UI.unveil(); stage.dance(m.move);
      stage.say(nameOf(game.current), `${m.pos} sur ${game.seq.length}`);
    } else if (m.t === 'done') {
      left = m.left;
      if (sent() || !amIn()) sayWaiting();
    }
  }

  // --- Mon tour ---
  function beginTurn() {
    scene.cut();
    Sound.unlock(); UI.unveil(); stage.flash(null);
    pos = 0; send({ t: 'begin' });
    const { seq } = game;
    const next = () => stage.ask('À toi !', pos, seq.length, () => { stage.closePad(); send({ t: 'late' }); });
    stage.openPad((move) => {
      if (pos < seq.length && move === seq[pos]) { pos++; next(); } else stage.closePad();
      send({ t: 'move', move });
    });
    next();
  }

  // --- Tout le monde sur la piste ---
  async function countdown() {
    const alive = scene.start();
    Sound.play('alarm'); UI.buzz([80, 40, 80, 40, 80]);
    for (const step of ['', '3', '2', '1']) {
      UI.veil(step || 'Tout le monde sur la piste !',
        step ? '' : `Refaites les ${UI.plural(game.seq.length, 'mouvement')}, tous ensemble, le plus vite possible !`, [], true);
      if (step) Sound.play('clap');
      await UI.wait(step ? 700 : 1700);
      if (!alive()) return;
    }
    UI.unveil(); stage.flash(null);
    if (amIn()) beginFloor(); else sayWaiting();
  }
  function beginFloor() {
    const { seq } = game, startedAt = performance.now();
    pos = 0;
    const done = (ok) => {
      const ms = performance.now() - startedAt;
      floorSent = { turn, result: { t: 'floor', ok, ms } };
      stage.closePad();
      if (ok) stage.cheer('Yeaaah !', `Fini en ${UI.seconds(ms)}`); else stage.boo('Bouuuh !', 'Attends la fin de la piste…');
      send(floorSent.result);
    };
    const next = () => stage.ask('Plus vite !', pos, seq.length, () => done(false));
    stage.openPad((move) => {
      if (move !== seq[pos]) { done(false); return; }
      pos++;
      if (pos === seq.length) done(true); else next();
    });
    next();
  }
  function sayWaiting() {
    if (left > 0) stage.say(sent() ? 'C’est envoyé !' : 'Ils sont sur la piste !', `Encore ${UI.plural(left, 'danseur')}`);
  }
  async function floorEnd(alive) {
    const { results } = game.floor, good = results.filter((r) => r.ok).sort((a, b) => a.ms - b.ms);
    await UI.wait(700);
    if (!alive()) return;
    Sound.play(good.length ? 'yeah' : 'boo');
    const rows = UI.el('ol', '', { className: 'ranks' });
    rows.append(...good.map((r) => UI.el('li', `${nameOf(r.id)} : ${UI.seconds(r.ms)}`)),
      ...results.filter((r) => !r.ok).map((r) => UI.el('li', `${nameOf(r.id)} : raté, une vie en moins`, { className: 'bad' })));
    if (good.length) UI.veil(`${nameOf(good[0].id)} met le feu !`, '', [rows], true);
    else UI.veil('Quel désastre !', 'Tout le monde s’est trompé, donc personne ne perd de vie.', [], true);
    await UI.wait(3800);
    if (alive()) UI.unveil();
  }
  function choosing() {
    if (game.chooser !== me) { UI.veil(`${nameOf(game.chooser)} choisit sa victime…`, 'Qui va devoir danser maintenant ?', [], true); return; }
    UI.buzz([60, 40, 60]);
    UI.veil('Montre quelqu’un du doigt !', 'Cette personne devra danser tout de suite.',
      [UI.picks(Rules.alive(game).filter((p) => p.id !== me), (id) => send({ t: 'choose', id }))], true);
  }
  function gameOver() {
    const alive = scene.start();
    Sound.play('yeah');
    finish({
      title: game.winner === me ? 'Tu es la star de la piste !' : `${nameOf(game.winner)} est la star de la piste !`,
      detail: 'Gage : le premier éliminé danse la chorégraphie finale en vrai.',
      content: [recap(game.seq), UI.bigButton('Revoir la chorégraphie', async () => {
        UI.unveil(); await stage.replay(game.seq, 'À danser en vrai !', alive); if (alive()) gameOver();
      })],
    });
  }

  return {
    update, tell,
    stop: () => { scene.cut(); stage.closePad(); },
    // Appel ou écran verrouillé pendant mon tour : je le recommence sans pénalité.
    hide: () => { if (stage.isOpen() && game.phase === 'turn') { stage.closePad(); route(null); } },
    destroy: stage.destroy,
  };
}
