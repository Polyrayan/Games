// « Le Cancre » : il ne faut pas répondre juste, il faut répondre comme les autres.
// La réponse majoritaire fait monter d'une marche, les autres retombent à leur dernier palier.
// Égalité en tête : personne ne monte, mais les minoritaires retombent. Tous différents : rien ne bouge.
import { clean, groupAnswers } from './answers.js';
import { QUESTIONS } from './questions.js';

export const TOP = 10, LANDINGS = [0, 3, 6, 8], ROUNDS = 40;
export const WRITE_MS = 60000, JUDGE_MS = 30000, CLAIM_MS = 20000;
const READY_MS = 9000, NETWORK_MS = 1500, BEAT_MS = 700;

// Rythme de la révélation, partagé avec l'écran : une voix à la fois, puis une marche à la fois.
export const REVEAL = { intro: 1500, voice: 750, slow: 1300, verdict: 2800, step: 550, result: 4500, tie: 6000 };
export const floorOf = (step) => LANDINGS.findLast((l) => l <= step);
const longest = (moves) => Math.max(0, ...moves.map((m) => Math.abs(m.to - m.from)));
// Rien à montrer sur l'échelle : l'explication reste affichée à la place.
export const still = (s) => s.best === null && !longest(s.moves);
const revealMs = (s) => REVEAL.intro + s.voices.reduce((sum, v) => sum + v.ms, 0)
  + (still(s) ? REVEAL.tie : REVEAL.verdict + longest(s.moves) * REVEAL.step + REVEAL.result);

function phaseMs(s) {
  if (s.phase === 'ready') return READY_MS;
  if (s.phase === 'write') return WRITE_MS + NETWORK_MS;
  if (s.phase === 'judge') return (s.claim ? CLAIM_MS : JUDGE_MS) + NETWORK_MS;
  return revealMs(s);
}
const enter = (s, { now }) => ({ ...s, until: now + phaseMs(s) });
const step = (s, ctx, kind = s.phase) => ({ state: enter(s, ctx), ev: { kind } });
const cleared = { drafts: {}, answers: {}, groups: [], claim: null, refused: [], oks: [], voices: [], moves: [], best: null };

function shuffle(list, rng) {
  return list.map((item) => ({ item, at: rng() })).sort((a, b) => a.at - b.at).map(({ item }) => item);
}
// Les questions jamais posées d'abord, puis, s'il en manque, les autres.
function pickDeck(past, rng) {
  const seen = new Set(Array.isArray(past) ? past : []), mixed = shuffle(QUESTIONS.map((_, i) => i), rng);
  const known = (i) => seen.has(QUESTIONS[i]);
  return [...mixed.filter((i) => !known(i)), ...mixed.filter(known)].slice(0, ROUNDS);
}
// Appelée à chaque étape. On retient le texte : la liste peut changer d'une version à l'autre.
export function remember(s, past) {
  if (s.phase !== 'write') return past;
  const question = QUESTIONS[s.deck[s.round]], seen = Array.isArray(past) ? past : [];
  return seen.includes(question) ? [question] : [...seen, question]; // déjà posée : le tour est fini, on recommence
}
const ask = (s, round, ctx) => step({ ...s, ...cleared, round, phase: 'write' }, ctx);

function closeAnswers(before, ctx) {
  // Temps écoulé : une réponse écrite mais pas validée compte quand même.
  const s = { ...before, answers: { ...before.drafts, ...before.answers } };
  // Mélangées : la place d'une réponse ne dit ni qui l'a écrite, ni combien ils sont.
  const groups = shuffle(groupAnswers(s.answers), ctx.rng).map((g, id) => ({ ...g, id, parts: [g] }));
  const next = { ...s, groups };
  return groups.length > 1 ? step({ ...next, phase: 'judge' }, ctx) : reveal(next, ctx);
}

// --- Litige : deux réponses veulent-elles dire la même chose ? ---
function closeClaim(s, ctx) {
  const { by, a, b, votes } = s.claim, yes = Object.values(votes).filter(Boolean).length;
  const accepted = yes >= 2 && yes > Object.keys(votes).length - yes; // jamais tout seul
  if (!accepted) return step({ ...s, claim: null, oks: [], refused: [...s.refused, by] }, ctx, 'refused');
  const [one, two] = [a, b].map((id) => s.groups.find((g) => g.id === id));
  const merged = { ...one, label: `${one.label} / ${two.label}`, members: [...one.members, ...two.members], parts: [...one.parts, ...two.parts] };
  const groups = s.groups.filter((g) => g.id !== b).map((g) => (g.id === a ? merged : g));
  const next = { ...s, groups, claim: null, oks: [] };
  return groups.length > 1 ? step(next, ctx, 'merged') : reveal(next, ctx);
}

// --- Révélation ---
// Chaque réponse gagne une voix par tour : celles qui s'arrêtent sont distancées.
function countVoices(groups) {
  const top = Math.max(0, ...groups.map((g) => g.members.length));
  return Array.from({ length: top }, (_, level) => {
    const left = groups.filter((g) => g.members.length > level);
    return left.map((g) => ({ g: g.id, pid: g.members[level], ms: level > 0 && left.length <= 2 ? REVEAL.slow : REVEAL.voice }));
  }).flat();
}
function reveal(s, ctx) {
  const top = Math.max(0, ...s.groups.map((g) => g.members.length));
  const first = s.groups.filter((g) => g.members.length === top);
  const best = top > 1 && first.length === 1 ? first[0] : null;
  const target = (p) => {
    if (top < 2) return p.step; // aucune réponse donnée deux fois : pas de minorité non plus
    if (!first.some((g) => g.members.includes(p.id))) return floorOf(p.step);
    return best ? p.step + 1 : p.step;
  };
  const moves = s.players.map((p) => ({ from: p.step, to: target(p) }));
  return step({
    ...s, phase: 'reveal', claim: null, moves, best: best?.id ?? null, voices: countVoices(s.groups),
    players: s.players.map((p) => ({ ...p, step: moves[p.id].to })),
  }, ctx);
}
function endRound(s, ctx) {
  const done = s.players.some((p) => p.step >= TOP) || s.round + 1 >= ROUNDS;
  return done ? { state: { ...s, phase: 'over' }, ev: { kind: 'over' } } : ask(s, s.round + 1, ctx);
}

