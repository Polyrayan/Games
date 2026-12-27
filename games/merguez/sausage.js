// La merguez : un dessin vectoriel dont la peau change avec la cuisson (0 crue, 1 parfaite, 2 carbonisée).
const SKINS = [[0, [233, 138, 122]], [0.6, [203, 84, 52]], [1, [158, 52, 22]], [1.3, [66, 32, 24]], [2, [34, 24, 24]]];

export function skin(cook) {
  const c = Math.min(2, Math.max(0, cook)), i = Math.max(1, SKINS.findIndex(([at]) => c <= at));
  const [[a, from], [b, to]] = [SKINS[i - 1], SKINS[i]];
  return `rgb(${from.map((v, k) => Math.round(v + ((to[k] - v) * (c - a)) / (b - a))).join(' ')})`;
}
// Cuisson d'une merguez retirée « left » ms avant la fin (3 s avant ou plus : presque crue).
export const cookOf = (left) => (left > 0 ? 1 - Math.min(1, left / 3000) * 0.9 : 2);

const BODY = 'M34 42Q100 88 166 42';
const FACES = {
  calm: '<path d="M88 72q12 9 24 0" class="line"/>',
  worried: '<ellipse cx="100" cy="76" rx="6" ry="5" fill="#2a0d14"/>',
  proud: '<path d="M84 69q16 18 32 0z" fill="#2a0d14"/>',
  dead: '<path d="M90 78q10-8 20 0" class="line"/>',
};
const EYES = '<g class="eyes"><circle cx="86" cy="56" r="9" fill="#fff"/><circle cx="114" cy="56" r="9" fill="#fff"/><circle cx="87" cy="58" r="4" fill="#2a0d14"/><circle cx="113" cy="58" r="4" fill="#2a0d14"/></g>';
const DEAD_EYES = '<path d="M80 50l12 12M92 50l-12 12M108 50l12 12M120 50l-12 12" stroke="#fff3dc" stroke-width="4" stroke-linecap="round"/>';

export function sausage({ cook = 0, face = 'calm' } = {}) {
  return `<svg class="saucisse" viewBox="0 0 200 104" aria-hidden="true" style="--skin:${skin(cook)}">
<g fill="none" stroke-linecap="round"><path d="M34 42L16 24M166 42L184 24" stroke="#2a0d14" stroke-width="15"/><path d="${BODY}" stroke="#2a0d14" stroke-width="58"/>
<path class="peau" d="M34 42L16 24M166 42L184 24" stroke-width="7"/><path class="peau" d="${BODY}" stroke-width="49"/>
<path d="M34 28Q100 72 166 28" stroke="#fff" stroke-opacity=".28" stroke-width="7"/>
<path d="M44 38l-9 24M62 48l-8 25M146 73l-8-25M165 62l-9-24" stroke="#2a0d14" stroke-opacity=".38" stroke-width="6"/></g>
${face === 'dead' ? DEAD_EYES : EYES}${FACES[face]}</svg>`;
}
