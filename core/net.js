// Liaison directe entre les téléphones (WebRTC). PeerJS ne sert qu'à les mettre en relation.
const PREFIX = 'la-bande-v1-', LETTERS = 'BCDFGHJKLMNPRSTVZ';
const PING_MS = 3000, DEAD_MS = 10000, RETRY_MS = 2000, OPEN_MS = 12000;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const supported = () => typeof RTCPeerConnection === 'function' && typeof Peer === 'function';

// onOpen(code), onMessage(conn, msg), onLeave(conn), onTrouble(texte)
function host({ code, resume, onOpen, onMessage, onLeave, onTrouble, onWake }) {
  let peer = null, closed = false, count = 0, tries = 0;
  const links = new Map(); // conn -> { link, seen }
  function drop(conn) {
    const entry = links.get(conn);
    if (!entry) return;
    links.delete(conn);
    entry.link.close();
    onLeave(conn);
  }
  function accept(link) {
    const conn = 'p' + ++count;
    link.on('open', () => links.set(conn, { link, seen: Date.now() }));
    link.on('data', (msg) => {
      const entry = links.get(conn);
      if (!entry) return;
      entry.seen = Date.now();
      if (msg && msg.t === 'ping') link.send({ t: 'pong' }); else onMessage(conn, msg);
    });
    link.on('close', () => drop(conn));
    link.on('error', (e) => { console.warn('Lien', e); drop(conn); });
  }
  function open() {
    if (closed) return;
    peer = new Peer(PREFIX + code);
    peer.on('open', () => { tries = 0; onOpen(code); });
    peer.on('connection', accept);
    // Les parties en cours continuent sans le service de rencontre ; on s'y rattache pour les retours.
    peer.on('disconnected', () => { if (!closed) setTimeout(() => { if (!closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, RETRY_MS); });
    peer.on('error', (e) => {
      console.warn('Hôte', e.type, e);
      if (e.type === 'unavailable-id') {
        peer.destroy();
        if (!resume) code = newCode(); // code déjà pris par une autre famille
        if (++tries > 45) { onTrouble('Ce code est occupé. Crée une nouvelle équipe.'); return; }
        setTimeout(open, resume ? RETRY_MS : 100);
      } else if (peer.destroyed) setTimeout(open, RETRY_MS);
      else if (!links.size) onTrouble('Connexion impossible. Vérifie internet, on réessaie…');
    });
  }
  let lastPulse = Date.now();
  const pulse = setInterval(() => {
    const slept = Date.now() - lastPulse > PING_MS * 2;
    lastPulse = Date.now();
    if (slept) { refresh(); return; } // le téléphone hôte dormait
    links.forEach((entry, conn) => { if (Date.now() - entry.seen > DEAD_MS) drop(conn); });
  }, PING_MS);
  // Au réveil du téléphone hôte, on laisse aux autres le temps de se manifester.
  const refresh = () => links.forEach((entry) => { entry.seen = Date.now(); });
  const wake = () => { if (!document.hidden) { refresh(); onWake(); } };
  document.addEventListener('visibilitychange', wake);
  open();
  return {
    send: (conn, msg) => { const entry = links.get(conn); if (entry && entry.link.open) entry.link.send(msg); },
    close: () => { closed = true; clearInterval(pulse); document.removeEventListener('visibilitychange', wake); if (peer) peer.destroy(); },
  };
}

// onOpen(), onMessage(msg), onLost(), onMissing()
function join({ code, onOpen, onMessage, onLost, onMissing }) {
  let peer = null, link = null, closed = false, seen = 0, pulse = null, retry = null, everOpen = false, giveUp = null;
  function lost() {
    if (closed || retry) return;
    clearInterval(pulse); clearTimeout(giveUp);
    onLost(everOpen);
    retry = setTimeout(() => { retry = null; open(); }, RETRY_MS);
    if (peer) peer.destroy();
  }
  function open() {
    if (closed) return;
    const me = peer = new Peer();
    const ifMine = (f) => (...a) => { if (me === peer && !closed) f(...a); };
    giveUp = setTimeout(ifMine(lost), OPEN_MS);
    me.on('open', ifMine(() => {
      link = me.connect(PREFIX + code, { reliable: true });
      link.on('open', ifMine(() => {
        clearTimeout(giveUp);
        everOpen = true; seen = Date.now(); onOpen();
        pulse = setInterval(() => {
          if (Date.now() - seen > DEAD_MS) lost(); else if (link.open) link.send({ t: 'ping' });
        }, PING_MS);
      }));
      link.on('data', ifMine((msg) => { seen = Date.now(); if (msg && msg.t !== 'pong') onMessage(msg); }));
      link.on('close', ifMine(lost));
      link.on('error', ifMine(lost));
    }));
    me.on('error', ifMine((e) => {
      console.warn('Invité', e.type, e);
      if (e.type === 'peer-unavailable' && !everOpen) { close(); onMissing(); return; }
      if (e.type === 'network' && link && link.open) return; // le service de rencontre seul est tombé
      lost();
    }));
  }
  function close() {
    closed = true;
    clearInterval(pulse); clearTimeout(retry); clearTimeout(giveUp);
    if (peer) peer.destroy();
  }
  open();
  return { send: (msg) => { if (link && link.open) link.send(msg); }, close };
}
export { host, join, newCode, cleanCode, supported };
