// Du micro à une note de 0 à 100. La voix normale de chacun, mesurée au début, vaut toujours 50 :
// un micro plus sensible que les autres n'avantage donc personne.
export const DEFAULT_VOICE = -32; // décibels, si la voix n'a pas pu être réglée
export const TOO_QUIET = -62; // en dessous, le réglage n'a rien entendu
export const SILENCE_DB = -100; // silence parfait : le micro dort
const BELOW_DB = 28, CEILING_DB = -6, UP_MIN = 10, UP_MAX = 24;
const SKIP_START = 5, SKIP_END = 3; // le doigt qui se pose et se lève fait du bruit

export function decibels(wave) {
  const power = wave.reduce((sum, x) => sum + x * x, 0) / wave.length;
  return power > 0 ? Math.max(SILENCE_DB, 10 * Math.log10(power)) : SILENCE_DB;
}
// Le moment le plus fort, sans se laisser piéger par un claquement isolé.
export function loudest(samples) {
  const kept = samples.slice(SKIP_START, -SKIP_END).sort((a, b) => b - a);
  return kept.length ? kept[Math.floor(kept.length * 0.1)] : SILENCE_DB;
}
export function levelFor(db, voice = DEFAULT_VOICE) {
  const span = db < voice ? BELOW_DB : Math.min(UP_MAX, Math.max(UP_MIN, CEILING_DB - voice));
  return Math.round(Math.min(100, Math.max(0, 50 + (50 * (db - voice)) / span)));
}
