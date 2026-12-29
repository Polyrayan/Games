// La salle de classe vue du fond, pour le téléviseur : le professeur, les élèves, l'horloge, les confettis.
import { el } from '../../core/ui.js';
import { EARS, INK, looks } from './drawing.js';

const LINE = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;

// Blouse, lunettes et craie. Le bras gauche écrit : le corps reste à droite des lettres et ne les cache pas.
export const TEACHER = `<svg viewBox="0 0 150 290" aria-hidden="true"><g ${LINE}>
<path d="M66 230V276H48M98 230V276H116" fill="none" stroke-width="9"/>
<path d="M56 112Q82 98 108 112L122 236H42z" fill="#5f7fb8"/><path d="M82 108V234" fill="none"/>
<path d="M68 104L82 124L96 104z" fill="#fff"/><path d="M82 120L76 150L82 160L88 150z" fill="#d3202f"/>
<g class="bras-livre"><path d="M106 118Q132 146 118 182" fill="none" stroke-width="20"/><path d="M106 118Q132 146 118 182" fill="none" stroke="#5f7fb8" stroke-width="13"/>
<path d="M96 172L134 166L138 206L100 212z" fill="#d3202f"/><path d="M103 176L131 172" stroke="#fff" fill="none"/></g>
<g class="tete-prof"><circle cx="82" cy="18" r="13" fill="#b9bccb"/><circle cx="82" cy="62" r="35" fill="#f6c79f"/>
<path d="M47 62Q42 24 82 24T117 62Q108 42 82 42T47 62z" fill="#b9bccb"/>
<g fill="#fff"><circle cx="67" cy="64" r="12"/><circle cx="97" cy="64" r="12"/></g><path d="M79 63h6" fill="none"/>
<path d="M79 76Q82 80 86 76" fill="none"/><path class="bouche" d="M70 86Q82 94 94 86" fill="none"/></g></g>
<g class="yeux-prof" fill="${INK}"><circle cx="65" cy="65" r="4.500"/><circle cx="95" cy="65" r="4.500"/></g>
<g class="bras-craie" ${LINE}><path d="M60 120Q30 116 18 78" fill="none" stroke-width="20"/><path d="M60 120Q30 116 18 78" fill="none" stroke="#5f7fb8" stroke-width="13"/>
<circle cx="16" cy="70" r="10" fill="#f6c79f"/><path d="M12 62L4 50" stroke="#fff" stroke-width="7"/></g></svg>`;

const HEAD = 'translate(14.400 -9) scale(1.900)'; // la tête des téléphones, agrandie sur les épaules
function drawPupil(id) {
  const { hair, skin, shirt, cut, long, glasses } = looks(id);
  const nape = long ? 'M9 32A15 15 0 0 1 39 32V48H9z' : 'M9.500 32A14.500 14.500 0 0 1 38.500 32Q38 43 24 43T9.500 32z';
  const arm = (d, name) => `<g class="${name}"><path d="${d}" fill="none" stroke-width="17"/><path d="${d}" fill="none" stroke="${shirt}" stroke-width="10"/></g>`;
  return `<svg viewBox="0 0 120 150" aria-hidden="true">
<g ${LINE}><path d="M4 98L16 84H104L116 98z" fill="#e9b777"/><path d="M4 98H116V106H4z" fill="#c98a4c"/></g>
<g class="corps"><g ${LINE}>
<g class="leve">${arm('M88 90Q102 66 97 36', 'manche-bras')}<circle cx="97" cy="24" r="8.500" fill="${skin}"/></g>
<g class="ecrire">${arm('M90 94Q108 96 104 84', 'manche-bras')}<path d="M104 84L112 64" stroke="#ffc21f" stroke-width="6"/><circle cx="104" cy="84" r="7" fill="${skin}"/></g>
<g class="joie">${arm('M34 92Q14 70 20 40', 'manche-bras')}<circle cx="21" cy="30" r="8.500" fill="${skin}"/>${arm('M86 92Q106 70 100 40', 'manche-bras')}<circle cx="99" cy="30" r="8.500" fill="${skin}"/></g>
<path d="M28 146Q24 80 60 80T92 146z" fill="${shirt}"/></g>
<g transform="${HEAD}">${EARS}<g stroke="${INK}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">
<circle cx="24" cy="32" r="14" fill="${skin}"/><path d="${cut}" fill="${hair}"/><path class="dos" d="${nape}" fill="${hair}"/>
<g class="face">${glasses ? '<g fill="none" stroke-width="1.600"><circle cx="18.500" cy="33" r="4.300"/><circle cx="29.500" cy="33" r="4.300"/></g>' : ''}
<path class="sourire" d="M18 38Q24 46 30 38z" fill="#fff"/><path class="moue" d="M19.500 41Q24 37.500 28.500 41" fill="none"/>
<g fill="${INK}" stroke="none"><circle cx="18.500" cy="33" r="1.900"/><circle cx="29.500" cy="33" r="1.900"/></g></g></g></g></g>
<g ${LINE}><path d="M26 104V148M94 104V148" stroke-width="7" stroke="#7a4a22" fill="none"/><rect x="20" y="104" width="80" height="24" rx="6" fill="#d99b5b"/></g></svg>`;
}

// Un élève sur sa chaise, de dos. Ses états sont des classes : pense, ecrit, pret, face, gagne, perdu, ane.
export function pupil({ id, name }) {
  const seat = el('div', '', { className: 'eleve' });
  seat.innerHTML = drawPupil(id);
  const status = el('span', '', { className: 'etat' });
  seat.append(el('i', '', { className: 'faisceau' }), el('span', name, { className: 'plaque' }), status, el('b', '+1', { className: 'point' }));
  const set = (names, label = '') => {
    seat.className = ['eleve', ...names].join(' ');
    status.textContent = label;
  };
  const hop = () => { seat.classList.remove('vote'); void seat.offsetWidth; seat.classList.add('vote'); }; // relance l'animation
  return { seat, set, hop };
}

const PAPERS = ['#ffd23f', '#e5383b', '#2f6fed', '#2a9d62', '#ff7dac', '#ffffff'], CONFETTI = 90;
export function confetti() {
  const box = el('div', '', { className: 'confettis' });
  box.append(...Array.from({ length: CONFETTI }, (_, i) => {
    const bit = el('i', '');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${PAPERS[i % PAPERS.length]};animation-delay:${Math.random() * 1.6}s;animation-duration:${2.4 + Math.random() * 2}s;--vire:${Math.random() * 16 - 8}vw`;
    return bit;
  }));
  return box;
}
