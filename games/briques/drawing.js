// Les dessins : le porteur et son sac, le tapis de paris, la rue où poussent les maisons.
import { el, plural } from '../../core/ui.js';
import { allowedBets, betsFor } from './referee.js';

// Le même pour tous, quel que soit le contenu du sac : il ne doit donner aucun indice.
export const CARRIER = `<svg class="porteur" viewBox="0 0 200 150" aria-hidden="true">
<g class="sac"><path d="M22 58Q10 128 40 138H96Q116 118 104 58Q64 40 22 58z" fill="#b98a4e" stroke="#2a0d14" stroke-width="5" stroke-linejoin="round"/>
<path d="M30 56Q18 36 40 40Q62 24 84 38Q108 34 98 56Q64 68 30 56z" fill="#d6a968" stroke="#2a0d14" stroke-width="5" stroke-linejoin="round"/>
<text x="63" y="120" text-anchor="middle" font-size="58" fill="#fff3dc" stroke="#2a0d14" stroke-width="7" paint-order="stroke">?</text></g>
<path d="M112 146V96Q116 76 138 76T166 96V146z" fill="#0e8f8a" stroke="#2a0d14" stroke-width="5" stroke-linejoin="round"/>
<path d="M98 62Q122 72 126 104" fill="none" stroke="#7a5426" stroke-width="8" stroke-linecap="round"/>
<circle cx="140" cy="52" r="27" fill="#f3b58a" stroke="#2a0d14" stroke-width="5"/>
<path d="M110 46Q112 14 140 14T170 46H180" fill="#ffc92e" stroke="#2a0d14" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
<g fill="#fff" stroke="#2a0d14" stroke-width="3"><circle cx="135" cy="54" r="7"/><circle cx="153" cy="54" r="7"/></g>
<g class="yeux" fill="#2a0d14"><circle cx="135" cy="54" r="3"/><circle cx="153" cy="54" r="3"/></g>
<path d="M136 69Q144 64 152 69" fill="none" stroke="#2a0d14" stroke-width="4" stroke-linecap="round"/></svg>`;

export const bricks = (n, fresh = 0) => Array.from({ length: n }, (_, i) => el('i', '', { className: i >= n - fresh ? 'neuve' : '' }));

// Une ligne par tranche : ses chiffres, dessous les voisins, et la tranche entière à droite.
export function betMat(game, onPick) {
  const mat = el('div', '', { className: 'tapis' }), columns = game.max / 3;
  mat.style.setProperty('--col', columns);
  if (game.duel) mat.classList.add('exacts');
  mat.append(...allowedBets(game).map((bet) => {
    const button = el('button', bet.label, { className: bet.kind, onclick: () => onPick(bet) });
    button.dataset.id = bet.id;
    button.append(el('small', game.duel ? '' : `+${bet.gain}`));
    button.setAttribute('aria-label', game.duel ? bet.label : `${bet.label}, gain ${plural(bet.gain, 'brique')}`);
    button.setAttribute('aria-pressed', 'false');
    const band = columns === 4 ? 2 : 1, row = Math.floor((bet.nums[0] - 1) / columns) * band + 1, column = (bet.nums[0] - 1) % columns + 1;
    if (bet.kind !== 'parity') {
      button.style.gridArea = {
        exact: `${row} / ${column}`, duo: `${row + 1} / ${column} / auto / span 2`, third: `${row} / ${columns + 1} / span ${band}`,
      }[bet.kind];
    }
    return button;
  }));
  return mat;
}

// « before » : les maisons telles qu'elles étaient avant les gains de ce sac.
export function street(game, me, before = false) {
  const box = el('ul', '', { className: 'rue' }), table = betsFor(game.max);
  const height = (p) => p.bricks - (before ? game.gains[p.id] ?? 0 : 0);
  const rows = Math.max(6, ...game.players.map((p) => Math.ceil(p.bricks / 4)));
  box.style.setProperty('--rangs', rows);
  box.style.setProperty('--maisons', game.players.length > 6 ? Math.ceil(game.players.length / 2) : game.players.length);
  box.append(...game.players.map((p) => {
    const li = el('li', '', { className: p.id === me ? 'moi' : '' }), gain = before ? 0 : game.gains[p.id] ?? 0;
    const bet = table.find((b) => b.id === game.bets?.[p.id]);
    const wall = el('div', '', { className: 'mur' });
    wall.append(...bricks(height(p), gain));
    li.dataset.id = p.id;
    li.append(el('em', gain ? `+${gain}` : bet?.label ?? ''), el('b', '', { className: 'toit' }), wall, el('span', p.name), el('small', height(p)));
    if (gain) li.classList.add('gagne');
    else if (bet && !before && !bet.nums.includes(game.found)) li.classList.add('perdu');
    return li;
  }));
  return box;
}
