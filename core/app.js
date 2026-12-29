// Ce que voit chaque joueur en dehors des jeux : accueil, équipe, choix du jeu.
// Monte la vue du jeu en cours et lui transmet les messages de l'arbitre.
import * as Net from './net.js';
import * as Sound from './audio.js';
import * as UI from './ui.js';
import { load, save } from './store.js';
import { createRoom } from './room.js';
import { GAMES, loadReferees, loadView } from '../games/index.js';

const { $, el } = UI;
const TEAM_MAX_AGE = 7 * 24 * 3600 * 1000;

let session = null; // dernier état reçu de l'arbitre
let mounted = null; // { id, view } : le jeu affiché
let shownTurn = null; // dernière étape montrée au joueur
let link = null; // { send, close } vers l'arbitre
let isHost = false, isTv = false, code = '';

const token = load('jeton') || Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(36)).join('');
save('jeton', token);

// --- Entrée ---
function homeError(text) { $('homeError').textContent = text; $('homeError').hidden = !text; }
function ready() {
  Sound.unlock(); homeError('');
  const name = $('me').value.trim();
  if (!name) { homeError('Écris d’abord ton prénom.'); $('me').focus(); return null; }
  if (!Net.supported()) { homeError('Ce navigateur ne permet pas de relier les téléphones. Essaie avec Safari ou Chrome.'); return null; }
  save('prenom', name);
  return name;
}
function enter(host, text, tv = false) {
  isHost = host; isTv = tv;
  document.body.classList.toggle('tv', tv); session = null; shownTurn = null;
  UI.stayAwake(true);
  $('people').replaceChildren(); $('games').replaceChildren(); $('invite').hidden = true;
  $('lobbyState').textContent = text;
  UI.show('lobby');
  // Tout est téléchargé d'avance : changer de jeu est ensuite immédiat.
  GAMES.forEach((g) => loadView(g.id).catch((e) => console.warn('Préchargement', g.id, e)));
}
function exit() {
  const closing = link;
  link = null;
  if (closing) closing.close();
  unmount(); UI.stayAwake(false);
  document.body.classList.remove('tv');
  if (document.fullscreenElement) document.exitFullscreen().catch((e) => console.warn('Plein écran', e));
  history.replaceState(null, '', location.pathname);
  drawHome(); UI.show('home');
}

async function hostTeam(saved = null) {
  const name = ready();
  if (!name) return;
  code = saved ? saved.code : Net.newCode();
  enter(true, 'Création de l’équipe…');
  const mine = link = { send: () => {}, close: () => {} };
  let games;
  try { games = await loadReferees(); } catch (e) {
    console.warn(e);
    if (link === mine) { exit(); homeError('Chargement impossible. Vérifie internet et réessaie.'); }
    return;
  }
  if (link !== mine) return; // reparti entre-temps
  let net = null;
  const room = createRoom({
    saved, games,
    send: (conn, msg) => {
      if (conn === 'moi') setTimeout(() => { if (link === mine) receive(structuredClone(msg)); }, 0);
      else net.send(conn, msg);
    },
    onChange: (s) => save('equipe', { ...s, code }),
    memory: load('memoire') ?? {},
    onMemory: (m) => save('memoire', m),
  });
  net = Net.host({
    code, resume: Boolean(saved),
    onOpen: (c) => {
      code = c; drawInvite();
      if (!session) room.receive('moi', { t: 'hello', token, name });
      else if (!session.play) drawLobby(); // efface un éventuel message de panne
    },
    onMessage: (conn, msg) => room.receive(conn, msg),
    onLeave: (conn) => room.leave(conn),
    onWake: () => room.wake(),
    onTrouble: (text) => { $('lobbyState').textContent = text; },
  });
  mine.send = (msg) => room.receive('moi', msg, true);
  mine.close = () => { room.stop(); net.close(); };
}
function joinTeam() {
  const name = ready();
  if (name) connect({ t: 'hello', token, name });
}
// Une télé regarde la partie. Son jeton est à part : un onglet voisin peut être celui d'un joueur.
function joinAsTv() {
  Sound.unlock(); homeError('');
  if (!Net.supported()) { homeError('Ce navigateur ne peut pas se relier aux téléphones. Branche plutôt un ordinateur sur la télé.'); return; }
  if (connect({ t: 'hello', token: 'tv-' + token, name: 'Télé', tv: true })) {
    document.documentElement.requestFullscreen?.().catch((e) => console.warn('Plein écran', e));
  }
}
function connect(greeting) {
  code = Net.cleanCode($('code').value);
  if (code.length !== 4) { homeError('Le code de l’équipe compte 4 lettres.'); $('code').focus(); return false; }
  enter(false, 'Connexion à l’équipe…', Boolean(greeting.tv));
  const net = link = Net.join({
    code,
    onOpen: () => { drawInvite(); net.send(greeting); },
    onMessage: receive,
    onMissing: () => { exit(); homeError(`Aucune équipe avec le code ${code}. Vérifie les lettres.`); },
    onLost: (was) => {
      const text = was ? 'Connexion perdue, on te ramène dans l’équipe…' : 'Toujours en recherche… Mettez tous les téléphones sur le même Wi-Fi.';
      shownTurn = null; // au retour, le jeu sera remontré même si l'étape n'a pas changé
      $('lobbyState').textContent = text;
      if (mounted) { mounted.view.stop(); UI.veil('Un instant…', text); }
    },
  });
  return true;
}

