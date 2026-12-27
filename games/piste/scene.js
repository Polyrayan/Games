// Le décor et le danseur, dessinés en SVG.
const COLORS = ['#ffc92e', '#ff8fa8', '#0e8f8a', '#fff3dc'];
const color = (r, c) => COLORS[(r * 3 + c + Math.floor(Math.random() * 2)) % 4];

function tiles() {
  const rows = [[296, 312], [312, 334], [334, 364], [364, 404]], cols = 18, out = [];
  const x = (y, c) => 150 + (c - cols / 2) * (y - 210) * 0.62;
  rows.forEach(([a, b], r) => {
    for (let c = 0; c < cols; c++) {
      const pts = [[x(a, c), a], [x(a, c + 1), a], [x(b, c + 1), b], [x(b, c), b]].map((p) => p.join()).join(' ');
      out.push(`<polygon points="${pts}" fill="${color(r, c)}" stroke="#2a0d14" stroke-width="2"/>`);
    }
  });
  return out.join('');
}
const limb = (x, y1, y2, w, fill) =>
  `<path d="M${x} ${y1}V${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`;
const arm = (side, x, fill) => `<g class="a${side}">${limb(x, 152, 197, 19, fill)}<g class="f${side}">
  ${limb(x, 197, 226, 17, fill)}<circle cx="${x}" cy="240" r="10" fill="#8a4b2d"/></g></g>`;
const leg = (side, x, fill, toe) => `<g class="l${side}">${limb(x, 225, 273, 22, fill)}<g class="k${side}">
  <path d="M${x - 10} 270h20l7 44h-34z" fill="${fill}"/><path d="M${x - 14} 314h28l${toe} 10h-28z" fill="#2a0d14"/></g></g>`;

const SCENE = `<svg viewBox="-40 -90 380 480" preserveAspectRatio="xMidYMax meet" aria-hidden="true" fill="none">
  <rect x="-600" y="-600" width="1500" height="1400" fill="#f2542d"/>
  <path d="M150 -30L-190 300H60zM150 -30L240 300H490z" fill="#ff7a45"/>
  <rect x="-600" y="280" width="1500" height="300" fill="#2a0d14"/>
  <g class="floor">${tiles()}</g>
  <g class="dancer"><g class="body"><g class="turn">
    ${leg('l', 138, '#e9dcc3', -6)}${leg('r', 162, '#fffaf0', 6)}
    <path d="M116 146q34-14 68 0l-8 86h-52z" fill="#fffaf0"/>
    <path d="M116 146l8 86h14l-6-90z" fill="#e9dcc3"/>
    <path d="M136 141l14 44 14-44z" fill="#d93f1f"/><path d="M143 141l7 22 7-22z" fill="#8a4b2d"/>
    <circle cx="150" cy="167" r="4" fill="#ffc92e"/><path d="M125 222h50v9h-50z" fill="#2a0d14"/>
    ${arm('l', 122, '#e9dcc3')}${arm('r', 178, '#fffaf0')}
    <circle cx="150" cy="92" r="43" fill="#2a0d14"/><path d="M118 72q14-20 38-20" stroke="#5a2a33" stroke-width="5" stroke-linecap="round"/>
    <path d="M143 124h14v18h-14z" fill="#6f3a22"/>
    <path d="M127 92q0-14 23-14t23 14v16q0 24-23 24t-23-24z" fill="#8a4b2d"/>
    <path d="M126 94h21v7q-2 8-10 8t-11-8zM153 94h21v7q-3 8-11 8t-10-8z" fill="#ffc92e"/><path d="M146 96h8" stroke="#ffc92e" stroke-width="3"/>
    <path class="smile" d="M140 117q10 11 20 0z" fill="#fff"/>
    <path class="sad" d="M141 124q9-9 18 0" stroke="#2a0d14" stroke-width="4" stroke-linecap="round"/>
  </g></g></g></svg>`;

// Dessine le danseur dans « box » et renvoie la fonction qui le fait bouger.
export function drawScene(box) {
  box.insertAdjacentHTML('afterbegin', SCENE);
  const dancer = box.querySelector('.dancer'), floor = [...box.querySelectorAll('.floor polygon')];
  let timer = null;
  return function pose(name, ms = 340) {
    clearTimeout(timer);
    dancer.setAttribute('class', 'dancer');
    void dancer.getBoundingClientRect(); // relance l'animation si la pose est la même
    dancer.setAttribute('class', 'dancer ' + name);
    timer = setTimeout(() => dancer.setAttribute('class', 'dancer'), ms);
    floor.forEach((p, i) => p.setAttribute('fill', color(i % 4, i)));
  };
}
