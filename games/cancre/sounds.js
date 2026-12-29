// Les sons de la classe.
import * as Sound from '../../core/audio.js';

Sound.add({
  craie: ({ noise, t }) => [0, 0.12, 0.22].forEach((d) => noise(t + d, 0.08, 0.35, 'bandpass', 3200, 2400, 3)),
  sonnerie: ({ tone, t }) => { for (let i = 0; i < 8; i++) tone('square', i % 2 ? 1180 : 1320, i % 2 ? 1180 : 1320, t + i * 0.06, 0.07, 0.15); },
  trait: ({ noise, t }) => noise(t, 0.05, 0.12, 'bandpass', 3400, 2600, 3),
  recu: ({ tone, t }) => tone('triangle', 760, 860, t, 0.06, 0.15),
  papier: ({ noise, t }) => noise(t, 0.12, 0.3, 'highpass', 2600, 1400, 0.8),
  tampon: ({ tone, noise, t }) => { tone('sine', 150, 60, t, 0.16, 0.8); noise(t, 0.06, 0.4, 'lowpass', 900, 300); },
  presse: ({ tone, t }) => tone('square', 1300, 1000, t, 0.05, 0.2),
  tambour: ({ noise, t }) => { for (let i = 0; i < 14; i++) noise(t + i * 0.07, 0.07, 0.15 + i * 0.03, 'bandpass', 260, 180, 1.2); },
  // Chaque voix monte d'un ton : plus une réponse grimpe, plus ça monte.
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => {
    const hz = 262 * 2 ** (i / 6);
    return ['voix' + (i + 1), ({ tone, t }) => tone('triangle', hz, hz, t, 0.3, 0.6)];
  })),
  monte: ({ tone, t }) => [523, 784].forEach((hz, i) => tone('triangle', hz, hz, t + i * 0.1, 0.25, 0.4)),
  tombe: ({ tone, t }) => tone('sawtooth', 300, 110, t, 0.35, 0.3),
});
