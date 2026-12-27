// Mémoire du téléphone. En navigation privée elle peut être refusée : le jeu marche quand même.
const PREFIX = 'la-bande-';

export function load(key) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch (e) { console.warn('Non relu', key, e); return null; }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { console.warn('Non gardé', key, e); }
}