// --- L'équipe et le choix du jeu ---
function drawInvite() {
  const qr = qrcode(0, 'M');
  qr.addData(location.href.split('#')[0] + '#' + code); qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  $('bigCode').textContent = code; $('smallCode').textContent = code;
  $('invite').open = isHost || isTv; $('invite').hidden = false;
}
function drawLobby() {
  const { team, turn } = session, here = team.filter((p) => p.on).length;
  if (turn > 0 && $('lobby').hidden && !isTv) $('invite').open = false; // de retour d'un jeu : place au choix du suivant
  $('people').replaceChildren(...[...team].sort((a, b) => b.wins - a.wins).map((p) => {
    const item = el('li', p.name, { className: p.on ? '' : 'away' });
    if (p.wins) item.append(el('b', ` 🏆 ${p.wins}`));
    return item;
  }));
  $('games').replaceChildren(...GAMES.map((g) => {
    const card = el(isHost ? 'button' : 'div', '', { className: 'card' });
    const text = el('span', g.name);
    text.append(el('small', g.pitch));
    card.append(el('i', g.emoji), text);
    if (isHost) {
      card.disabled = here < 2;
      card.onclick = () => { Sound.unlock(); link.send({ t: 'start', game: g.id }); };
    }
    return card;
  }));
  $('lobbyState').textContent = here < 2 ? 'En attente des autres joueurs…'
    : isHost ? `Vous êtes ${here}. À quoi on joue ?` : `Vous êtes ${here}. L’hôte choisit le jeu.`;
  UI.show('lobby');
}

// --- Messages de l'arbitre ---
function receive(msg) {
  if (msg.t === 'full') { exit(); homeError('L’équipe est complète (12 joueurs).'); return; }
  if (msg.t === 'tell') {
    if (mounted && session && msg.turn === session.turn && shownTurn === msg.turn) mounted.view.tell(msg.m);
    return;
  }
  if (msg.t !== 'sync') return;
  session = msg;
  if (msg.play) { present(); return; }
  unmount(); shownTurn = msg.turn; drawLobby();
}
async function present() {
  const { id } = session.play;
  let module;
  try { module = await loadView(id); } catch (e) {
    console.warn(e);
    if (link && session?.play?.id === id) $('lobbyState').textContent = 'Le jeu n’a pas pu se charger. Recharge la page.';
    return;
  }
  // Pendant le chargement, tout a pu changer : on ne montre que le dernier état, une seule fois.
  if (!link || !session?.play || session.play.id !== id || shownTurn === session.turn) return;
  if (mounted?.id !== id) mount(id, module);
  shownTurn = session.turn;
  UI.unveil();
  mounted.view.update({ state: session.play.state, me: session.you, ev: session.ev, turn: session.turn });
}
function mount(id, module) {
  unmount();
  const { music } = GAMES.find((g) => g.id === id);
  const root = UI.openGame(id, {
    music: music && isHost, // une seule musique, sinon c'est la cacophonie
    quitLabel: isHost ? 'Changer de jeu' : 'Quitter',
    onQuit: () => { if (isHost) link.send({ t: 'menu' }); else exit(); },
  });
  // Sur une télé, un jeu peut offrir une vue d'ensemble ; sinon, on montre celle d'un spectateur.
  const open = (isTv && module.mountTv) || module.mount;
  mounted = { id, view: open({ root, send: sendMove, finish }) };
  if (music && isHost) Sound.startMusic();
}
function unmount() {
  if (!mounted) return;
  mounted.view.stop();
  if (mounted.view.destroy) mounted.view.destroy();
  mounted = null;
  Sound.stopMusic();
}
const sendMove = (m) => { if (link && session) link.send({ t: 'play', turn: session.turn, m }); };
// Fin de partie : même présentation pour tous les jeux.
function finish({ title, detail = '', content = [] }) {
  const { id } = mounted;
  const enough = () => session.team.filter((p) => p.on).length > 1; // sinon, retour à la salle d'attente
  const next = isHost
    ? [UI.bigButton('Rejouer', () => link.send(enough() ? { t: 'start', game: id } : { t: 'menu' })), UI.bigButton('Changer de jeu', () => link.send({ t: 'menu' }))]
    : [el('p', 'L’hôte choisit la suite.')];
  UI.veil(title, detail, [...content, ...next]);
}

document.addEventListener('visibilitychange', () => {
  if (!link) return;
  if (!document.hidden) { UI.stayAwake(true); return; }
  if (mounted && mounted.view.hide) mounted.view.hide();
});

// --- Accueil ---
function drawHome() {
  const invited = Net.cleanCode(location.hash.slice(1)), saved = load('equipe');
  $('me').value = $('me').value || load('prenom') || '';
  if (invited.length === 4) $('code').value = invited;
  $('home').classList.toggle('invited', invited.length === 4);
  $('join').textContent = invited.length === 4 ? `Rejoindre l’équipe ${invited}` : 'Rejoindre';
  const known = Boolean(saved) && saved.seats.length > 1 && Date.now() - saved.at < TEAM_MAX_AGE;
  $('resume').hidden = !known;
  if (known) { $('resume').textContent = `Reprendre l’équipe ${saved.code}`; $('resume').onclick = () => hostTeam(saved); }
}
$('logos').textContent = GAMES.map((g) => g.emoji).join(' ');
$('create').onclick = () => hostTeam();
$('join').onclick = joinTeam;
$('tv').onclick = joinAsTv;
$('code').oninput = () => { $('code').value = Net.cleanCode($('code').value); };
$('leave').onclick = exit;
$('solo').onclick = async () => {
  Sound.unlock();
  try { await loadView('piste'); (await import('../games/piste/solo.js')).open(() => { drawHome(); UI.show('home'); }); }
  catch (e) { console.warn(e); homeError('Chargement impossible. Vérifie internet et réessaie.'); }
};
addEventListener('hashchange', () => { if (!link) drawHome(); });
drawHome();
