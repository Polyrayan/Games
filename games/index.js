// Catalogue des jeux. Ajouter un jeu : créer games/<id>/ puis une ligne ici (voir games/README.md).
export const GAMES = [
  { id: 'piste', emoji: '🕺', name: 'Sur la piste !', pitch: 'Refais la chorégraphie, ajoute un mouvement.', music: true },
  { id: 'merguez', emoji: '🌭', name: 'À point !', pitch: 'Retire ta merguez juste avant qu’elle ne brûle.' },
  { id: 'mamie', emoji: '👵', name: 'Chut, Mamie dort !', pitch: 'Fais plus de bruit que les autres, sans la réveiller.' },
  { id: 'patate', emoji: '🥔', name: 'La patate chaude', pitch: 'Refile-la avant qu’elle n’explose.' },
  { id: 'briques', emoji: '🧱', name: 'Plein le sac !', pitch: 'Devine combien de briques les autres cachent, et bâtis ta maison.' },
  { id: 'cancre', emoji: '✏️', name: 'Le Cancre', pitch: 'Ne réponds pas juste : réponds comme les autres.' },
];

export async function loadReferees() {
  const modules = await Promise.all(GAMES.map((g) => import(`./${g.id}/referee.js`)));
  return Object.fromEntries(GAMES.map((g, i) => [g.id, modules[i]]));
}

function loadStyle(id) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(`./${id}/style.css`, import.meta.url).href;
    link.onload = resolve;
    link.onerror = () => { link.remove(); reject(new Error('Style introuvable : ' + id)); };
    document.head.append(link);
  });
}
const views = new Map(); // un jeu n'est téléchargé qu'une fois
export function loadView(id) {
  if (!views.has(id)) {
    const loading = Promise.all([import(`./${id}/view.js`), loadStyle(id)]).then(([view]) => view);
    views.set(id, loading);
    loading.catch(() => views.delete(id)); // un échec réseau pourra être retenté
  }
  return views.get(id);
}
