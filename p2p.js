// Liaison directe entre deux navigateurs (WebRTC DataChannel), sans serveur de jeu.
// L'offre et la réponse WebRTC sont échangées à la main par les joueurs (deux codes à copier-coller).
// Les serveurs STUN ne servent qu'à découvrir l'adresse publique de chaque appareil :
// aucune donnée de partie n'y transite. Sans eux, seule une liaison sur le même réseau local aboutit.
const RTC_CONFIG = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
};
const ICE_WAIT_MS = 4000;
const INVITE_PREFIX = 'PAWN-INVITE.';
const REPLY_PREFIX = 'PAWN-REPONSE.';
// L'invitation voyage aussi sous forme de lien : <adresse du jeu>#invite=<code>
export const INVITE_HASH = '#invite=';
const PART_MARK = '#PARTS:';
const PART_SIZE = 16000;

export const p2pSupported = typeof RTCPeerConnection === 'function';

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}

async function pipeBytes(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Le SDP est compressé pour que le code reste court à coller dans une messagerie
async function pack(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream === 'function') {
    return 'z' + toBase64Url(await pipeBytes(bytes, new CompressionStream('deflate-raw')));
  }
  return 'j' + toBase64Url(bytes);
}

async function unpack(text) {
  let bytes = fromBase64Url(text.slice(1));
  if (text[0] === 'z') bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  else if (text[0] !== 'j') throw new Error('invalid');
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Erreurs possibles : 'wrong-kind' (l'autre type de code a été collé) ou 'invalid' (code tronqué ou abîmé)
async function readCode(raw, prefix) {
  let text = String(raw || '').replace(/\s+/g, '');
  // Un lien d'invitation complet est accepté : seul le code après #invite= compte
  const hashAt = text.indexOf(INVITE_HASH);
  if (hashAt >= 0) text = text.slice(hashAt + INVITE_HASH.length);
  if (!text.startsWith(prefix)) {
    const other = prefix === INVITE_PREFIX ? REPLY_PREFIX : INVITE_PREFIX;
    throw new Error(text.startsWith(other) ? 'wrong-kind' : 'invalid');
  }
  try {
    const payload = await unpack(text.slice(prefix.length));
    if (typeof payload?.s !== 'string') throw new Error('invalid');
    return payload;
  } catch {
    throw new Error('invalid');
  }
}

// Identifiant d'une invitation : repris dans la réponse pour reconnaître une réponse à une invitation périmée
function offerId(sdp = '') {
  return /a=ice-ufrag:(\S+)/.exec(sdp)?.[1] || '';
}

// Résumé des adresses annoncées : i = adresse locale, m = nom local masqué, s = adresse publique
function candidateSummary(sdp = '') {
  const count = { i: 0, m: 0, s: 0 };
  for (const line of sdp.split(/\r?\n/)) {
    if (!line.startsWith('a=candidate:')) continue;
    const fields = line.split(' ');
    if (fields[7] !== 'host') count.s++;
    else if (fields[4].endsWith('.local')) count.m++;
    else count.i++;
  }
  return `${count.i}i ${count.m}m ${count.s}s`;
}

// Aucune adresse trouvée : le navigateur (ou un VPN / une extension) bloque WebRTC, la liaison est impossible
function assertHasCandidates(pc) {
  if (candidateSummary(pc.localDescription?.sdp) === '0i 0m 0s') throw new Error('no-ice');
}

function waitForIce(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    const timer = setTimeout(done, ICE_WAIT_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

function createLink(pc, handlers) {
  let channel = null;
  let ended = false;
  let expectedParts = 0;
  let parts = [];

  const end = () => {
    if (ended) return;
    ended = true;
    handlers.onClose?.(link);
  };

  const link = {
    opened: false,
    send(text) {
      if (channel?.readyState !== 'open') return false;
      try {
        if (text.length <= PART_SIZE) {
          channel.send(text);
          return true;
        }
        // Les longs messages (historique d'une longue partie) sont découpés pour rester sous la limite du canal
        const pieces = [];
        let start = 0;
        while (start < text.length) {
          let stop = Math.min(start + PART_SIZE, text.length);
          const last = text.charCodeAt(stop - 1);
          if (stop < text.length && last >= 0xd800 && last <= 0xdbff) stop--; // ne pas couper une paire UTF-16
          pieces.push(text.slice(start, stop));
          start = stop;
        }
        channel.send(PART_MARK + pieces.length);
        pieces.forEach(piece => channel.send(piece));
        return true;
      } catch {
        return false;
      }
    },
    close() {
      ended = true;
      try { channel?.close(); } catch {}
      try { pc.close(); } catch {}
    },
    // Ligne de diagnostic affichée quand la liaison tarde, pour comprendre où elle bloque
    diag() {
      const local = candidateSummary(pc.localDescription?.sdp);
      const remote = candidateSummary(pc.remoteDescription?.sdp);
      return `${pc.iceConnectionState}/${pc.connectionState} · moi ${local} · ami ${remote}`;
    },
    attach(dataChannel) {
      channel = dataChannel;
      channel.onopen = () => {
        link.opened = true;
        handlers.onOpen?.(link);
      };
      channel.onclose = end;
      channel.onmessage = ({ data }) => {
        if (typeof data !== 'string') return;
        if (expectedParts) {
          parts.push(data);
          if (parts.length < expectedParts) return;
          const full = parts.join('');
          expectedParts = 0;
          parts = [];
          handlers.onMessage?.(full, link);
        } else if (data.startsWith(PART_MARK)) {
          expectedParts = Number(data.slice(PART_MARK.length)) || 0;
          parts = [];
        } else {
          handlers.onMessage?.(data, link);
        }
      };
    },
  };

  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end();
  });
  return link;
}

// Côté hôte : prépare un code d'invitation, puis accept(codeDeRéponse) termine la liaison
export async function createInvite(handlers) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const link = createLink(pc, handlers);
  try {
    link.attach(pc.createDataChannel('pawn'));
    await pc.setLocalDescription(await pc.createOffer());
    await waitForIce(pc);
    assertHasCandidates(pc);
    const id = offerId(pc.localDescription.sdp);
    const code = INVITE_PREFIX + await pack({ s: pc.localDescription.sdp });
    return {
      code,
      link,
      // Erreurs en plus de celles de readCode : 'stale' (réponse à une autre invitation) ou 'used' (réponse déjà donnée)
      async accept(replyCode) {
        const { s, o } = await readCode(replyCode, REPLY_PREFIX);
        if (o && id && o !== id) throw new Error('stale');
        if (pc.signalingState !== 'have-local-offer') throw new Error('used');
        try {
          await pc.setRemoteDescription({ type: 'answer', sdp: s });
        } catch {
          throw new Error('invalid');
        }
      },
    };
  } catch (error) {
    link.close();
    throw error;
  }
}

// Côté invité : lit le code d'invitation et produit le code de réponse à renvoyer à l'hôte
export async function answerInvite(inviteCode, handlers) {
  const { s } = await readCode(inviteCode, INVITE_PREFIX);
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const link = createLink(pc, handlers);
  try {
    pc.ondatachannel = event => link.attach(event.channel);
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: s });
    } catch {
      throw new Error('invalid');
    }
    await pc.setLocalDescription(await pc.createAnswer());
    await waitForIce(pc);
    assertHasCandidates(pc);
    const inviteId = offerId(s);
    return { code: REPLY_PREFIX + await pack({ s: pc.localDescription.sdp, o: inviteId }), inviteId, link };
  } catch (error) {
    link.close();
    throw error;
  }
}
