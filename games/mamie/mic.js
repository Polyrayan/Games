// Le micro : ouvert pendant la partie, relâché dès qu'on la quitte. Rien n'est enregistré ni envoyé.
import { decibels } from './loudness.js';

const SAMPLE_MS = 30;

export function createMic() {
  let stream = null, audio = null, analyser = null, opening = null, epoch = 0;
  const alive = () => Boolean(stream) && stream.getTracks().every((t) => t.readyState === 'live');

  async function connect() {
    const mine = ++epoch;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Micro indisponible (page non sécurisée ?)');
    // Sans ces réglages, le téléphone remonterait les murmures et baisserait les cris.
    const fresh = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false } });
    if (mine !== epoch) { fresh.getTracks().forEach((t) => t.stop()); throw new Error('Micro refermé entre-temps'); }
    stream = fresh;
    audio = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    analyser = audio.createAnalyser();
    analyser.fftSize = 2048;
    audio.createMediaStreamSource(stream).connect(analyser);
    wake();
  }
  // iOS endort parfois le son : on le réveille à chaque appui. Sans attendre, car la réponse peut ne jamais venir.
  function wake() {
    if (audio && audio.state !== 'running') audio.resume().catch((e) => console.warn('Micro endormi', e));
  }
  function open() {
    if (alive()) { wake(); return Promise.resolve(); }
    if (!opening) {
      close();
      const mine = opening = connect().finally(() => { if (opening === mine) opening = null; });
    }
    return opening;
  }
  function close() {
    epoch++; opening = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (audio) audio.close().catch((e) => console.warn('Micro', e));
    stream = audio = analyser = null;
  }
  // Écoute jusqu'à l'appel de la fonction renvoyée, qui donne les volumes relevés.
  function listen() {
    const source = analyser, wave = new Float32Array(source.fftSize);
    let samples = [];
    const timer = setInterval(() => { source.getFloatTimeDomainData(wave); samples = [...samples, decibels(wave)]; }, SAMPLE_MS);
    return () => { clearInterval(timer); return samples; };
  }
  return { open, close, listen, alive, wake };
}
