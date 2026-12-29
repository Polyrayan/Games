// Réunit les réponses identiques à l'orthographe près. Le reste se règle au vote, entre joueurs.
export const ANSWER_MAX = 30;
const ARTICLES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'mon', 'ma', 'mes', 'son', 'sa', 'ses']);

export const clean = (raw) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, ANSWER_MAX).trim() : '');

// « Les Éléphants » et « elephant » donnent la même clé.
export function keyOf(text) {
  const words = text.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const first = words.findIndex((w, i) => !ARTICLES.has(w) || i === words.length - 1);
  return words.slice(Math.max(0, first)).map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)).join('') || text;
}

export function groupAnswers(answers) {
  const groups = new Map();
  for (const [pid, text] of Object.entries(answers)) {
    const key = keyOf(text), known = groups.get(key);
    groups.set(key, { label: known?.label ?? text, members: [...(known?.members ?? []), Number(pid)] });
  }
  return [...groups.values()];
}
