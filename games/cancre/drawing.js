// Les dessins : les têtes de la classe, le cancre de l'accueil, l'échelle et le bulletin.
import { el } from '../../core/ui.js';
import { LANDINGS, TOP } from './referee.js';

export const INK = '#1b2145';
const SHIRTS = ['#e5383b', '#2f6fed', '#ffb703', '#2a9d62', '#8e5bd0', '#ff7d3b', '#17a2b8', '#e85d9e', '#7a8b2a', '#5b6b8c', '#b5533c', '#3fbf9f'];
const SKINS = ['#ffd9b8', '#c98a5b', '#f2b88c', '#8a5a3b'], HAIRS = ['#4a2c1d', '#f0b23e', '#1f1a24', '#b5482a', '#7a4a2a'];
const HAIRCUTS = [
  'M9 33Q8 16 24 16T39 33Q35 24 26 24Q17 25 9 33z',
  'M9 38V31Q9 16 24 16T39 31V38H35V28H13V38z',
  'M9 33Q8 17 24 17T39 33Q33 24 24 24T9 33zM24 8a5 5 0 1 0 .1 0z',
  'M9 34a5 5 0 0 1 1-9a6 6 0 0 1 8-7a7 7 0 0 1 12 0a6 6 0 0 1 8 7a5 5 0 0 1 1 9Q34 25 24 25T9 34z',
  'M8 46V31Q8 15 24 15T40 31V46H35V29Q24 25 13 29V46z',
  'M9 32L10 19L17 21L20 12L26 19L32 13L33 21L39 20L39 32Q24 21 9 32z',
];
export const EARS = `<g class="oreilles" fill="#a49db3" stroke="${INK}" stroke-width="2" stroke-linejoin="round">
<path d="M19 20Q6 13 9 1Q21 5 22 18z"/><path d="M29 20Q42 13 39 1Q27 5 26 18z"/>
<path d="M18 16Q11 11 11.500 5Q18 9 19.500 16zM30 16Q37 11 36.500 5Q30 9 28.500 16z" fill="#f3a5b5" stroke="none"/></g>`;

const SIZES = [[22, 'tres-long'], [13, 'long']]; // la cursive est large : on réduit par paliers
export function fit(node, text) {
  const size = SIZES.find(([from]) => text.length >= from)?.[1];
  SIZES.forEach(([, name]) => node.classList.toggle(name, name === size));
  return node;
}

// Une tête par joueur, toujours la même : coiffure, teint et pull viennent de son rang.
export const looks = (id) => ({
  hair: HAIRS[(id * 2 + (id > 5)) % HAIRS.length], skin: SKINS[(id + (id > 5)) % SKINS.length],
  shirt: SHIRTS[id % SHIRTS.length], cut: HAIRCUTS[id % HAIRCUTS.length], long: id % HAIRCUTS.length === 4, glasses: id % 5 === 3,
});
export function face(id, dunce = false) {
  const { hair, skin, shirt, cut, glasses: wears } = looks(id);
  const glasses = wears ? '<g fill="none" stroke-width="1.6"><circle cx="18.500" cy="33" r="4.300"/><circle cx="29.500" cy="33" r="4.300"/><path d="M22.800 33h2.400"/></g>' : '';
  const box = el('span', '', { className: 'tete' + (dunce ? ' ane' : '') });
  box.innerHTML = `<svg viewBox="0 0 48 54" aria-hidden="true">${EARS}
<g stroke="${INK}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"><path d="M7 53Q7 44 24 44T41 53z" fill="${shirt}"/>
<circle cx="24" cy="32" r="14" fill="${skin}"/><path d="${cut}" fill="${hair}"/>${glasses}
<path class="sourire" d="M19.500 39Q24 43 28.500 39" fill="none"/><path class="moue" d="M19.500 41Q24 37.500 28.500 41" fill="none"/></g>
<g fill="${INK}"><circle cx="18.500" cy="33" r="1.800"/><circle cx="29.500" cy="33" r="1.800"/></g></svg>`;
  return box;
}

