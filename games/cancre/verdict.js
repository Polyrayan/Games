// Ce que l'on dit à la fin d'une question : { title, detail, written, fate, tone }.
import { ROUNDS } from './referee.js';

const votes = (g) => g.members.length;
export function leaders(game) {
  const top = Math.max(0, ...game.groups.map(votes));
  return game.groups.filter((g) => votes(g) === top);
}
function moveText({ from, to }, minority) {
  if (to > from) return 'Tu montes d’une marche !';
  if (to < from) return to ? `${minority} : tu retombes au palier ${to}.` : `${minority} : tu retournes au coin.`;
  return from ? `${minority}, mais ton palier te retient.` : `${minority} : tu restes au coin.`;
}
const toneOf = ({ from, to }) => (to > from ? 'bien' : to < from ? 'mal' : '');

export function verdict(game, me) {
  const first = leaders(game), top = first.length ? votes(first[0]) : 0, count = game.players.length;
  const move = me === null ? null : game.moves[me];
  if (game.best !== null) {
    return {
      title: first[0].label, detail: `Réponse majoritaire : ${top} voix sur ${count}`, written: true,
      fate: move ? moveText(move, 'Raté') : '', tone: move ? toneOf(move) : '',
    };
  }
  const next = game.round + 1 < ROUNDS ? 'On change de question !' : 'C’était la dernière question !';
  const everyone = first.length * top === count;
  const [title, detail] = !first.length ? ['Copies blanches !', 'Personne n’a répondu.']
    : top === 1 && first.length === 1 ? ['Un seul a répondu !', 'Pas de majorité tout seul.']
    : top === 1 ? ['Tous différents !', 'Aucune réponse n’a été donnée deux fois.']
    : [`Égalité ${first.map(votes).join(' / ')} !`, everyone ? 'Pas de majorité.' : 'Personne ne monte, les minoritaires retombent.'];
  const fate = top < 2 || everyone ? 'Personne ne bouge.' : !move ? ''
    : first.some((g) => g.id === game.mine) ? 'Tu es à égalité : tu ne bouges pas.' : moveText(move, 'Minoritaire');
  return { title, detail, written: false, fate: `${fate} ${next}`.trim(), tone: move ? toneOf(move) : '' };
}
