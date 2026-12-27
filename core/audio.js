// Tous les sons sont fabriqués par le navigateur : aucun fichier à charger.
// Un jeu ajoute les siens avec Sound.add({ nom: ({ tone, noise, crowd, t }) => ... }).
let ctx, master, musicBus, noiseBuf, timer = null, step = 0, nextAt = 0, bpm = 108, musicOn = true;

function unlock() {
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.3; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch((e) => console.warn('Son bloqué', e));
}

function env(t, peak, attack, dur, out = master) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(out);
  return g;
}
function tone(type, from, to, t, dur, peak, out) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(env(t, peak, 0.005, dur, out));
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(t, dur, peak, type, from, to, q = 1, attack = 0.003, out) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  s.connect(f); f.connect(env(t, peak, attack, dur, out));
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// Une foule : plusieurs voix désaccordées passées dans deux « formants » de voyelle.
function crowd({ voices, base, spread, glide, dur, peak, f1, f2 }) {
  const t = ctx.currentTime, out = env(t, peak, 0.12, dur);
  const filters = [f1, f2].map(([a, b]) => {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(a, t);
    f.frequency.linearRampToValueAtTime(b, t + dur * 0.4);
    f.connect(out);
    return f;
  });
  for (let i = 0; i < voices; i++) {
    const o = ctx.createOscillator(), hz = base * (1 + Math.random() * spread), at = t + Math.random() * 0.12;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz, at);
    o.frequency.linearRampToValueAtTime(hz * glide, t + dur);
    filters.forEach((f) => o.connect(f));
    o.start(at); o.stop(t + dur + 0.05);
  }
}

// Sons communs à tous les jeux.
const SOUNDS = new Map(Object.entries({
  clap: ({ t }) => [0, 0.012, 0.026].forEach((d) => noise(t + d, 0.13, 0.8, 'bandpass', 1500, 1100, 1.2)),
  boo: () => crowd({ voices: 14, base: 115, spread: 0.7, glide: 0.72, dur: 1.7, peak: 1.3, f1: [330, 300], f2: [760, 640] }),
  yeah: ({ t }) => {
    crowd({ voices: 14, base: 190, spread: 0.9, glide: 1.12, dur: 1.2, peak: 1, f1: [420, 780], f2: [2000, 1250] });
    noise(t, 1.2, 0.16, 'highpass', 2200, 1800, 0.5, 0.1);
  },
  alarm: ({ t }) => [0, 0.18, 0.36, 0.54].forEach((d, i) =>
    tone('sawtooth', i % 2 ? 740 : 554, i % 2 ? 740 : 554, t + d, 0.17, 0.3)),
}));
const add = (sounds) => Object.entries(sounds).forEach(([name, make]) => SOUNDS.set(name, make));
function play(name) {
  if (ctx && SOUNDS.has(name)) SOUNDS.get(name)({ tone, noise, crowd, t: ctx.currentTime });
}

// Boucle disco : grosse caisse, charleston, basse en octaves.
const BASS = [110, 110, 87.31, 98];
function schedule() {
  while (nextAt < ctx.currentTime + 0.12) {
    const eighth = 30 / bpm, root = BASS[Math.floor(step / 8) % 4];
    if (step % 2 === 0) tone('sine', 140, 45, nextAt, 0.2, 0.9, musicBus);
    else noise(nextAt, 0.07, 0.4, 'highpass', 7000, 7000, 1, 0.003, musicBus);
    if (step % 4 === 2) noise(nextAt, 0.12, 0.35, 'bandpass', 1800, 1400, 1, 0.003, musicBus);
    const hz = step % 2 ? root * 2 : root;
    tone('sawtooth', hz, hz, nextAt, eighth * 0.8, 0.2, musicBus);
    nextAt += eighth; step++;
  }
}
function startMusic() {
  if (!ctx || timer || !musicOn) return;
  nextAt = ctx.currentTime + 0.05; step = 0;
  timer = setInterval(schedule, 40);
}
function stopMusic() { clearInterval(timer); timer = null; }
function toggleMusic() {
  musicOn = !musicOn;
  if (musicOn) startMusic(); else stopMusic();
  return musicOn;
}
const setTempo = (value) => { bpm = Math.min(Math.max(value, 60), 170); };

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  (document.hidden ? ctx.suspend() : ctx.resume()).catch((e) => console.warn('Son', e));
});
export { unlock, add, play, startMusic, stopMusic, toggleMusic, setTempo };