export const create = (names, ctx) => enter({
  ...cleared, phase: 'ready', round: 0, players: names.map((name, id) => ({ id, name, step: 0 })),
  deck: pickDeck(ctx.past, ctx.rng),
}, ctx);
export const wait = (s, { now }) => ({ ms: s.until - now });
// Tout le monde a déjà parlé : inutile de redonner tout le temps.
function complete(s) {
  if (s.phase === 'write') return Object.keys(s.answers).length === s.players.length;
  return s.phase === 'judge' && (s.claim ? Object.keys(s.claim.votes) : s.oks).length === s.players.length;
}
export const revive = (s, ctx) => (complete(s) ? { ...s, until: ctx.now + BEAT_MS } : enter(s, ctx));
export function winners(s) {
  if (s.phase !== 'over') return null;
  const top = Math.max(...s.players.map((p) => p.step));
  return s.players.filter((p) => p.step === top).map((p) => p.id);
}

// Avant la révélation, un téléphone ne sait ni qui a écrit quoi, ni combien de fois.
export function view(s, pid, { now }) {
  const { deck, drafts, answers, until, claim, groups, ...visible } = s;
  // Chacun relit sa propre orthographe : celle d'un autre trahirait qu'ils sont plusieurs.
  const labelFor = (g) => g.parts.map((p) => (p.members.includes(pid) ? answers[pid] : p.label)).join(' / ');
  return {
    ...visible, question: QUESTIONS[deck[s.round]], placed: Object.keys(answers).map(Number), answer: answers[pid] ?? null,
    draft: drafts[pid] ?? '', writing: Object.keys(drafts).map(Number), left: Math.max(0, until - now - NETWORK_MS),
    mine: groups.find((g) => g.members.includes(pid))?.id ?? null,
    groups: s.phase === 'judge' ? groups.map((g) => ({ id: g.id, label: labelFor(g) })) : groups.map(({ parts, ...g }) => g),
    claim: claim && { by: claim.by, a: claim.a, b: claim.b, voted: Object.keys(claim.votes).map(Number) },
  };
}

function answer(s, pid, m, ctx) {
  const text = clean(m.text);
  if (!text || Object.hasOwn(s.answers, pid)) return null;
  const answers = { ...s.answers, [pid]: text }, all = Object.keys(answers).length === s.players.length;
  return { state: { ...s, answers, until: all ? ctx.now + BEAT_MS : s.until }, tell: { t: 'answer', who: pid }, except: pid, keepTimer: !all };
}
// Le brouillon survit à une coupure de réseau. Les autres savent qui écrit, jamais quoi.
function sketch(s, pid, m) {
  if (typeof m.text !== 'string' || Object.hasOwn(s.answers, pid)) return null;
  const { [pid]: old, ...others } = s.drafts, text = clean(m.text);
  const changed = Boolean(text) !== Object.hasOwn(s.drafts, pid);
  return {
    state: { ...s, drafts: text ? { ...others, [pid]: text } : others }, keepTimer: true,
    ...(changed ? { tell: { t: 'writes', who: pid, on: Boolean(text) }, except: pid } : {}),
  };
}
function judge(s, pid, m, ctx) {
  if (s.claim) {
    if (m.t !== 'vote' || typeof m.yes !== 'boolean' || Object.hasOwn(s.claim.votes, pid)) return null;
    const votes = { ...s.claim.votes, [pid]: m.yes }, all = Object.keys(votes).length === s.players.length;
    return { state: { ...s, claim: { ...s.claim, votes }, until: all ? ctx.now + BEAT_MS : s.until }, tell: { t: 'vote', who: pid }, except: pid, keepTimer: !all };
  }
  if (m.t === 'ok' && !s.oks.includes(pid)) {
    const oks = [...s.oks, pid], all = oks.length === s.players.length;
    return { state: { ...s, oks, until: all ? ctx.now + BEAT_MS : s.until }, tell: { t: 'ok', who: pid }, except: pid, keepTimer: !all };
  }
  const known = (id) => s.groups.some((g) => g.id === id);
  // Une demande refusée par question et par joueur, sinon la partie s'enlise.
  if (m.t !== 'claim' || m.a === m.b || !known(m.a) || !known(m.b) || s.refused.includes(pid)) return null;
  return step({ ...s, claim: { by: pid, a: m.a, b: m.b, votes: { [pid]: true } } }, ctx, 'claim');
}
export function receive(s, pid, m, ctx) {
  if (s.phase === 'write' && m.t === 'answer') return answer(s, pid, m, ctx);
  if (s.phase === 'write' && m.t === 'draft') return sketch(s, pid, m);
  return s.phase === 'judge' ? judge(s, pid, m, ctx) : null;
}
export function timeout(s, ctx) {
  if (s.phase === 'ready') return ask(s, 0, ctx);
  if (s.phase === 'write') return closeAnswers(s, ctx);
  if (s.phase === 'judge') return s.claim ? closeClaim(s, ctx) : reveal(s, ctx);
  return endRound(s, ctx);
}