// Il louche sur la copie du voisin : tout le jeu est là.
export const DUNCE = `<svg class="cancre" viewBox="0 0 260 176" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
<g class="oreille gauche"><path d="M98 62Q42 44 46 4Q96 12 114 52z" fill="#a49db3"/><path d="M92 50Q62 38 60 18Q88 26 101 46z" fill="#f3a5b5" stroke="none"/></g>
<g class="oreille droite"><path d="M162 62Q218 44 214 4Q164 12 146 52z" fill="#a49db3"/><path d="M168 50Q198 38 200 18Q172 26 159 46z" fill="#f3a5b5" stroke="none"/></g>
<path d="M58 118a13 15 0 0 1 6-27zM202 118a13 15 0 0 0-6-27z" fill="#f2b88c"/>
<path d="M62 104Q62 46 130 46T198 104Q198 176 130 176T62 104z" fill="#ffd0a6"/>
<path d="M60 102L62 66L84 74L94 40L116 60L134 32L150 58L176 42L180 72L199 68L200 102Q184 78 130 80T60 102z" fill="#e2662c"/>
<g fill="#fff"><circle cx="104" cy="112" r="19"/><circle cx="156" cy="112" r="19"/></g>
<path d="M86 86Q102 78 118 88M142 82Q160 72 176 84" fill="none"/>
<path d="M124 130Q131 138 138 129" fill="none"/><path d="M104 146Q132 164 160 142" fill="none"/></g>
<path d="M134 154Q138 168 150 164T152 147z" fill="#ee5d6c" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
<g class="pupilles" fill="${INK}"><circle cx="104" cy="113" r="8"/><circle cx="156" cy="113" r="8"/></g>
<g fill="#d9793e"><circle cx="80" cy="134" r="2.500"/><circle cx="88" cy="140" r="2.500"/><circle cx="78" cy="144" r="2.500"/><circle cx="180" cy="132" r="2.500"/><circle cx="173" cy="139" r="2.500"/><circle cx="183" cy="142" r="2.500"/></g></svg>`;
export const HANDS = `<svg class="mains" viewBox="0 0 260 34" aria-hidden="true"><g fill="#ffd0a6" stroke="${INK}" stroke-width="5" stroke-linejoin="round">
${[14, 31, 48, 194, 211, 228].map((x) => `<rect x="${x}" y="3" width="17" height="27" rx="8.500"/>`).join('')}</g></svg>`;

// La classe : chaque tête s'allume quand le joueur a répondu.
export function classroom(players, done, me) {
  const box = el('ul', '', { className: 'classe' + (players.length > 6 ? ' nombreuse' : '') });
  box.style.setProperty('--col', players.length > 6 ? Math.ceil(players.length / 2) : players.length);
  box.append(...players.map((p) => {
    const item = el('li', '', { className: done.has(p.id) ? 'fait' : '' });
    item.dataset.id = p.id;
    item.append(face(p.id, p.step === 0), el('span', p.id === me ? 'Toi' : p.name, { className: 'nom' }));
    return item;
  }));
  return box;
}

// L'échelle reste en place : seules les têtes se déplacent, d'un barreau à l'autre.
export function ladder(players, me) {
  const root = el('div', '', { className: 'echelle' }), rungs = el('ol', '');
  rungs.append(...Array.from({ length: TOP + 1 }, (_, i) => TOP - i).map((n) => {
    const kind = n === TOP ? 'haut' : n === 0 ? 'coin' : LANDINGS.includes(n) ? 'palier' : '';
    const rung = el('li', '', { className: kind });
    rung.append(el('b', n || 'Coin'), ...(kind === 'palier' ? [el('small', 'palier')] : []));
    return rung;
  }));
  const tokens = players.map((p) => {
    const token = el('div', '', { className: 'grimpeur' + (p.id === me ? ' moi' : '') });
    token.append(face(p.id), el('span', p.id === me ? 'Toi' : p.name, { className: 'nom' }));
    return token;
  });
  root.append(rungs, ...tokens);
  let before = null;
  function place(steps) {
    steps.forEach((n, id) => {
      const mates = steps.flatMap((s, other) => (s === n ? [other] : [])), token = tokens[id];
      token.style.setProperty('--n', n);
      token.style.setProperty('--x', (mates.indexOf(id) + 0.5) / mates.length);
      token.style.setProperty('--slot', 1 / mates.length);
      token.classList.toggle('serres', mates.length > 3 && mates.length < 7);
      token.classList.toggle('foule', mates.length > 6);
      token.classList.toggle('grimpe', before !== null && n > before[id]);
      token.classList.toggle('chute', before !== null && n < before[id]);
      token.querySelector('.tete').classList.toggle('ane', n === 0);
    });
    [...rungs.children].forEach((rung, i) => rung.classList.toggle('occupe', steps.includes(TOP - i)));
    before = steps;
  }
  return { root, place };
}

// Le bulletin de fin de partie, avec l'appréciation du professeur.
const REMARKS = [
  [10, 'Félicitations ! Aucune idée personnelle.'], [8, 'Si près du but. Trop d’imagination.'],
  [6, 'Copie bien, mais pas encore assez.'], [3, 'A encore ses propres idées. Inquiétant.'], [0, 'Au coin, avec les oreilles.'],
];
export function report(players, me) {
  const list = el('ol', '', { className: 'game-cancre-bulletin' });
  list.append(...[...players].sort((a, b) => b.step - a.step).map((p) => {
    const row = el('li', '', { className: p.id === me ? 'moi' : '' }), text = el('div', '');
    text.append(el('b', p.name), el('em', REMARKS.find(([from]) => p.step >= from)[1]));
    row.append(face(p.id, p.step === 0), text, el('strong', `${p.step}/${TOP}`));
    return row;
  }));
  return list;
}
// Le parcours du joueur dans la barre du haut : dix barreaux couchés, les paliers plus hauts.
export function progress(step) {
  const box = el('span', '', { className: 'parcours' });
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `Tu es sur la marche ${step} sur ${TOP}`);
  box.append(...Array.from({ length: TOP }, (_, i) => el('i', '', {
    className: [i < step ? 'fait' : '', LANDINGS.includes(i + 1) || i + 1 === TOP ? 'palier' : ''].join(' ').trim(),
  })));
  return box;
}
