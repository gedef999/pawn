import { ChessGame } from './chess-engine.js';
import {
  MATERIALS,
  PIECE_META,
  RANKS,
  normalizePlayer,
  getRankById,
  isRankUnlocked,
  getUnlockedRanks,
  getActiveRank,
  syncPlayerBadgeFields,
  getNextMilestone,
  recordMatchOutcome,
} from './progression.js';
import { mountHQScene, mountArenaScene, unmount3D } from './scene3d.js';
import { renderPieceSVG } from './pieces2d.js';
import { p2pSupported, createInvite, answerInvite, INVITE_HASH } from './p2p.js';
import {
  PSEUDO_MAX,
  cleanPseudo,
  pseudoProblem,
  listProfiles,
  getProfile,
  saveProfile,
  createProfile,
  setActiveProfile,
  resolveActiveProfile,
  exportProfileCode,
  restoreBackup,
} from './profiles.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const PIECE_VALUES = { p: 100, n: 310, b: 330, r: 500, q: 900, k: 20000 };
const GUEST_NAMES = ['Nova', 'Orion', 'Sacha', 'Lina', 'Milo', 'Iris', 'Nox'];
const BOT_NAMES = ['Automate I', 'Sentinelle', 'Valkyrie', 'Golem', 'Oracle', 'Aegis', 'Kronos'];
const JOIN_HINT_DIRECT = 'Coller l’invitation reçue d’un ami';

// crypto.randomUUID n'existe pas hors contexte sécurisé (page ouverte via http://192.168.x.x)
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Identité propre à chaque onglet : deux onglets d'un même navigateur (ou un onglet et sa copie)
// sont deux joueurs distincts. Elle survit au rechargement de la page mais pas à la fermeture de l'onglet.
const uid = sessionStorage.pawn_uid || (sessionStorage.pawn_uid = newId());

// Profil enregistré de cet onglet (null tant que le joueur n'a pas choisi ou créé son pseudo)
const activeProfileId = resolveActiveProfile();

const state = {
  screen: 'home',
  profileId: activeProfileId,
  player: { ...normalizePlayer(activeProfileId ? getProfile(activeProfileId) : null, uid), id: uid },
  lobby: new Map(), // Tournois ouverts annoncés par d'autres appareils : code -> { ...annonce, seen }
  previewRankId: null, // Permet d'inspecter n'importe quel grade/matière en 3D dans le QG
  room: null,
  channel: null,
  socket: null,
  relay: null, // Relais WebSocket de server.mjs : null = pas encore testé, false = jeu servi comme simples fichiers
  peers: [], // Liaisons directes WebRTC ouvertes (l'hôte est au centre et retransmet entre invités)
  pendingLink: null, // Liaison directe en cours d'établissement (codes pas encore échangés)
  pendingInvite: null, // Côté hôte : invitation en attente de réponse, réaffichée telle quelle si la fenêtre est rouverte
  game: null,
  activeMatchPlayers: [null, null], // [blancs, noirs] de la partie en cours
  selected: null,
  pendingPromotion: null,
  orientation: 'w',
  clocks: { w: null, b: null, active: null, last: Date.now() },
  timer: null,
  botTimeout: null,
  sidebarTab: 'moves',
  chat: [], // Messages de la partie en cours : { id, sender, name, text, at }
  review: null, // Relecture : { snapshot, players, winnerColor, reason, extra, ply }
};

savePlayer();

function savePlayer() {
  syncPlayerBadgeFields(state.player);
  if (state.profileId) saveProfile(state.profileId, state.player);
}

const icon = (name, size = 20) => {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    enter: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51 8.59 10.49"/>',
    arrow: '<path d="m15 18-6-6 6-6"/>',
    play: '<path d="m5 3 14 9-14 9V3z"/>',
    crown: '<path d="m2 4 3 12h14l3-12-6 5-4-7-4 7-6-5zM5 20h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    flag: '<path d="M5 22V4m0 0h11l-2 4 2 4H5"/>',
    rotate: '<path d="M20 7h-7V0M4 17h7v7M20.49 13A9 9 0 0 1 5.64 19.36L4 17M3.51 11A9 9 0 0 1 18.36 4.64L20 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H3v2a4 4 0 0 0 4 4M17 6h4v2a4 4 0 0 1-4 4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    spark: '<path d="m12 3 1.9 5.8L20 10.8l-6.1 1.9L12 18.5l-1.9-5.8L4 10.8l6.1-2z"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 3v5M9 14h.01M15 14h.01M9 17h6"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    first: '<path d="M18 17V7M6 17l6-5-6-5"/>',
    prev: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    last: '<path d="M6 17V7M18 17l-6-5 6-5"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ''}</svg>`;
};

function shell(content, screen = '', extraClass = '') {
  const activeRank = getActiveRank(state.player);
  const pMeta = PIECE_META[activeRank.piece];
  const mMeta = MATERIALS[activeRank.material];
  return `<main class="app ${screen} ${extraClass}">
    <header class="topbar">
      <button class="brand" data-home><span class="brand-mark"><span>${pMeta.glyph}</span></span><span>PAWN</span></button>
      <div class="topbar-right">
        <button class="armory-btn tourney-btn ${screen === 'tournaments' ? 'active' : ''}" data-tournaments title="Tournois ouverts en ce moment">${icon('trophy', 15)} <span>Tournois</span>${openTournaments().length ? `<small>${openTournaments().length}</small>` : ''}</button>
        <button class="armory-btn" data-armory title="Progression & Aperçu des paliers">${icon('star', 15)} <span>Progression</span> <small>${getUnlockedRanks(state.player).length}/${RANKS.length}</small></button>
        <button class="rank-pill" data-profile>
          <span class="online-dot"></span>
          <span>${escapeHtml(state.player.name)}</span>
          <em style="color:${mMeta.accent}">${mMeta.short}</em>
          <b>${state.player.elo}</b>
        </button>
      </div>
    </header>
    ${content}
    <nav class="bottom-nav">
      <button class="${screen === 'home' ? 'active' : ''}" data-home><span>${pMeta.glyph}</span><small>QG 3D</small></button>
      <button class="${screen === 'room' ? 'active' : ''}" data-room-nav>${icon('users')}<small>Salon</small></button>
      <button class="${screen === 'tournaments' ? 'active' : ''}" data-tournaments>${icon('trophy')}<small>Tournois</small></button>
      <button data-armory>${icon('star')}<small>Étoile</small></button>
      <button data-profile>${icon('user')}<small>Profil</small></button>
    </nav>
  </main>`;
}

function renderHome() {
  clearTimeout(state.botTimeout);
  clearInterval(state.timer);
  state.screen = 'home';

  const equippedRank = getActiveRank(state.player);
  const shownRank = state.previewRankId ? getRankById(state.previewRankId) : equippedRank;
  const unlocked = isRankUnlocked(state.player, shownRank);
  const isEquipped = shownRank.id === equippedRank.id;
  const pieceMeta = PIECE_META[shownRank.piece];
  const matMeta = MATERIALS[shownRank.material];

  const statusBanner = !unlocked
    ? `<div class="preview-banner locked">
        <span>${icon('lock', 13)} Aperçu : <b>${shownRank.title}</b></span>
        <button data-reset-preview>Revenir à ma pièce</button>
      </div>`
    : !isEquipped
    ? `<div class="preview-banner">
        <span><b>${shownRank.title}</b></span>
        <button class="equip-inline" data-equip="${shownRank.id}">Équiper</button>
      </div>`
    : '';

  const content = `
    <section class="hero hero-tier-${shownRank.material}">
      <div class="hero-copy">
        <h1>Votre règne<br><em style="color:${matMeta.accent}">${shownRank.material === 'immortal' ? 'domine les ombres.' : 'commence ici.'}</em></h1>

        <div class="stats-row">
          <div><small>VICTOIRES</small><strong>${state.player.wins}</strong></div>
          <div><small>TOURNOIS</small><strong>${state.player.tournamentWins}</strong></div>
          <div><small>SÉRIE SURVIE</small><strong>${state.player.bestSurvivalStreak}</strong></div>
        </div>

        <div class="actions">
          <button class="primary big" data-create>${icon('plus')}<span><b>Créer un salon</b><small>Duel, Survie ou Tournoi Suisse (2 à 8 joueurs)</small></span><i>→</i></button>
          <button class="secondary big" data-join>${icon('enter')}<span><b>Rejoindre un salon</b><small>${state.relay === false ? JOIN_HINT_DIRECT : 'Entrer un code ou ouvrir un lien d\'ami'}</small></span><i>→</i></button>
          <button class="text-action" data-local>${icon('users')} Duel local — 2 joueurs sur cet écran</button>
        </div>
      </div>

      <div class="hq-stage-wrap tier-${shownRank.material}">
        <div class="hq-canvas-holder" id="hq-3d-stage" aria-label="${shownRank.title} en 3D"></div>
        ${statusBanner}
      </div>
    </section>`;

  $('#app').innerHTML = shell(content, 'home', `bg-tier-${shownRank.material}`);
  bindCommon();

  mountHQScene($('#hq-3d-stage'), {
    piece: shownRank.piece,
    material: shownRank.material,
  });

  $('[data-create]').onclick = () => showCreate();
  $('[data-join]').onclick = showJoin;
  $('[data-local]').onclick = () => startLocal();

  $('[data-reset-preview]')?.addEventListener('click', () => {
    state.previewRankId = null;
    renderHome();
  });

  $('[data-equip]')?.addEventListener('click', e => {
    state.player.equippedRankId = e.currentTarget.dataset.equip;
    state.previewRankId = null;
    savePlayer();
    toast('Grade équipé dans votre QG !');
    renderHome();
  });
}

function modal(inner) {
  $('.modal-backdrop')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-backdrop"><section class="modal">${inner}</section></div>`);
  $('.modal-backdrop').onclick = e => { if (e.target === e.currentTarget) e.currentTarget.remove(); };
  $('[data-close]')?.addEventListener('click', () => $('.modal-backdrop')?.remove());
}

// Galerie complète des 19 grades & matières + Prochaine étape (accessible depuis le bouton en étoile dédié)
function showArmoryModal() {
  const equipped = getActiveRank(state.player);
  const milestone = getNextMilestone(state.player);
  const groups = [
    { key: 'pawn', title: 'Niveau 1 — Pion (Novice)', desc: '1 victoire par matière : Bois → Métal → Or' },
    { key: 'knight', title: 'Niveau 2 — Cavalier', desc: '3, 4 et 5 victoires cumulées (Bois → Métal → Or)' },
    { key: 'bishop', title: 'Niveau 3 — Fou', desc: '6, 7 et 8 victoires cumulées (Bois → Métal → Or)' },
    { key: 'rook', title: 'Niveau 4 — Tour', desc: '9, 10 et 11 victoires cumulées (Bois → Métal → Or)' },
    { key: 'queen', title: 'Prestige Tournoi — Reine', desc: 'Gagner 1, 2 puis 3 Tournois Suisses (les inscrits jouent avec le Pion)' },
    { key: 'king', title: 'Légende Survie — Roi & Roi Immortel', desc: '3 victoires de suite en Survie = Roi Bois, +1 par matière jusqu’au Roi Immortel (6 de suite)' },
  ];

  const nextStepHtml = `<div class="armory-milestone">
    <div>
      <span class="mission-icon" style="color:${MATERIALS[milestone.rank.material].accent}">${PIECE_META[milestone.rank.piece].glyph}</span>
      <p><small>PROCHAINE ÉTAPE</small><b>${milestone.label}</b></p>
    </div>
    <div class="progress"><i style="width:${milestone.percent}%"></i></div>
    <strong>${milestone.hint}</strong>
  </div>`;

  const rowsHtml = groups.map(g => {
    const cards = RANKS.filter(r => r.piece === g.key).map(r => {
      const unlocked = isRankUnlocked(state.player, r);
      const isEq = equipped.id === r.id;
      const m = MATERIALS[r.material];
      return `<button class="armory-card mat-border-${r.material} ${unlocked ? 'unlocked' : 'locked'} ${isEq ? 'equipped' : ''}" data-pick-rank="${r.id}">
        <div class="armory-glyph" style="color:${m.accent}">${PIECE_META[r.piece].glyph}</div>
        <b style="color:${m.accent}">${m.label}</b>
        <span>${r.title}</span>
        <small>${isEq ? '✓ ÉQUIPÉ' : unlocked ? 'Cliquer pour équiper' : `🔒 ${r.requirementText}`}</small>
      </button>`;
    }).join('');
    return `<div class="armory-section">
      <div class="armory-sec-head"><b>${g.title}</b><small>${g.desc}</small></div>
      <div class="armory-grid">${cards}</div>
    </div>`;
  }).join('');

  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow"><span></span> ${icon('star', 12)} PROGRESSION & ÉTAPES SUIVANTES</p>
    <h2>Évolution des Pièces</h2>
    <p class="modal-help">Cliquez sur n'importe quelle étape pour l'équiper ou l'observer en 3D dans votre QG.</p>
    ${nextStepHtml}
    <div class="armory-scroll">${rowsHtml}</div>`);

  $$('[data-pick-rank]').forEach(btn => {
    btn.onclick = () => {
      const r = getRankById(btn.dataset.pickRank);
      if (isRankUnlocked(state.player, r)) {
        state.player.equippedRankId = r.id;
        state.previewRankId = null;
        savePlayer();
        toast(`${r.title} équipé !`);
      } else {
        state.previewRankId = r.id;
        toast(`Aperçu 3D : ${r.title}`);
      }
      $('.modal-backdrop')?.remove();
      renderHome();
    };
  });
}

// Profil joueur + Simulateur rapide pour tester toutes les évolutions facilement
function showProfileModal() {
  const active = getActiveRank(state.player);
  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow"><span></span> PROFIL DU JOUEUR</p>
    <h2>${escapeHtml(state.player.name)}</h2>
    <p class="modal-help">Grade actif : <b style="color:${MATERIALS[active.material].accent}">${active.title}</b> · ${state.player.elo} ELO</p>
    <label class="field-label">PSEUDO AFFICHÉ EN SALON
      <input class="text-input" id="player-name-input" maxlength="${PSEUDO_MAX}" value="${escapeHtml(state.player.name)}">
    </label>
    <div class="profile-stats-box">
      <div><b>${state.player.wins}</b><small>Victoires</small></div>
      <div><b>${state.player.gamesPlayed}</b><small>Parties jouées</small></div>
      <div><b>${state.player.tournamentWins}</b><small>Tournois gagnés</small></div>
      <div><b>${state.player.bestSurvivalStreak}</b><small>Meilleure Survie</small></div>
      <div><b>${getUnlockedRanks(state.player).length}/${RANKS.length}</b><small>Pièces 3D</small></div>
    </div>
    <div class="profile-account">
      <small>PROFIL ENREGISTRÉ SUR CET APPAREIL</small>
      <p>Votre pseudo et vos stats sont gardés d’une visite à l’autre. Pour les retrouver sur un autre appareil, copiez votre code de sauvegarde, puis collez-le là-bas (« J’ai un code de sauvegarde »).</p>
      <button class="share-btn" id="backup-copy">${icon('copy', 14)} Copier mon code de sauvegarde</button>
      <textarea class="signal-box hidden" id="backup-box" readonly></textarea>
      <button class="share-btn" id="switch-player">${icon('user', 14)} Changer de joueur</button>
    </div>
    <div class="sim-box">
      <small>ATELIER DE TEST RAPIDE DES PALIERS 3D</small>
      <div class="sim-buttons">
        <button data-sim="win">+1 Victoire</button>
        <button data-sim="tourney">+1 Tournoi (Reine)</button>
        <button data-sim="survival">+1 Série Survie (Roi)</button>
        <button data-sim="immortal">Débloquer Roi Immortel</button>
        <button data-sim="reset">Réinitialiser Novice</button>
      </div>
    </div>
    <p class="modal-error hidden" id="profile-error"></p>
    <button class="primary modal-submit" id="save-profile">Enregistrer</button>`);

  $('#backup-copy').onclick = async () => {
    const box = $('#backup-box');
    box.value = exportProfileCode(state.player);
    box.classList.remove('hidden');
    await copyField(box);
  };
  $('#switch-player').onclick = () => showWelcome({ switching: true });

  $('#save-profile').onclick = () => {
    const val = cleanPseudo($('#player-name-input').value);
    // Le pseudo n'est contrôlé que s'il change : un ancien profil garde son nom actuel
    if (val !== state.player.name) {
      const problem = pseudoProblem(val, state.profileId);
      if (problem) {
        $('#profile-error').textContent = problem;
        $('#profile-error').classList.remove('hidden');
        return;
      }
      state.player.name = val;
    }
    savePlayer();
    $('.modal-backdrop')?.remove();
    if (state.screen === 'home') renderHome();
    else if (state.screen === 'room') renderRoom();
  };

  $$('[data-sim]').forEach(btn => {
    btn.onclick = () => {
      const action = btn.dataset.sim;
      if (action === 'win') {
        const unlocked = recordMatchOutcome(state.player, { won: true, mode: 'duel' });
        state.previewRankId = null;
        savePlayer();
        toast(unlocked[0] ? `Débloqué : ${unlocked[0].title} !` : `Victoires : ${state.player.wins}`);
      } else if (action === 'tourney') {
        const unlocked = recordMatchOutcome(state.player, { won: true, mode: 'swiss', tournamentWon: true });
        state.previewRankId = null;
        savePlayer();
        toast(unlocked.at(-1) ? `Débloqué : ${unlocked.at(-1).title} !` : `Tournois : ${state.player.tournamentWins}`);
      } else if (action === 'survival') {
        const nextStreak = Math.max(3, (state.player.survivalStreak || 2) + 1);
        const unlocked = recordMatchOutcome(state.player, { won: true, mode: 'hill', newSurvivalStreak: nextStreak });
        state.previewRankId = null;
        savePlayer();
        toast(unlocked.at(-1) ? `Débloqué : ${unlocked.at(-1).title} !` : `Série Survie : ${nextStreak}`);
      } else if (action === 'immortal') {
        recordMatchOutcome(state.player, { won: true, mode: 'hill', newSurvivalStreak: 6 });
        state.player.equippedRankId = 'king_immortal';
        state.previewRankId = null;
        savePlayer();
        toast('⚡ ROI IMMORTEL DÉBLOQUÉ !');
      } else if (action === 'reset') {
        state.player = normalizePlayer({ id: uid, name: state.player.name, elo: 800, wins: 0, tournamentWins: 0, survivalStreak: 0, bestSurvivalStreak: 0 }, uid);
        state.previewRankId = null;
        savePlayer();
        toast('Retour au grade Pion Novice (Bois)');
      }
      $('.modal-backdrop')?.remove();
      renderHome();
    };
  });
}

// --- Inscription et connexion des joueurs (profils enregistrés sur l'appareil) ---

// Fenêtre qui ne se ferme pas toute seule : le joueur doit aller au bout
function lockedModal(inner) {
  modal(inner);
  $('.modal-backdrop').onclick = null;
}

// Un profil est choisi : la page repart de zéro avec ce joueur (salons, liaisons et scènes d'avant sont abandonnés)
function enterProfile(profileId, { fresh = false } = {}) {
  setActiveProfile(profileId);
  if (fresh) location.replace(location.pathname);
  else location.reload();
}

// Connexion ou inscription. switching : le joueur change de profil depuis l'application (fenêtre fermable).
function showWelcome({ switching = false } = {}) {
  const profiles = listProfiles();
  const rows = profiles.map(p => `<button class="profile-row" data-profile-id="${p.profileId}">
      <span class="profile-avatar">${PIECE_META[p.piece || 'pawn'].glyph}</span>
      <span><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.rankTitle || 'Pion Novice')} · ${p.elo} ELO · ${p.wins} victoire${p.wins > 1 ? 's' : ''}</small></span>
      <i>→</i>
    </button>`).join('');

  (switching ? modal : lockedModal)(`${switching ? `<button class="modal-close" data-close>${icon('x')}</button>` : ''}
    <p class="eyebrow"><span></span> ${profiles.length ? 'CONNEXION' : 'BIENVENUE'}</p>
    <h2>${profiles.length ? 'Qui joue ?' : 'Choisissez votre pseudo'}</h2>
    <p class="modal-help">Votre pseudo et vos stats sont enregistrés sur cet appareil et retrouvés à chaque visite.</p>
    ${profiles.length ? `<div class="profile-list">${rows}</div><p class="welcome-or"><span>nouveau joueur</span></p>` : ''}
    <label class="field-label">PSEUDO
      <input class="text-input" id="welcome-name" maxlength="${PSEUDO_MAX}" placeholder="Votre pseudo" autocomplete="off">
    </label>
    <p class="modal-error hidden" id="welcome-error"></p>
    <button class="primary modal-submit" id="welcome-create">${icon('user')} Créer mon profil</button>
    <button class="text-action direct-join-link" id="welcome-restore">J’ai un code de sauvegarde</button>
    <div class="hidden" id="welcome-restore-box">
      <label class="field-label">CODE DE SAUVEGARDE
        <textarea class="signal-box" id="welcome-code" placeholder="PAWN-PROFIL…"></textarea>
      </label>
      <button class="share-btn" id="welcome-restore-go">Restaurer mon profil</button>
    </div>`);

  const error = $('#welcome-error');
  const showError = text => {
    error.textContent = text;
    error.classList.remove('hidden');
  };

  $$('[data-profile-id]').forEach(row => {
    row.onclick = () => enterProfile(row.dataset.profileId, { fresh: switching });
  });

  const create = () => {
    const name = cleanPseudo($('#welcome-name').value);
    const problem = pseudoProblem(name);
    if (problem) return showError(problem);
    enterProfile(createProfile(name), { fresh: switching });
  };
  $('#welcome-create').onclick = create;
  $('#welcome-name').onkeydown = e => { if (e.key === 'Enter') create(); };
  $('#welcome-name').focus();

  $('#welcome-restore').onclick = () => {
    $('#welcome-restore-box').classList.remove('hidden');
    $('#welcome-code').focus();
  };
  $('#welcome-restore-go').onclick = () => {
    try {
      enterProfile(restoreBackup($('#welcome-code').value), { fresh: switching });
    } catch {
      showError('Code de sauvegarde incomplet ou abîmé. Recopiez-le en entier, du début à la fin.');
    }
  };
}

// Joueur d'avant les profils (encore nommé « Novice ») : il garde sa progression et choisit son pseudo
function showPseudoPrompt(onDone) {
  lockedModal(`<p class="eyebrow"><span></span> VOTRE PROFIL</p>
    <h2>Choisissez votre pseudo</h2>
    <p class="modal-help">Vos stats actuelles sont conservées et seront retrouvées à chaque visite sous ce pseudo.</p>
    <label class="field-label">PSEUDO
      <input class="text-input" id="pseudo-name" maxlength="${PSEUDO_MAX}" placeholder="Votre pseudo" autocomplete="off">
    </label>
    <p class="modal-error hidden" id="pseudo-error"></p>
    <button class="primary modal-submit" id="pseudo-save">${icon('user')} Valider</button>`);

  const save = () => {
    const name = cleanPseudo($('#pseudo-name').value);
    const problem = pseudoProblem(name, state.profileId);
    if (problem) {
      $('#pseudo-error').textContent = problem;
      $('#pseudo-error').classList.remove('hidden');
      return;
    }
    state.player.name = name;
    savePlayer();
    $('.modal-backdrop')?.remove();
    onDone();
  };
  $('#pseudo-save').onclick = save;
  $('#pseudo-name').onkeydown = e => { if (e.key === 'Enter') save(); };
  $('#pseudo-name').focus();
}

function showCreate(presetMode = 'duel') {
  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow"><span></span> NOUVEAU SALON 3D</p><h2>Choisissez votre mode</h2>
    <div class="mode-grid">
      <label class="mode-card selected"><input type="radio" name="mode" value="duel" checked><i>♞</i><b>Duel 1v1</b><small>Vos pièces de grade face-à-face</small></label>
      <label class="mode-card"><input type="radio" name="mode" value="hill"><i>♚</i><b>Survie (Le Roi reste)</b><small>Inscrits en Pion · 3+ de suite = Roi</small></label>
      <label class="mode-card"><input type="radio" name="mode" value="swiss"><i>♛</i><b>Tournoi Suisse</b><small>Inscrits en Pion · Victoire = Reine</small></label>
    </div>
    <div class="settings-grid">
      <label>CADENCE
        <select id="time">
          <option value="180,0">Blitz · 3 + 0</option>
          <option value="180,2">Blitz · 3 + 2</option>
          <option value="600,0" selected>Rapide · 10 + 0</option>
          <option value="60,0">Bullet · 1 + 0</option>
          <option value="0,0">Sans chrono</option>
        </select>
      </label>
      <label class="round-setting hidden">RONDES SUISSES
        <select id="rounds"><option value="2">2 rondes</option><option value="3" selected>3 rondes</option><option value="5">5 rondes</option></select>
      </label>
    </div>
    <label class="toggle-row"><span><b>Handicap de temps asymétrique</b><small>Ex. 1 min contre 5 min</small></span><input type="checkbox" id="handicap"><i></i></label>
    <div class="handicap-box hidden" id="handicap-options">
      <label>TEMPS BLANCS / NOIRS
        <select id="handicap-pair">
          <option value="60,300">1 min (Blancs) contre 5 min (Noirs)</option>
          <option value="300,60">5 min (Blancs) contre 1 min (Noirs)</option>
          <option value="120,600">2 min (Blancs) contre 10 min (Noirs)</option>
        </select>
      </label>
    </div>
    <button class="primary modal-submit" id="confirm-create">${icon('plus')} Ouvrir le salon</button>`);

  $$('.mode-card').forEach(c => {
    c.onclick = () => {
      $$('.mode-card').forEach(x => x.classList.remove('selected'));
      c.classList.add('selected');
      $('.round-setting').classList.toggle('hidden', $('input', c).value !== 'swiss');
    };
  });
  if (presetMode !== 'duel') $(`.mode-card input[value="${presetMode}"]`)?.closest('.mode-card').click();
  $('#handicap').onchange = e => {
    $('#handicap-options').classList.toggle('hidden', !e.target.checked);
  };
  $('#confirm-create').onclick = () => {
    const mode = $('input[name=mode]:checked').value;
    const [base, inc] = $('#time').value.split(',').map(Number);
    const handicap = $('#handicap').checked;
    const [whiteSec, blackSec] = ($('#handicap-pair')?.value || '60,300').split(',').map(Number);
    createRoom({
      mode,
      base,
      inc,
      rounds: +($('#rounds')?.value || 3),
      handicap,
      whiteSec,
      blackSec,
    });
    $('.modal-backdrop')?.remove();
  };
}

function showJoin() {
  // Sans relais, le code à 6 caractères ne mène nulle part : on passe directement par l'invitation
  if (state.relay === false) return showDirectJoin();
  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow"><span></span> REJOINDRE</p><h2>Entrez le code du salon</h2>
    <p class="modal-help">Aucun compte requis. Rejoignez instantanément vos amis.</p>
    <input class="code-input" id="room-code" maxlength="6" placeholder="PAWN42" autocomplete="off">
    <button class="primary modal-submit" id="confirm-join">${icon('enter')} Entrer dans l'arène</button>
    <button class="text-action direct-join-link" id="direct-join">${icon('link', 15)} Rejoindre en direct avec un code d’invitation</button>`);
  $('#direct-join').onclick = () => showDirectJoin();
  $('#room-code').focus();
  $('#room-code').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  $('#confirm-join').onclick = () => {
    const code = $('#room-code').value;
    if (code.length < 4) return $('#room-code').classList.add('error');
    joinRoom(code);
    $('.modal-backdrop')?.remove();
  };
}

function roomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
}

function publicPlayerSnapshot(p = state.player) {
  syncPlayerBadgeFields(p);
  return {
    id: p.id,
    name: p.name,
    elo: p.elo,
    piece: p.piece,
    material: p.material,
    rankTitle: p.rankTitle,
    ready: true,
    wins: p.wins || 0,
    isBot: !!p.isBot,
  };
}

function createRoom(settings) {
  closeDirectLinks();
  const code = roomCode();
  const me = publicPlayerSnapshot();
  state.room = {
    code,
    host: uid,
    settings,
    players: [me],
    started: false,
    hill: { championId: uid, streak: 0, queue: [] },
    swiss: { round: 0, totalRounds: settings.rounds || 3, scores: { [uid]: 0 }, pairsPlayed: [], byes: [], pairings: [], finished: false, winnerId: null },
  };
  persistRoom();
  openChannel();
  history.replaceState({}, '', `?room=${code}`);
  renderRoom();
  announceTournament();
}

function joinRoom(code) {
  const saved = JSON.parse(localStorage.getItem(`pawn_room_${code}`) || 'null');
  state.room = saved || {
    code,
    host: 'remote',
    settings: { mode: 'duel', base: 180, inc: 0, rounds: 3 },
    players: [],
    started: false,
    hill: { championId: null, streak: 0, queue: [] },
    swiss: { round: 0, totalRounds: 3, scores: {}, pairsPlayed: [], byes: [], pairings: [], finished: false, winnerId: null },
  };
  const me = publicPlayerSnapshot();
  const existingIdx = state.room.players.findIndex(p => p.id === uid);
  if (existingIdx >= 0) {
    state.room.players[existingIdx] = { ...state.room.players[existingIdx], ...me };
  } else if (state.room.players.length < 8) {
    state.room.players.push(me);
    if (state.room.hill && state.room.hill.championId && state.room.hill.championId !== uid && !state.room.hill.queue.includes(uid)) {
      state.room.hill.queue.push(uid);
    }
    if (state.room.swiss) state.room.swiss.scores[uid] = state.room.swiss.scores[uid] ?? 0;
  }
  persistRoom();
  openChannel();
  history.replaceState({}, '', `?room=${code}`);
  broadcast('room', state.room);
  renderRoom();
}

function persistRoom() {
  if (!state.room || state.room.local) return;
  localStorage.setItem(`pawn_room_${state.room.code}`, JSON.stringify(state.room));
  localStorage.pawn_last_room = state.room.code;
}

function openChannel() {
  state.channel?.close();
  state.channel = new BroadcastChannel(`pawn_${state.room.code}`);
  state.channel.onmessage = ({ data }) => receiveMessage(data);
  openSocket(state.room.code);
  broadcast('hello', publicPlayerSnapshot());
}

function relayUrl(code) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/ws?room=${encodeURIComponent(code)}`;
}

// Le relais n'existe que si le jeu est servi par server.mjs. Sur un hébergement de simples fichiers,
// la connexion échoue : on le constate une fois au démarrage plutôt que de réessayer sans fin.
function probeRelay() {
  return new Promise(resolve => {
    let socket = null;
    const finish = available => {
      clearTimeout(timer);
      try { socket?.close(); } catch {}
      resolve(available);
    };
    const timer = setTimeout(() => finish(false), 6000);
    try {
      socket = new WebSocket(relayUrl('PROBE'));
      socket.onopen = () => finish(true);
      socket.onerror = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

function openSocket(code) {
  state.socket?.close();
  if (state.relay === false) {
    state.socket = null;
    return;
  }
  const socket = new WebSocket(relayUrl(code));
  state.socket = socket;
  socket.onmessage = event => {
    try { receiveMessage(JSON.parse(event.data)); } catch {}
  };
  socket.onopen = () => broadcast('hello', publicPlayerSnapshot());
  socket.onclose = () => {
    if (state.relay !== false && state.room?.code === code && state.socket === socket) {
      setTimeout(() => openSocket(code), 1500);
    }
  };
  socket.onerror = () => socket.close();
}

function receiveMessage(data) {
  if (!data || data.sender === uid) return;
  if (data.type === 'hello' && state.room) {
    if (data.payload && !state.room.players.some(p => p.id === data.payload.id) && state.room.players.length < 8) {
      state.room.players.push({ ...data.payload, ready: true });
      syncRoomStructures();
      persistRoom();
      if (state.screen === 'room') renderRoom();
    }
    broadcast('room', state.room);
  }
  if (data.type === 'room') {
    state.room = data.payload;
    persistRoom();
    if (state.room.started && state.room.activeMatch) {
      receiveGame();
    } else {
      renderRoom();
    }
  }
  if (data.type === 'game') {
    state.game = new ChessGame(data.payload.game);
    state.clocks = data.payload.clocks;
    if (data.payload.activeMatchPlayers) state.activeMatchPlayers = data.payload.activeMatchPlayers;
    if (state.screen !== 'game') renderGame();
    else updateGameUI();
  }
  if (data.type === 'chat' && data.payload?.text) {
    pushChatMessage({
      id: data.payload.id || `${data.sender}-${data.payload.at || Date.now()}`,
      sender: data.sender,
      name: data.payload.name || 'Joueur',
      text: String(data.payload.text).slice(0, 160),
      at: data.payload.at || Date.now(),
    });
  }
}

function broadcast(type, payload = null) {
  const message = { type, payload, sender: uid };
  const text = JSON.stringify(message);
  state.channel?.postMessage(message);
  if (state.socket?.readyState === WebSocket.OPEN) state.socket.send(text);
  state.peers.forEach(link => link.send(text));
}

// --- Tournois ouverts ---
// Chaque hôte de Tournoi Suisse annonce son salon toutes les quelques secondes : aux autres onglets du
// navigateur (BroadcastChannel) et, si le jeu est servi par server.mjs, aux autres appareils du même
// réseau (salon WebSocket « LOBBY »). Une annonce qui n'est plus renouvelée disparaît après LOBBY_TTL.
const LOBBY_CODE = 'LOBBY';
const LOBBY_TTL = 12000;
const LOBBY_TICK = 2000;
const lobbyChannel = new BroadcastChannel('pawn_lobby');
let lobbySocket = null;
let lobbyAnnounced = null; // code du tournoi annoncé en dernier
let lobbyShown = ''; // contenu de la liste affichée : on ne redessine que s'il change

function myTournamentAd() {
  const r = state.room;
  if (!r || r.local || r.host !== uid || r.settings?.mode !== 'swiss' || r.swiss?.finished) return null;
  return {
    code: r.code,
    hostName: r.players[0]?.name || state.player.name,
    players: r.players.length,
    max: 8,
    rounds: r.swiss.totalRounds,
    round: r.swiss.round || 0,
    base: r.settings.base,
    inc: r.settings.inc,
  };
}

function sendLobby(message) {
  message.sender = uid;
  lobbyChannel.postMessage(message);
  if (lobbySocket?.readyState === WebSocket.OPEN) lobbySocket.send(JSON.stringify(message));
}

function announceTournament() {
  const ad = myTournamentAd();
  if (ad) {
    lobbyAnnounced = ad.code;
    sendLobby({ type: 'tournament', ad });
  } else if (lobbyAnnounced) {
    sendLobby({ type: 'tournament-end', code: lobbyAnnounced });
    lobbyAnnounced = null;
  }
}

function receiveLobby(data) {
  if (!data || data.sender === uid) return;
  if (data.type === 'tournament' && data.ad?.code) {
    state.lobby.set(data.ad.code, { ...data.ad, host: data.sender, seen: Date.now() });
  } else if (data.type === 'tournament-end') {
    state.lobby.delete(data.code);
  } else if (data.type === 'lobby-hello') {
    announceTournament(); // un nouvel arrivant demande la liste : on répond sans attendre
  }
  refreshTournaments();
}

// Tournois des autres joueurs, encore annoncés, sauf celui dont on est déjà l'hôte
function openTournaments() {
  const limit = Date.now() - LOBBY_TTL;
  for (const [code, ad] of state.lobby) if (ad.seen < limit) state.lobby.delete(code);
  return [...state.lobby.values()]
    .filter(ad => ad.code !== state.room?.code)
    .sort((a, b) => (a.round > 0) - (b.round > 0) || b.players - a.players);
}

function openLobbySocket() {
  if (state.relay !== true || lobbySocket) return;
  const socket = new WebSocket(relayUrl(LOBBY_CODE));
  lobbySocket = socket;
  socket.onopen = () => {
    sendLobby({ type: 'lobby-hello' });
    announceTournament();
  };
  socket.onmessage = event => {
    try { receiveLobby(JSON.parse(event.data)); } catch {}
  };
  socket.onclose = () => {
    if (lobbySocket === socket) lobbySocket = null;
    setTimeout(openLobbySocket, 3000);
  };
  socket.onerror = () => socket.close();
}

function startLobby() {
  lobbyChannel.onmessage = ({ data }) => receiveLobby(data);
  sendLobby({ type: 'lobby-hello' });
  let tick = 0;
  setInterval(() => {
    if (tick++ % 2 === 0) announceTournament();
    refreshTournaments();
  }, LOBBY_TICK);
}

function lobbySignature() {
  const mine = myTournamentAd();
  return [mine, ...openTournaments()].filter(Boolean).map(ad => `${ad.code}:${ad.players}:${ad.round}`).join('|') + `|${state.relay}`;
}

function refreshTournaments() {
  if (state.screen === 'tournaments' && lobbySignature() !== lobbyShown) renderTournaments();
}

function cadenceLabel(ad) {
  return ad.base ? `${Math.round(ad.base / 60)} + ${ad.inc || 0} min` : 'Sans chrono';
}

function tournamentCard(ad, mine) {
  const started = ad.round > 0;
  const status = started ? `Ronde ${ad.round}/${ad.rounds} en cours` : 'Inscriptions ouvertes';
  const full = ad.players >= ad.max;
  return `<article class="tourney-card ${started ? 'running' : ''}">
    <div class="tourney-glyph">♛</div>
    <div class="tourney-info">
      <b>${mine ? 'Mon tournoi' : `Tournoi de ${escapeHtml(ad.hostName)}`}</b>
      <small>${ad.rounds} rondes · ${cadenceLabel(ad)} · ${ad.players}/${ad.max} joueurs</small>
      <span class="tourney-status"><i></i> ${status}</span>
    </div>
    ${mine
      ? `<button class="primary tourney-action" data-open-mine>Ouvrir mon salon</button>`
      : started || full
      ? `<button class="secondary tourney-action" disabled>${started ? 'En cours' : 'Complet'}</button>`
      : `<button class="primary tourney-action" data-join-tourney="${escapeHtml(ad.code)}">Rejoindre</button>`}
  </article>`;
}

function renderTournaments() {
  clearTimeout(state.botTimeout);
  clearInterval(state.timer);
  unmount3D();
  state.screen = 'tournaments';
  lobbyShown = lobbySignature();

  const mine = myTournamentAd();
  const others = openTournaments();
  const cards = [mine && tournamentCard(mine, true), ...others.map(ad => tournamentCard(ad, false))].filter(Boolean).join('');
  const note = state.relay === false
    ? 'Ce jeu est en ligne sans serveur de salons : un tournoi n’apparaît ici que s’il est ouvert dans ce même navigateur. Pour jouer avec quelqu’un d’autre, ouvrez un tournoi puis envoyez-lui le lien d’invitation (bouton « Inviter un ami » dans le salon).'
    : state.relay === true
    ? 'Les tournois ouverts sur ce réseau apparaissent ici automatiquement, sans rien actualiser.'
    : 'Recherche des tournois en cours…';

  $('#app').innerHTML = shell(`<section class="tourney-page">
      <div class="tourney-head">
        <div><p class="eyebrow"><span></span> TOURNOIS SUISSES</p><h1>Tournois ouverts</h1></div>
        <button class="primary tourney-create" data-new-tourney>${icon('plus')} Créer un tournoi</button>
      </div>
      <div class="tourney-list">${cards || `<div class="tourney-empty">
        <span>♛</span><b>Aucun tournoi ouvert pour le moment</b>
        <small>Soyez le premier : ouvrez un tournoi et invitez des joueurs.</small>
      </div>`}</div>
      <p class="tourney-note">${note}</p>
    </section>`, 'tournaments');
  bindCommon();

  $('[data-new-tourney]').onclick = () => showCreate('swiss');
  $('[data-open-mine]')?.addEventListener('click', renderRoom);
  $$('[data-join-tourney]').forEach(btn => {
    btn.onclick = () => joinRoom(btn.dataset.joinTourney);
  });
  sendLobby({ type: 'lobby-hello' });
}

// --- Liaison directe entre appareils (WebRTC), sans serveur relais ---

function dropPendingLink() {
  state.pendingLink?.close();
  state.pendingLink = null;
  state.pendingInvite = null;
}

function closeDirectLinks() {
  dropPendingLink();
  state.peers.splice(0).forEach(link => link.close());
}

function directLinkHandlers({ onOpen, onFail }) {
  return {
    onOpen(link) {
      if (state.pendingLink === link) state.pendingLink = null;
      state.peers.push(link);
      onOpen(link);
    },
    onMessage(text, from) {
      let data;
      try { data = JSON.parse(text); } catch { return; }
      // L'hôte est le centre de l'étoile : il retransmet aux autres appareils reliés en direct
      if (state.room?.host === uid) {
        state.peers.forEach(link => { if (link !== from) link.send(text); });
      }
      receiveMessage(data);
    },
    onClose(link) {
      const index = state.peers.indexOf(link);
      if (index < 0) {
        if (state.pendingLink === link) state.pendingLink = null;
        onFail?.();
        return;
      }
      state.peers.splice(index, 1);
      toast('Liaison directe interrompue');
      if (state.screen === 'room') renderRoom();
    },
  };
}

function directCodeError(error, expected) {
  if (error?.message === 'wrong-kind') {
    return expected === 'invite'
      ? 'C’est un code de réponse. Collez ici le code d’invitation reçu de votre ami.'
      : 'C’est un code d’invitation. Collez ici le code de réponse renvoyé par votre ami.';
  }
  if (error?.message === 'invalid') return 'Code incomplet ou abîmé. Recopiez-le en entier, du début à la fin.';
  if (error?.message === 'no-ice') return 'Ce navigateur bloque la liaison directe : aucune adresse réseau n’a pu être trouvée. Désactivez le VPN, le mode économie de données ou le blocage de WebRTC, ou essayez avec Chrome ou Safari.';
  if (error?.message === 'stale') return 'Ce code répond à une ancienne invitation, qui n’est plus valable. Renvoyez à votre ami le lien de l’étape 1 et demandez-lui un nouveau code.';
  if (error?.message === 'used') return 'Un code de réponse a déjà été utilisé pour cette invitation. Recommencez avec une nouvelle invitation.';
  return 'La liaison directe n’a pas pu être préparée sur cet appareil.';
}

const DIRECT_FAILED_HOST = 'La liaison n’a pas abouti. Recommencez avec une nouvelle invitation. Si cela échoue encore, l’un des deux réseaux bloque les connexions directes.';
const DIRECT_FAILED_GUEST = 'La liaison n’a pas abouti. Demandez une nouvelle invitation à votre ami. Si cela échoue encore, l’un des deux réseaux bloque les connexions directes.';
// Délai après lequel une liaison qui tarde affiche des conseils au lieu de tourner sans fin
const DIRECT_SLOW_MS = 20000;
// Dernière invitation à laquelle cet appareil a répondu : y répondre de nouveau périme le code déjà envoyé
const ANSWERED_KEY = 'pawn_invite_answered';

// Fenêtre de liaison directe actuellement à l'écran ('invite' côté hôte, 'join' côté invité)
const directModal = role => $(`.modal [data-direct="${role}"]`);

async function shareField(field, text) {
  try {
    await navigator.share({ text: text || field.value });
  } catch (e) {
    // Partage annulé par le joueur : rien à faire. Partage impossible : on copie à la place.
    if (e?.name !== 'AbortError') copyField(field);
  }
}

async function copyField(field) {
  field.focus();
  field.select();
  let copied = false;
  try {
    await navigator.clipboard.writeText(field.value);
    copied = true;
  } catch {
    // Presse-papiers indisponible hors contexte sécurisé : repli sur la sélection
    try { copied = document.execCommand('copy'); } catch {}
  }
  toast(copied ? 'Copié' : 'Texte sélectionné : copiez-le à la main');
}

// Côté hôte : génère le code d'invitation puis attend le code de réponse de l'ami
// L'invitation en attente est conservée : fermer puis rouvrir la fenêtre réaffiche le même lien,
// sinon le code de réponse que l'ami est en train d'envoyer ne correspondrait plus à rien.
async function showDirectInvite({ renew = false } = {}) {
  const r = state.room;
  if (!r || r.host !== uid) return;
  if (!p2pSupported) return toast('Ce navigateur ne permet pas la liaison directe');
  if (r.players.length >= (r.settings.mode === 'duel' ? 2 : 8)) return toast('Le salon est complet');

  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow" data-direct="invite"><span></span> LIAISON DIRECTE</p><h2>Inviter sans serveur</h2>
    <p class="modal-help">Vos deux appareils se relient directement. Envoyez le lien à votre ami par messagerie, puis collez ici le code qu’il vous renvoie.</p>
    <label class="field-label">1 · ENVOYEZ-LUI CE LIEN D’INVITATION
      <textarea class="signal-box" id="p2p-out" readonly placeholder="Préparation du lien…"></textarea>
    </label>
    <button class="share-btn" id="p2p-copy" disabled>${icon('copy', 14)} Copier le lien d’invitation</button>
    ${navigator.share ? `<button class="share-btn direct-share" id="p2p-share" disabled>${icon('share', 14)} Envoyer le lien par messagerie</button>` : ''}
    <label class="field-label direct-step">2 · COLLEZ ICI LE CODE DE RÉPONSE QU’IL VOUS RENVOIE
      <textarea class="signal-box" id="p2p-in" placeholder="PAWN-REPONSE…"></textarea>
    </label>
    <p class="modal-error hidden" id="p2p-error"></p>
    <button class="primary modal-submit" id="p2p-connect" disabled>${icon('link')} Relier nos appareils</button>
    <p class="direct-wait hidden" id="p2p-wait"><i></i> Recherche de l’appareil de votre ami… Il doit avoir la page du jeu ouverte devant lui.</p>
    <div class="direct-note hidden" id="p2p-slow">
      <b>Toujours rien ?</b> Demandez à votre ami de revenir sur la page du jeu où son code est affiché, sans rouvrir le lien. Si rien ne bouge, recommencez avec une nouvelle invitation.
      <small id="p2p-diag"></small>
    </div>
    <button class="text-action direct-join-link hidden" id="p2p-renew">Recommencer avec une nouvelle invitation</button>`);

  const marker = directModal('invite');
  const out = $('#p2p-out');
  const input = $('#p2p-in');
  const copy = $('#p2p-copy');
  const share = $('#p2p-share');
  const connect = $('#p2p-connect');
  const error = $('#p2p-error');
  const renewBtn = $('#p2p-renew');
  const showError = text => {
    error.textContent = text;
    error.classList.remove('hidden');
  };
  renewBtn.onclick = () => showDirectInvite({ renew: true });

  if (renew) dropPendingLink();
  let pending = state.pendingInvite;
  if (!pending) {
    // Une réponse préparée côté invité sur cet appareil n'a plus lieu d'être
    state.pendingLink?.close();
    state.pendingLink = null;

    let invite;
    try {
      invite = await createInvite(directLinkHandlers({
        onOpen() {
          state.pendingInvite = null;
          if (directModal('invite')) $('.modal-backdrop')?.remove();
          toast('Appareil relié en direct');
          if (state.screen === 'room') renderRoom();
        },
        onFail() {
          state.pendingInvite = null;
          if (!directModal('invite')) return;
          $('#p2p-wait').classList.add('hidden');
          $('#p2p-slow').classList.add('hidden');
          $('#p2p-renew').classList.remove('hidden');
          $('#p2p-error').textContent = DIRECT_FAILED_HOST;
          $('#p2p-error').classList.remove('hidden');
        },
      }));
    } catch (e) {
      if (marker.isConnected) showError(directCodeError(e));
      return;
    }
    // Fenêtre fermée pendant la préparation : l'invitation est abandonnée
    if (!marker.isConnected) return invite.link.close();

    pending = state.pendingInvite = { invite, acceptedAt: 0 };
    state.pendingLink = invite.link;
  }

  const { invite } = pending;
  // Lien cliquable : chez l'ami, le jeu s'ouvre directement sur l'étape du code de réponse
  out.value = `${location.origin}${location.pathname}${INVITE_HASH}${invite.code}`;
  copy.disabled = false;
  copy.onclick = () => copyField(out);
  if (share) {
    share.disabled = false;
    share.onclick = () => shareField(out, `Rejoins-moi pour une partie d’échecs sur Pawn : ${out.value}`);
  }

  // Code de réponse accepté : on attend l'ami, puis on affiche des conseils si la liaison tarde
  const showWaiting = () => {
    connect.disabled = true;
    connect.textContent = 'Liaison en cours…';
    input.readOnly = true;
    if (!input.value) input.placeholder = 'Code de réponse déjà collé';
    $('#p2p-wait').classList.remove('hidden');
    const tick = () => {
      if (!marker.isConnected || state.pendingInvite !== pending) return clearInterval(timer);
      if (Date.now() - pending.acceptedAt < DIRECT_SLOW_MS) return;
      $('#p2p-slow').classList.remove('hidden');
      $('#p2p-diag').textContent = `Diagnostic : ${invite.link.diag()}`;
      renewBtn.classList.remove('hidden');
    };
    const timer = setInterval(tick, 1000);
    tick();
  };

  if (pending.acceptedAt) return showWaiting();

  connect.disabled = false;
  connect.onclick = async () => {
    error.classList.add('hidden');
    connect.disabled = true;
    try {
      await invite.accept(input.value);
      pending.acceptedAt = Date.now();
      if (marker.isConnected) showWaiting();
    } catch (e) {
      showError(directCodeError(e, 'reply'));
      connect.disabled = false;
      if (e?.message === 'used') renewBtn.classList.remove('hidden');
    }
  };
}

// Côté invité : colle le code d'invitation, renvoie le code de réponse, puis le salon s'ouvre tout seul
function showDirectJoin(invitation = '') {
  if (!p2pSupported) return toast('Ce navigateur ne permet pas la liaison directe');

  modal(`<button class="modal-close" data-close>${icon('x')}</button>
    <p class="eyebrow" data-direct="join"><span></span> LIAISON DIRECTE</p><h2>Rejoindre un ami</h2>
    <p class="modal-help">Collez l’invitation reçue, puis renvoyez votre code de réponse à votre ami.</p>
    <label class="field-label">1 · COLLEZ LE LIEN D’INVITATION REÇU
      <textarea class="signal-box" id="p2p-in" placeholder="Lien d’invitation…"></textarea>
    </label>
    <button class="primary modal-submit" id="p2p-answer">${icon('link')} Générer mon code de réponse</button>
    <div class="hidden" id="p2p-step2">
      <label class="field-label direct-step">2 · RENVOYEZ-LUI CE CODE DE RÉPONSE
        <textarea class="signal-box" id="p2p-out" readonly></textarea>
      </label>
      <p class="direct-note direct-renewed hidden" id="p2p-new"><b>Nouveau code.</b> Celui que vous aviez déjà envoyé n’est plus valable : envoyez celui-ci à votre ami.</p>
      <button class="share-btn" id="p2p-copy">${icon('copy', 14)} Copier le code de réponse</button>
      ${navigator.share ? `<button class="share-btn direct-share" id="p2p-share">${icon('share', 14)} Envoyer le code par messagerie</button>` : ''}
      <p class="direct-wait"><i></i> Envoyez ce code, puis revenez sur cette page et gardez-la ouverte : le salon s’ouvrira dès que votre ami l’aura collé.</p>
      <p class="direct-note">Ne rouvrez pas le lien d’invitation : cela créerait un nouveau code et celui-ci ne marcherait plus.</p>
    </div>
    <p class="modal-error hidden" id="p2p-error"></p>`);

  const marker = directModal('join');
  const input = $('#p2p-in');
  const out = $('#p2p-out');
  const answerBtn = $('#p2p-answer');
  const error = $('#p2p-error');
  const showError = text => {
    error.textContent = text;
    error.classList.remove('hidden');
  };
  $('#p2p-copy').onclick = () => copyField(out);
  if ($('#p2p-share')) $('#p2p-share').onclick = () => shareField(out);
  // Fenêtre fermée par le joueur : l'invitation ne doit pas se rouvrir au prochain chargement de la page
  $('.modal-backdrop').addEventListener('click', e => {
    if (e.target === e.currentTarget || e.target.closest('[data-close]')) clearInviteHash();
  });
  input.focus();

  answerBtn.onclick = async () => {
    error.classList.add('hidden');
    answerBtn.disabled = true;
    dropPendingLink();
    try {
      const reply = await answerInvite(input.value, directLinkHandlers({
        onOpen(link) {
          // Ce salon remplace le précédent : on coupe les anciens canaux avant d'entrer
          state.peers.forEach(other => { if (other !== link) other.close(); });
          state.peers = [link];
          state.channel?.close();
          state.channel = null;
          const socket = state.socket;
          state.socket = null;
          socket?.close();
          state.room = null;
          history.replaceState({}, '', location.pathname);
          localStorage.removeItem(ANSWERED_KEY);
          if (marker.isConnected) $('.modal-backdrop')?.remove();
          toast('Appareils reliés — ouverture du salon…');
          broadcast('hello', publicPlayerSnapshot());
        },
        onFail() {
          if (marker.isConnected) showError(DIRECT_FAILED_GUEST);
        },
      }));
      // Fenêtre fermée pendant la préparation : la réponse est abandonnée
      if (!marker.isConnected) return reply.link.close();

      // Lien rouvert ou page rechargée : le code précédent, peut-être déjà envoyé, ne vaut plus rien
      if (reply.inviteId) {
        if (localStorage.getItem(ANSWERED_KEY) === reply.inviteId) $('#p2p-new').classList.remove('hidden');
        localStorage.setItem(ANSWERED_KEY, reply.inviteId);
      }
      state.pendingLink = reply.link;
      out.value = reply.code;
      input.readOnly = true;
      answerBtn.classList.add('hidden');
      $('#p2p-step2').classList.remove('hidden');
    } catch (e) {
      showError(directCodeError(e, 'invite'));
      answerBtn.disabled = false;
    }
  };

  // Arrivée par un lien d'invitation : le code de réponse est préparé sans attendre
  if (invitation) {
    input.value = invitation;
    answerBtn.click();
  }
}

function clearInviteHash() {
  if (location.hash.startsWith(INVITE_HASH)) history.replaceState({}, '', location.pathname + location.search);
}

// L'invitation reste dans l'adresse tant que la liaison n'est pas faite : si le téléphone recharge la page
// pendant que le joueur est dans sa messagerie, il retombe sur cette étape au lieu de l'accueil.
function openInviteFromHash() {
  if (!location.hash.startsWith(INVITE_HASH)) return;
  showDirectJoin(location.hash.slice(INVITE_HASH.length));
}

function syncRoomStructures() {
  const r = state.room;
  if (!r) return;
  // Met à jour la fiche du joueur local dans le salon
  const meIdx = r.players.findIndex(p => p.id === uid);
  if (meIdx >= 0) r.players[meIdx] = { ...r.players[meIdx], ...publicPlayerSnapshot() };

  if (!r.hill) r.hill = { championId: r.players[0]?.id || null, streak: 0, queue: [] };
  if (!r.hill.championId || !r.players.some(p => p.id === r.hill.championId)) {
    r.hill.championId = r.players[0]?.id || null;
    r.hill.streak = 0;
  }
  r.hill.queue = (r.hill.queue || []).filter(id => id !== r.hill.championId && r.players.some(p => p.id === id));
  r.players.forEach(p => {
    if (p.id !== r.hill.championId && !r.hill.queue.includes(p.id)) r.hill.queue.push(p.id);
  });

  if (!r.swiss) {
    r.swiss = { round: 0, totalRounds: r.settings.rounds || 3, scores: {}, pairsPlayed: [], byes: [], pairings: [], finished: false, winnerId: null };
  }
  r.players.forEach(p => {
    if (r.swiss.scores[p.id] === undefined) r.swiss.scores[p.id] = 0;
  });
}

function renderRoom() {
  clearTimeout(state.botTimeout);
  clearInterval(state.timer);
  state.screen = 'room';
  syncRoomStructures();

  const r = state.room;
  const isHost = r.host === uid;
  const relayOff = state.relay === false; // Sans relais, le code du salon et son lien ne servent à rien
  const maxPlayers = r.settings.mode === 'duel' ? 2 : 8;
  const labels = {
    duel: 'DUEL 1V1 · FACE-À-FACE',
    hill: 'SURVIE · LE ROI RESTE',
    swiss: `TOURNOI SUISSE · ${r.swiss.round ? `RONDE ${r.swiss.round}/${r.swiss.totalRounds}` : `${r.swiss.totalRounds} RONDES`}`,
  };

  const modeRuleNote = r.settings.mode === 'duel'
    ? 'Chaque joueur entre avec sa pièce 3D et sa matière de grade.'
    : r.settings.mode === 'hill'
    ? 'Survie : tous les inscrits apparaissent avec le Pion. 3 victoires de suite débloquent le Roi, puis Métal, Or et Roi Immortel (6) !'
    : 'Tournoi : tous les inscrits apparaissent avec le Pion sur le podium 3D. Gagner le tournoi débloque la Reine (1→Bois, 2→Métal, 3→Or) !';

  const cards = r.players.map((p, i) => {
    // En Survie et Tournoi, les inscrits apparaissent avec le Pion !
    const shownGlyph = r.settings.mode === 'duel' ? PIECE_META[p.piece || 'pawn'].glyph : '♟';
    const roleTag = r.settings.mode === 'hill' && r.hill.championId === p.id
      ? `♛ TRÔNE (${r.hill.streak}🔥)`
      : r.settings.mode === 'swiss'
      ? `${r.swiss.scores[p.id] ?? 0} pt`
      : i === 0 ? 'HÔTE' : 'PRÊT';
    return `<div class="player-card ${i === 0 ? 'host' : ''}">
      <div class="mini-piece">${shownGlyph}</div>
      <div>
        <b>${escapeHtml(p.name)} ${p.isBot ? '<em class="bot-pill">IA</em>' : ''}</b>
        <small>${roleTag} · ${r.settings.mode === 'duel' ? (p.rankTitle || 'Pion Novice') : 'Inscrit (Pion)'}</small>
      </div>
      <span class="ready-dot"></span>
    </div>`;
  }).join('');

  const empties = Array.from(
    { length: Math.min(3, Math.max(0, maxPlayers - r.players.length)) },
    (_, i) => `<div class="player-card empty"><div>+</div><span>${i === 0 ? 'En attente d’un joueur…' : 'Place disponible'}</span></div>`
  ).join('');

  const swissBanner = r.settings.mode === 'swiss' && r.swiss.finished && r.swiss.winnerId
    ? `<div class="champ-banner">🏆 Champion du Tournoi : <b>${escapeHtml(r.players.find(p => p.id === r.swiss.winnerId)?.name || 'Vainqueur')}</b></div>`
    : '';

  const startLabel = r.settings.mode === 'swiss'
    ? (r.swiss.finished ? 'Relancer un nouveau Tournoi' : r.swiss.round > 0 ? `Lancer la Ronde ${r.swiss.round + 1}/${r.swiss.totalRounds}` : 'Démarrer la Ronde 1')
    : r.settings.mode === 'hill' && r.hill.streak > 0
    ? `Défendre le Trône (Série : ${r.hill.streak}🔥)`
    : 'Lancer la compétition';

  const content = `<section class="room-head">
      <button class="back-btn" data-home>${icon('arrow')}</button>
      <div><p class="eyebrow"><span></span> ARÈNE MULTIJOUER 3D</p><h1>${labels[r.settings.mode]}</h1></div>
      <span class="status-live"><i></i> EN DIRECT</span>
    </section>
    <p class="arena-rule-banner">${modeRuleNote}</p>
    ${swissBanner}
    <section class="room-layout">
      <div class="arena-scene mode-${r.settings.mode}" id="arena-3d-stage"></div>
      <aside class="room-panel">
        <div class="invite-card">
          ${relayOff ? '<small>INVITATION</small>' : `<small>CODE DU SALON</small>
          <div><strong>${r.code}</strong><button data-copy title="Copier le code">${icon('copy')}</button></div>
          <button class="share-btn" data-share>${icon('share')} Partager le lien d’invitation</button>`}
          ${isHost ? `<button class="share-btn direct-btn" data-direct-invite>${icon('link', 14)} ${relayOff ? 'Inviter un ami' : 'Inviter en direct, sans serveur'}</button>` : ''}
          ${state.peers.length ? `<p class="direct-status"><i></i> Liaison directe active · ${state.peers.length} appareil${state.peers.length > 1 ? 's' : ''}</p>` : ''}
        </div>
        <div class="room-settings">
          <span>${icon('clock', 14)} ${r.settings.handicap ? `${r.settings.whiteSec / 60}m vs ${r.settings.blackSec / 60}m` : r.settings.base ? `${Math.floor(r.settings.base / 60)} min${r.settings.inc ? ` + ${r.settings.inc}s` : ''}` : 'Sans chrono'}</span>
          <span>${icon('users', 14)} ${r.players.length}/${maxPlayers}</span>
          ${r.settings.mode === 'swiss' ? `<span>${icon('trophy', 14)} ${r.swiss.totalRounds} rondes</span>` : ''}
        </div>
        <div class="players-list">
          <div class="list-title"><b>INSCRITS</b><span>${r.players.length} / ${maxPlayers}</span></div>
          ${cards}${empties}
        </div>
        ${isHost && r.players.length < maxPlayers ? `
          <div class="guest-row">
            <button class="text-action" data-add-bot>${icon('bot', 15)} + Bot IA</button>
            <button class="text-action" data-guest>+ Invité local</button>
          </div>` : ''}
        ${isHost
          ? `<button class="primary start-btn" data-start>${icon('play')} ${startLabel}</button>`
          : '<div class="waiting-host"><i></i> L’hôte prépare le prochain affrontement…</div>'}
      </aside>
    </section>`;

  $('#app').innerHTML = shell(content, 'room');
  bindCommon();

  mountArenaScene($('#arena-3d-stage'), r);

  $('[data-copy]')?.addEventListener('click', () => copyText(r.code, $('[data-copy]')));
  $('[data-share]')?.addEventListener('click', shareRoom);
  $('[data-direct-invite]')?.addEventListener('click', () => showDirectInvite());

  $('[data-add-bot]')?.addEventListener('click', () => {
    if (r.players.length >= maxPlayers) return;
    const n = BOT_NAMES[(r.players.length - 1) % BOT_NAMES.length];
    r.players.push({
      id: `bot-${Date.now()}-${Math.floor(Math.random() * 99)}`,
      name: n,
      elo: 780 + r.players.length * 45,
      piece: 'pawn',
      material: 'wood',
      rankTitle: 'Pion Automate',
      ready: true,
      isBot: true,
    });
    syncRoomStructures();
    persistRoom();
    broadcast('room', r);
    renderRoom();
  });

  $('[data-guest]')?.addEventListener('click', () => {
    if (r.players.length >= maxPlayers) return;
    const n = GUEST_NAMES[(r.players.length - 1) % GUEST_NAMES.length];
    r.players.push({
      id: `guest-${Date.now()}`,
      name: n,
      elo: 800,
      piece: 'pawn',
      material: 'wood',
      rankTitle: 'Pion Novice',
      ready: true,
    });
    syncRoomStructures();
    persistRoom();
    broadcast('room', r);
    renderRoom();
  });

  $('[data-start]')?.addEventListener('click', startCompetition);
}

function copyText(text, btn) {
  navigator.clipboard?.writeText(text);
  btn?.classList.add('copied');
  toast('Copié dans le presse-papiers');
  setTimeout(() => btn?.classList.remove('copied'), 900);
}

async function shareRoom() {
  const url = location.href;
  if (navigator.share) {
    await navigator.share({ title: 'Pawn — Chess Arena', text: `Rejoins mon salon ${state.room.code}`, url }).catch(() => {});
  } else {
    copyText(url, $('[data-share]'));
  }
}

// Gestion du lancement selon Duel, Survie (King of the Hill) ou Tournoi Suisse
function startCompetition() {
  const r = state.room;
  if (r.players.length < 2) {
    r.players.push({
      id: `bot-${Date.now()}`,
      name: 'Automate I',
      elo: 800,
      piece: 'pawn',
      material: 'wood',
      rankTitle: 'Pion Automate',
      ready: true,
      isBot: true,
    });
  }
  syncRoomStructures();

  if (r.settings.mode === 'duel') {
    state.activeMatchPlayers = [r.players[0], r.players[1]];
  } else if (r.settings.mode === 'hill') {
    const champ = r.players.find(p => p.id === r.hill.championId) || r.players[0];
    const chall = r.players.find(p => p.id === r.hill.queue[0]) || r.players.find(p => p.id !== champ.id);
    state.activeMatchPlayers = [champ, chall];
  } else if (r.settings.mode === 'swiss') {
    if (r.swiss.finished) {
      r.swiss = { round: 0, totalRounds: r.settings.rounds || 3, scores: {}, pairsPlayed: [], byes: [], pairings: [], finished: false, winnerId: null };
      r.players.forEach(p => { r.swiss.scores[p.id] = 0; });
    }
    prepareNextSwissRound(r);
    const featured = r.swiss.pairings.find(pair => pair.w.id === uid || pair.b.id === uid) || r.swiss.pairings[0];
    if (!featured) {
      toast('Ronde résolue');
      renderRoom();
      return;
    }
    state.activeMatchPlayers = [featured.w, featured.b];
  }

  r.activeMatch = { w: state.activeMatchPlayers[0], b: state.activeMatchPlayers[1] };
  r.started = true;
  persistRoom();
  broadcast('room', r);
  startGame(true);
}

function prepareNextSwissRound(r) {
  r.swiss.round = (r.swiss.round || 0) + 1;
  const sorted = [...r.players].sort((a, b) => (r.swiss.scores[b.id] || 0) - (r.swiss.scores[a.id] || 0) || (b.elo || 800) - (a.elo || 800));
  const pool = [...sorted];

  // Exemption (Bye) automatique si nombre impair
  if (pool.length % 2 === 1) {
    let byeIdx = pool.length - 1;
    for (let i = pool.length - 1; i >= 0; i--) {
      if (!r.swiss.byes.includes(pool[i].id)) { byeIdx = i; break; }
    }
    const [byePlayer] = pool.splice(byeIdx, 1);
    r.swiss.byes.push(byePlayer.id);
    r.swiss.scores[byePlayer.id] = (r.swiss.scores[byePlayer.id] || 0) + 1;
    toast(`Exemption (+1 pt) : ${byePlayer.name}`);
  }

  const pairings = [];
  while (pool.length >= 2) {
    const p1 = pool.shift();
    let partnerIdx = pool.findIndex(cand => !r.swiss.pairsPlayed.includes(pairKey(p1.id, cand.id)));
    if (partnerIdx < 0) partnerIdx = 0;
    const [p2] = pool.splice(partnerIdx, 1);
    r.swiss.pairsPlayed.push(pairKey(p1.id, p2.id));
    pairings.push({ w: p1, b: p2, done: false });
  }
  r.swiss.pairings = pairings;
}

function pairKey(a, b) {
  return [a, b].sort().join('::');
}

function receiveGame() {
  if (state.room?.activeMatch) {
    state.activeMatchPlayers = [state.room.activeMatch.w, state.room.activeMatch.b];
  }
  if (state.screen !== 'game') startGame(false);
}

function startLocal() {
  const me = publicPlayerSnapshot();
  state.room = {
    code: 'LOCAL',
    host: uid,
    settings: { mode: 'duel', base: 600, inc: 0, rounds: 1 },
    players: [
      { ...me, name: `${state.player.name} (Blancs)` },
      { id: 'local-2', name: 'Adversaire (Noirs)', elo: 800, piece: 'pawn', material: 'wood', rankTitle: 'Pion Novice' },
    ],
    started: true,
    local: true,
  };
  state.activeMatchPlayers = [state.room.players[0], state.room.players[1]];
  startGame(true);
}

function startGame(fresh = true) {
  unmount3D();
  state.review = null;
  if (fresh || !state.game) state.game = new ChessGame();
  const s = state.room.settings;
  if (s.handicap) {
    state.clocks = { w: (s.whiteSec || 60) * 1000, b: (s.blackSec || 300) * 1000, active: 'w', last: Date.now() };
  } else {
    state.clocks = { w: s.base ? s.base * 1000 : null, b: s.base ? s.base * 1000 : null, active: 'w', last: Date.now() };
  }
  state.selected = null;
  if (fresh) {
    state.chat = [];
    state.sidebarTab = 'moves';
  }
  const blackPlayer = state.activeMatchPlayers[1];
  state.orientation = blackPlayer?.id === uid && !state.room.local ? 'b' : 'w';
  state.screen = 'game';
  startTimer();
  renderGame();
  if (fresh) broadcastGame();
  maybeScheduleBotMove();
}

function boardHTML() {
  const order = Array.from({ length: 64 }, (_, i) => (state.orientation === 'w' ? i : 63 - i));
  const legal = state.selected !== null ? state.game.legalMoves(state.selected) : [];
  const checkedKingIdx = state.game.inCheck(state.game.turn)
    ? state.game.board.findIndex(piece => piece?.type === 'k' && piece.color === state.game.turn)
    : -1;
  return order.map(index => {
    const p = state.game.board[index];
    const [x, y] = ChessGame.xy(index);
    const isLegal = legal.some(m => m.to === index);
    const selected = state.selected === index;
    const isCheck = index === checkedKingIdx;
    const last = state.game.history.at(-1);
    const isLast = last && (last.from === index || last.to === index);
    const rank = 8 - y;
    const file = 'abcdefgh'[x];
    return `<button class="square ${(x + y) % 2 ? 'dark' : 'light'} ${isLast ? 'last' : ''} ${selected ? 'selected' : ''} ${isCheck ? 'in-check' : ''} ${isLegal ? 'legal' : ''} ${isLegal && p ? 'capture' : ''}"
      data-square="${index}" aria-label="${file}${rank}">
      ${p ? renderPieceSVG(p.color, p.type, 'board-piece-svg') : ''}
      ${(state.orientation === 'w' ? x === 0 : x === 7) ? `<small class="rank">${rank}</small>` : ''}
      ${(state.orientation === 'w' ? y === 7 : y === 0) ? `<small class="file">${file}</small>` : ''}
    </button>`;
  }).join('');
}

function formatTime(ms) {
  if (ms === null) return '∞';
  const safe = Math.max(0, ms);
  const min = Math.floor(safe / 60000);
  const sec = Math.floor((safe % 60000) / 1000);
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function playerBar(color, top = false, players = state.activeMatchPlayers) {
  const p = color === 'w' ? players[0] : players[1];
  const captured = state.review ? reviewCaptured(color) : capturedPieces(color);
  const mode = state.room?.settings?.mode || 'duel';
  const mine = !state.review && p?.id === uid;
  const glyph = mode === 'duel' ? PIECE_META[p?.piece || 'pawn'].glyph : (color === 'w' ? '♙' : '♟');
  const subtitle = mode === 'hill' && state.room?.hill?.championId === p?.id
    ? `♛ SUR LE TRÔNE · SÉRIE ${state.room.hill.streak}🔥`
    : mode === 'swiss'
    ? `PION DE TOURNOI · ${state.room.swiss?.scores?.[p?.id] ?? 0} PT`
    : `${(p?.rankTitle || 'PION NOVICE').toUpperCase()} · ${p?.elo || 800}`;
  const clockMs = state.review ? null : state.clocks[color];
  const ticking = !state.review && state.clocks.active === color;

  return `<div class="game-player ${ticking ? 'active' : ''} ${mine ? 'mine' : ''} ${top ? 'top' : ''}" data-player-color="${color}">
    <div class="avatar">${glyph}</div>
    <div class="player-info"><b>${escapeHtml(p?.name || 'Joueur')}${mine ? ' <em class="you-tag">vous</em>' : ''}</b><small>${subtitle}</small><span class="captured-row" data-captured="${color}">${captured}</span></div>
    <div class="clock ${ticking ? 'ticking' : ''}" data-clock="${color}" title="${color === 'w' ? 'Temps des Blancs' : 'Temps des Noirs'}">${formatTime(clockMs)}</div>
  </div>`;
}

function reviewCaptured(color) {
  const enemyColor = color === 'w' ? 'b' : 'w';
  const history = state.review?.snapshot?.history || [];
  return history
    .slice(0, state.review.ply)
    .filter(h => h.color === color && h.captured)
    .map(h => renderPieceSVG(enemyColor, h.captured, 'captured-piece-svg'))
    .join('');
}

function capturedPieces(color) {
  const enemyColor = color === 'w' ? 'b' : 'w';
  return state.game.history
    .filter(h => h.color === color && h.captured)
    .map(h => renderPieceSVG(enemyColor, h.captured, 'captured-piece-svg'))
    .join('');
}

function renderGame() {
  state.screen = 'game';
  const topColor = state.orientation === 'w' ? 'b' : 'w';
  const bottomColor = state.orientation;
  const spectators = state.room.players.filter(p => p.id !== state.activeMatchPlayers[0]?.id && p.id !== state.activeMatchPlayers[1]?.id);
  const modeTitle = state.room.settings.mode === 'hill'
    ? `SURVIE · SÉRIE DU ROI : ${state.room.hill?.streak || 0}🔥`
    : state.room.settings.mode === 'swiss'
    ? `TOURNOI SUISSE · RONDE ${state.room.swiss?.round || 1}/${state.room.swiss?.totalRounds || 3}`
    : `DUEL · ${state.room.code}`;

  const sideBody = state.sidebarTab === 'chat'
    ? chatPanelHTML()
    : state.sidebarTab === 'specs'
    ? `<div class="moves">${spectators.length
        ? spectators.map(s => `<div class="spec-row"><span>♟</span><b>${escapeHtml(s.name)}</b><small>En attente</small></div>`).join('')
        : '<div class="moves-empty"><span>👁</span><p>Aucun spectateur en attente.</p></div>'}</div>`
    : `<div class="moves" data-moves>${movesHTML()}</div>`;

  const content = `<section class="game-shell">
    <div class="game-top">
      <button class="back-btn" data-exit>${icon('arrow')}</button>
      <div><small>${modeTitle}</small><b>${escapeHtml(state.activeMatchPlayers[0]?.name || 'Blancs')} vs ${escapeHtml(state.activeMatchPlayers[1]?.name || 'Noirs')}</b></div>
      <button class="icon-btn" data-armory title="Grades 3D">${icon('crown', 18)}</button>
    </div>
    <div class="game-layout">
      <section class="board-column">
        ${playerBar(topColor, true)}
        <div class="board-wrap"><div class="chessboard">${boardHTML()}</div></div>
        ${playerBar(bottomColor)}
        <div class="mobile-game-actions"><button data-flip>${icon('rotate', 15)} Tourner</button><button data-draw>½ Nulle</button><button data-resign>${icon('flag', 15)} Abandon</button></div>
      </section>
      <aside class="game-sidebar">
        <div class="tabs">
          <button class="${state.sidebarTab === 'moves' ? 'active' : ''}" data-tab="moves">COUPS</button>
          <button class="${state.sidebarTab === 'chat' ? 'active' : ''}" data-tab="chat">${icon('chat', 12)} CHAT${state.chat.length ? ` (${state.chat.length})` : ''}</button>
          <button class="${state.sidebarTab === 'specs' ? 'active' : ''}" data-tab="specs">FILE (${spectators.length})</button>
        </div>
        ${sideBody}
        <div class="spectator-note">${icon('eye', 15)} <span>${spectators.length} joueur${spectators.length > 1 ? 's' : ''} en file / spectateur · les deux chronos sont visibles</span></div>
        <div class="side-actions"><button data-flip>${icon('rotate', 14)} Tourner le plateau</button><button data-draw>½ Proposer nulle</button><button class="danger" data-resign>${icon('flag', 14)} Abandonner</button></div>
      </aside>
    </div></section>`;

  $('#app').innerHTML = `<main class="app game-screen">${content}</main>`;
  bindGame();
}

function movesHTML(history = state.game?.history || [], activePly = null) {
  if (!history.length) return '<div class="moves-empty"><span>♙</span><p>La partie commence.<br>Aux Blancs de jouer.</p></div>';
  const interactive = activePly !== null; // Relecture : chaque coup est cliquable
  let html = '';
  for (let i = 0; i < history.length; i += 2) {
    const n = i / 2 + 1;
    const cell = (ply, notation) => {
      if (!interactive) return `<span>${notation || ''}</span>`;
      const active = activePly === ply ? ' active-ply' : '';
      return `<button type="button" class="ply-btn${active}" data-ply="${ply}" ${notation ? '' : 'disabled'}>${notation || ''}</button>`;
    };
    html += `<div class="move-row"><b>${n}.</b>${cell(i + 1, history[i]?.notation)}${cell(i + 2, history[i + 1]?.notation)}</div>`;
  }
  return html;
}

function chatPanelHTML() {
  const rows = state.chat.length
    ? state.chat.map(m => `<div class="chat-row ${m.sender === uid ? 'mine' : ''}"><b>${escapeHtml(m.name)}</b><span>${escapeHtml(m.text)}</span></div>`).join('')
    : '<div class="moves-empty"><span>💬</span><p>Aucun message.<br>Écrivez à votre adversaire.</p></div>';
  return `<div class="chat-panel">
    <div class="chat-log" data-chat-log>${rows}</div>
    <form class="chat-form" data-chat-form>
      <input class="text-input" data-chat-input maxlength="160" placeholder="Votre message…" autocomplete="off">
      <button type="submit" class="primary" title="Envoyer">${icon('chat', 15)}</button>
    </form>
  </div>`;
}

function pushChatMessage(message) {
  if (state.chat.some(m => m.id === message.id)) return;
  state.chat.push(message);
  if (state.chat.length > 80) state.chat = state.chat.slice(-80);
  if (state.screen === 'game') {
    if (state.sidebarTab === 'chat') {
      const log = $('[data-chat-log]');
      if (log) {
        log.innerHTML = state.chat.map(m => `<div class="chat-row ${m.sender === uid ? 'mine' : ''}"><b>${escapeHtml(m.name)}</b><span>${escapeHtml(m.text)}</span></div>`).join('');
        log.scrollTop = log.scrollHeight;
      }
    } else if (message.sender !== uid) {
      toast(`${message.name} : ${message.text}`);
    }
  }
}

function sendChat(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!clean) return;
  const message = {
    id: `${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sender: uid,
    name: state.player.name,
    text: clean,
    at: Date.now(),
  };
  pushChatMessage(message);
  if (!state.room?.local) broadcast('chat', { id: message.id, name: message.name, text: message.text, at: message.at });
}

function bindChatForm() {
  const form = $('[data-chat-form]');
  if (!form) return;
  const log = $('[data-chat-log]');
  if (log) log.scrollTop = log.scrollHeight;
  form.onsubmit = e => {
    e.preventDefault();
    const input = $('[data-chat-input]');
    sendChat(input?.value);
    if (input) { input.value = ''; input.focus(); }
  };
}

function bindGame() {
  $$('.square').forEach(s => { s.onclick = () => clickSquare(+s.dataset.square); });
  $$('[data-flip]').forEach(b => { b.onclick = () => { state.orientation = state.orientation === 'w' ? 'b' : 'w'; renderGame(); }; });
  $$('[data-resign]').forEach(b => {
    b.onclick = () => {
      if (!state.clocks.active) return;
      finishGame(state.game.opponent(state.game.turn), 'Abandon');
    };
  });
  $$('[data-draw]').forEach(b => {
    b.onclick = () => {
      if (state.activeMatchPlayers.some(p => p?.isBot) || state.room.local) finishGame(null, 'Accord de nulle');
      else toast('Proposition de nulle envoyée');
    };
  });
  $$('[data-tab]').forEach(t => {
    t.onclick = () => { state.sidebarTab = t.dataset.tab; renderGame(); };
  });
  bindChatForm();
  $('[data-armory]')?.addEventListener('click', showArmoryModal);
  $('[data-exit]').onclick = () => {
    clearTimeout(state.botTimeout);
    clearInterval(state.timer);
    state.room.local ? renderHome() : renderRoom();
  };
}

function clickSquare(index) {
  if (!state.clocks.active) return;
  const activePlayer = state.game.turn === 'w' ? state.activeMatchPlayers[0] : state.activeMatchPlayers[1];
  if (activePlayer?.isBot) return;

  const controlsGuest = state.room.host === uid && String(activePlayer?.id || '').startsWith('guest-');
  if (!state.room.local && activePlayer?.id !== uid && !controlsGuest) {
    const isPlaying = state.activeMatchPlayers.some(p => p?.id === uid);
    toast(isPlaying ? 'Au tour de votre adversaire' : 'Mode spectateur en direct');
    return;
  }

  const p = state.game.board[index];
  if (state.selected === null) {
    if (p?.color === state.game.turn) { state.selected = index; updateBoard(); }
    return;
  }
  if (p?.color === state.game.turn) { state.selected = index; updateBoard(); return; }
  const candidates = state.game.legalMoves(state.selected).filter(m => m.to === index);
  if (!candidates.length) { state.selected = null; updateBoard(); return; }
  if (candidates.some(m => m.promotion)) return showPromotion(state.selected, index);
  makeMove(state.selected, index);
}

function showPromotion(from, to) {
  state.pendingPromotion = { from, to };
  modal(`<p class="eyebrow"><span></span> PROMOTION D'UN PION</p><h2>Choisissez votre pièce</h2>
    <div class="promotion-grid">${['q', 'r', 'b', 'n'].map(t => `<button data-promote="${t}">${renderPieceSVG(state.game.turn, t, 'promo-piece-svg')}</button>`).join('')}</div>`);
  $$('[data-promote]').forEach(b => {
    b.onclick = () => {
      $('.modal-backdrop')?.remove();
      makeMove(from, to, b.dataset.promote);
    };
  });
}

function makeMove(from, to, promotion = 'q') {
  const moving = state.game.turn;
  const result = state.game.move(from, to, promotion);
  if (!result) return;
  if (state.clocks[moving] !== null) state.clocks[moving] += (state.room.settings.inc || 0) * 1000;
  state.clocks.active = state.game.turn;
  state.clocks.last = Date.now();
  state.selected = null;

  const status = state.game.status();
  updateGameUI();
  broadcastGame();

  if (status.over) {
    clearTimeout(state.botTimeout);
    setTimeout(() => finishGame(status.winner, status.type), 320);
  } else {
    maybeScheduleBotMove();
  }
}

// Petit moteur tactique légal pour les Bots IA (captures, échecs, contrôle du centre)
function maybeScheduleBotMove() {
  clearTimeout(state.botTimeout);
  const activePlayer = state.game.turn === 'w' ? state.activeMatchPlayers[0] : state.activeMatchPlayers[1];
  if (!activePlayer?.isBot || (state.room.host !== uid && state.room.host !== 'remote')) return;

  state.botTimeout = setTimeout(() => {
    if (state.screen !== 'game' || !state.clocks.active) return;
    const legal = state.game.legalMoves();
    if (!legal.length) return;
    let bestScore = -Infinity;
    let bestMoves = [];
    for (const mv of legal) {
      const sim = new ChessGame(state.game.export());
      const res = sim.apply(mv, true);
      let score = 0;
      if (res?.mate) score += 50000;
      if (res?.check) score += 65;
      if (mv.promotion) score += PIECE_VALUES[mv.promotion] || 800;
      if (res?.captured) score += PIECE_VALUES[res.captured.type] || 100;
      const [tx, ty] = ChessGame.xy(mv.to);
      score += (3.5 - Math.abs(tx - 3.5)) * 8 + (3.5 - Math.abs(ty - 3.5)) * 8;
      if (sim.isAttacked(mv.to, sim.turn)) {
        const movedPiece = sim.board[mv.to];
        score -= (PIECE_VALUES[movedPiece?.type] || 100) * 0.65;
      }
      score += (Math.random() - 0.5) * 28;
      if (score > bestScore + 1) {
        bestScore = score;
        bestMoves = [mv];
      } else if (Math.abs(score - bestScore) <= 1) {
        bestMoves.push(mv);
      }
    }
    const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)] || legal[0];
    makeMove(chosen.from, chosen.to, chosen.promotion || 'q');
  }, 480);
}

function updateBoard() {
  const board = $('.chessboard');
  if (!board) return;
  board.innerHTML = boardHTML();
  $$('.square').forEach(s => { s.onclick = () => clickSquare(+s.dataset.square); });
}

function updateGameUI() {
  if (!$('.chessboard')) return renderGame();
  updateBoard();
  if ($('[data-moves]')) $('[data-moves]').innerHTML = movesHTML();
  ['w', 'b'].forEach(c => {
    const el = $(`[data-clock="${c}"]`);
    const bar = $(`[data-player-color="${c}"]`);
    const cap = $(`[data-captured="${c}"]`);
    if (el) {
      el.textContent = formatTime(state.clocks[c]);
      el.classList.toggle('ticking', state.clocks.active === c);
    }
    if (cap) cap.innerHTML = capturedPieces(c);
    bar?.classList.toggle('active', state.clocks.active === c);
  });
}

function startTimer() {
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    const c = state.clocks.active;
    if (!c || state.clocks[c] === null) {
      // Même sans chrono actif, on rafraîchit les deux affichages (partie sans limite, ou pause)
      ['w', 'b'].forEach(color => {
        const el = $(`[data-clock="${color}"]`);
        if (el) el.textContent = formatTime(state.clocks[color]);
      });
      return;
    }
    const now = Date.now();
    state.clocks[c] -= now - state.clocks.last;
    state.clocks.last = now;
    // Les deux chronos restent visibles et à jour : le vôtre et celui de l'adversaire
    ['w', 'b'].forEach(color => {
      const el = $(`[data-clock="${color}"]`);
      if (!el) return;
      el.textContent = formatTime(state.clocks[color]);
      el.classList.toggle('ticking', color === c);
      $(`[data-player-color="${color}"]`)?.classList.toggle('active', color === c);
    });
    if (state.clocks[c] <= 0) finishGame(state.game.opponent(c), 'Temps écoulé');
  }, 200);
}

function finishGame(winnerColor, reason) {
  if (!state.clocks.active && $('.modal-backdrop')) return;
  clearTimeout(state.botTimeout);
  clearInterval(state.timer);
  state.clocks.active = null;

  const whiteP = state.activeMatchPlayers[0];
  const blackP = state.activeMatchPlayers[1];
  const winnerP = winnerColor === 'w' ? whiteP : winnerColor === 'b' ? blackP : null;
  const loserP = winnerColor === 'w' ? blackP : winnerColor === 'b' ? whiteP : null;

  const r = state.room;
  const mode = r.settings.mode;
  let newlyUnlocked = [];
  let extraSummary = '';

  // 1. Mise à jour rotation SURVIE (Le Roi reste)
  if (mode === 'hill' && r.hill) {
    if (winnerP) {
      if (winnerP.id === r.hill.championId) {
        r.hill.streak = (r.hill.streak || 0) + 1;
        r.hill.queue = r.hill.queue.filter(id => id !== loserP?.id);
        if (loserP) r.hill.queue.push(loserP.id);
      } else {
        const oldChampId = r.hill.championId;
        r.hill.championId = winnerP.id;
        r.hill.streak = 1;
        r.hill.queue = r.hill.queue.filter(id => id !== winnerP.id && id !== oldChampId);
        if (oldChampId) r.hill.queue.push(oldChampId);
      }
      extraSummary = `Trône : ${winnerP.name} · Série ${r.hill.streak} victoire${r.hill.streak > 1 ? 's' : ''} 🔥`;
    } else if (blackP) {
      r.hill.queue = r.hill.queue.filter(id => id !== blackP.id);
      r.hill.queue.push(blackP.id);
      extraSummary = `Nulle — Le Champion conserve son trône (${r.hill.streak}🔥)`;
    }
  }

  // 2. Mise à jour classements & rondes TOURNOI SUISSE
  let tournamentJustWonByMe = false;
  if (mode === 'swiss' && r.swiss) {
    if (winnerP) {
      r.swiss.scores[winnerP.id] = (r.swiss.scores[winnerP.id] || 0) + 1;
    } else {
      if (whiteP) r.swiss.scores[whiteP.id] = (r.swiss.scores[whiteP.id] || 0) + 0.5;
      if (blackP) r.swiss.scores[blackP.id] = (r.swiss.scores[blackP.id] || 0) + 0.5;
    }
    // Résoudre automatiquement les autres tables (ex. Bots entre eux) de la même ronde
    for (const pair of r.swiss.pairings || []) {
      const isCurrent = pair.w.id === whiteP?.id && pair.b.id === blackP?.id;
      if (isCurrent || pair.done) { pair.done = true; continue; }
      pair.done = true;
      const wWin = Math.random() >= 0.45;
      const winId = wWin ? pair.w.id : pair.b.id;
      r.swiss.scores[winId] = (r.swiss.scores[winId] || 0) + 1;
    }
    if (r.swiss.round >= r.swiss.totalRounds) {
      r.swiss.finished = true;
      const finalRanking = [...r.players].sort(
        (a, b) => (r.swiss.scores[b.id] || 0) - (r.swiss.scores[a.id] || 0) || (b.elo || 800) - (a.elo || 800)
      );
      r.swiss.winnerId = finalRanking[0]?.id || null;
      const champName = finalRanking[0]?.name || 'Vainqueur';
      extraSummary = `🏆 Tournoi terminé ! 1er : ${champName} (${r.swiss.scores[finalRanking[0]?.id] || 0} pts)`;
      if (r.swiss.winnerId === uid) tournamentJustWonByMe = true;
    } else {
      extraSummary = `Fin de la ronde ${r.swiss.round}/${r.swiss.totalRounds}`;
    }
  }

  // 3. Progression du joueur local (Victoires -> Bois/Métal/Or + Cavalier/Fou/Tour ; Tournoi -> Reine ; Survie -> Roi / Roi Immortel)
  const localPlayed = r.local || whiteP?.id === uid || blackP?.id === uid;
  if (localPlayed) {
    const localWon = r.local ? winnerColor === 'w' : winnerP?.id === uid;
    const localLost = r.local ? winnerColor === 'b' : loserP?.id === uid;
    const survivalStreakNow = mode === 'hill'
      ? (r.hill?.championId === uid ? r.hill.streak : 0)
      : null;

    if (winnerColor !== null || mode === 'hill' || tournamentJustWonByMe) {
      newlyUnlocked = recordMatchOutcome(state.player, {
        won: localWon ? true : localLost ? false : null,
        mode,
        tournamentWon: tournamentJustWonByMe,
        newSurvivalStreak: survivalStreakNow,
      });
      state.previewRankId = null;
      savePlayer();
    }
  }

  // Snapshot de la partie pour la relecture (avant de vider le salon)
  const reviewBundle = {
    snapshot: state.game.export(),
    players: [whiteP, blackP],
    winnerColor,
    reason,
    extra: extraSummary,
    orientation: state.orientation,
    ply: state.game.history.length,
  };

  r.started = false;
  r.activeMatch = null;
  syncRoomStructures();
  persistRoom();
  broadcast('room', r);

  const unlockHtml = newlyUnlocked.length
    ? newlyUnlocked.map(u => {
        const m = MATERIALS[u.material];
        return `<div class="unlock-card mat-border-${u.material}">
          <span class="unlock-glyph" style="color:${m.accent}">${PIECE_META[u.piece].glyph}</span>
          <div>
            <small>NOUVELLE PIÈCE 3D DÉBLOQUÉE !</small>
            <b style="color:${m.accent}">${u.title} (${m.label})</b>
          </div>
        </div>`;
      }).join('')
    : '';

  const nextActionLabel = mode === 'hill'
    ? 'Challenger suivant (Survie)'
    : mode === 'swiss' && !r.swiss?.finished
    ? `Lancer la Ronde ${(r.swiss?.round || 1) + 1}`
    : 'Rejouer';
  const canHostNext = r.local || r.host === uid;

  modal(`<div class="result-crown">${winnerP ? '♛' : '½'}</div>
    <p class="eyebrow"><span></span> PARTIE TERMINÉE</p>
    <h2>${winnerP ? `${escapeHtml(winnerP.name)} l’emporte` : 'Partie nulle'}</h2>
    <p class="modal-help">${reasonLabel(reason)}${extraSummary ? `<br><b>${escapeHtml(extraSummary)}</b>` : ''}</p>
    ${unlockHtml}
    <div class="result-actions">
      <button class="secondary modal-submit" data-lobby>${icon('users', 15)} ${r.local ? 'Retour au lobby' : 'Retour au salon'}</button>
      <button class="secondary modal-submit" data-home-menu>${icon('arrow', 15)} Menu principal</button>
      <button class="primary modal-submit" data-review>${icon('eye', 15)} Revoir la partie</button>
      ${canHostNext ? `<button class="text-action" data-next-match>${icon('play', 14)} ${nextActionLabel}</button>` : ''}
    </div>`);

  $('[data-lobby]').onclick = () => {
    $('.modal-backdrop')?.remove();
    state.game = null;
    state.review = null;
    if (r.local) {
      history.replaceState({}, '', location.pathname);
      renderHome();
    } else {
      renderRoom();
    }
  };
  $('[data-home-menu]').onclick = () => {
    $('.modal-backdrop')?.remove();
    state.game = null;
    state.review = null;
    history.replaceState({}, '', location.pathname);
    renderHome();
  };
  $('[data-review]').onclick = () => {
    $('.modal-backdrop')?.remove();
    openReview(reviewBundle);
  };
  $('[data-next-match]')?.addEventListener('click', () => {
    $('.modal-backdrop')?.remove();
    state.game = null;
    state.review = null;
    if (r.local) startLocal();
    else startCompetition();
  });
}

// Rejoue la partie depuis le début jusqu'au demi-coup (ply) demandé
function gameAtPly(snapshot, ply) {
  const game = new ChessGame();
  for (const move of (snapshot.history || []).slice(0, ply)) {
    game.move(move.from, move.to, move.promotion || 'q');
  }
  return game;
}

function openReview(bundle) {
  state.review = { ...bundle, ply: bundle.ply ?? bundle.snapshot.history.length };
  state.orientation = bundle.orientation || 'w';
  state.game = gameAtPly(bundle.snapshot, state.review.ply);
  state.selected = null;
  state.clocks.active = null;
  clearInterval(state.timer);
  clearTimeout(state.botTimeout);
  renderReview();
}

function setReviewPly(ply) {
  if (!state.review) return;
  const max = state.review.snapshot.history.length;
  state.review.ply = Math.max(0, Math.min(max, ply));
  state.game = gameAtPly(state.review.snapshot, state.review.ply);
  state.selected = null;
  renderReview();
}

function renderReview() {
  state.screen = 'review';
  const rev = state.review;
  const players = rev.players;
  const topColor = state.orientation === 'w' ? 'b' : 'w';
  const bottomColor = state.orientation;
  const winnerP = rev.winnerColor === 'w' ? players[0] : rev.winnerColor === 'b' ? players[1] : null;
  const title = winnerP ? `${winnerP.name} l’emporte` : 'Partie nulle';
  const ply = rev.ply;
  const max = rev.snapshot.history.length;

  const content = `<section class="game-shell review-shell">
    <div class="game-top">
      <button class="back-btn" data-exit-review>${icon('arrow')}</button>
      <div><small>RELECTURE</small><b>${escapeHtml(title)} · ${reasonLabel(rev.reason)}</b></div>
    </div>
    <div class="game-layout">
      <section class="board-column">
        ${playerBar(topColor, true, players)}
        <div class="board-wrap"><div class="chessboard">${boardHTML()}</div></div>
        ${playerBar(bottomColor, false, players)}
        <div class="review-nav">
          <button data-ply-go="0" title="Début" ${ply <= 0 ? 'disabled' : ''}>${icon('first', 16)}</button>
          <button data-ply-go="${ply - 1}" title="Coup précédent" ${ply <= 0 ? 'disabled' : ''}>${icon('prev', 16)}</button>
          <span class="review-ply">${ply} / ${max}</span>
          <button data-ply-go="${ply + 1}" title="Coup suivant" ${ply >= max ? 'disabled' : ''}>${icon('next', 16)}</button>
          <button data-ply-go="${max}" title="Fin" ${ply >= max ? 'disabled' : ''}>${icon('last', 16)}</button>
        </div>
      </section>
      <aside class="game-sidebar">
        <div class="tabs"><button class="active">COUPS</button></div>
        <div class="moves" data-moves>${movesHTML(rev.snapshot.history, ply)}</div>
        <div class="side-actions review-side">
          <button data-lobby-from-review>${icon('users', 14)} ${state.room?.local ? 'Retour au lobby' : 'Retour au salon'}</button>
          <button data-home-from-review>${icon('arrow', 14)} Menu principal</button>
        </div>
      </aside>
    </div></section>`;

  $('#app').innerHTML = `<main class="app game-screen">${content}</main>`;

  $$('.square').forEach(s => { s.onclick = null; });
  $$('[data-ply-go]').forEach(b => {
    b.onclick = () => setReviewPly(+b.dataset.plyGo);
  });
  $$('[data-ply]').forEach(b => {
    b.onclick = () => setReviewPly(+b.dataset.ply);
  });
  $('[data-exit-review]').onclick = () => {
    modal(`<p class="eyebrow"><span></span> RELECTURE</p><h2>Quitter la relecture ?</h2>
      <div class="result-actions">
        <button class="secondary modal-submit" data-lobby-from-review>${icon('users', 15)} ${state.room?.local ? 'Retour au lobby' : 'Retour au salon'}</button>
        <button class="secondary modal-submit" data-home-from-review>${icon('arrow', 15)} Menu principal</button>
        <button class="text-action" data-close>Rester</button>
      </div>`);
    $('[data-lobby-from-review]').onclick = leaveReviewToLobby;
    $('[data-home-from-review]').onclick = leaveReviewToHome;
  };
  $('[data-lobby-from-review]')?.addEventListener('click', leaveReviewToLobby);
  $('[data-home-from-review]')?.addEventListener('click', leaveReviewToHome);

  const movesBox = $('[data-moves]');
  const active = movesBox?.querySelector('.active-ply');
  active?.scrollIntoView({ block: 'nearest' });

  // Flèches du clavier : ← → début/fin avec Home/End
  window.onkeydown = e => {
    if (state.screen !== 'review' || !state.review) return;
    if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
    if (e.key === 'ArrowLeft') setReviewPly(state.review.ply - 1);
    else if (e.key === 'ArrowRight') setReviewPly(state.review.ply + 1);
    else if (e.key === 'Home') setReviewPly(0);
    else if (e.key === 'End') setReviewPly(state.review.snapshot.history.length);
  };
}

function leaveReviewToLobby() {
  $('.modal-backdrop')?.remove();
  window.onkeydown = null;
  state.review = null;
  state.game = null;
  if (state.room?.local) {
    history.replaceState({}, '', location.pathname);
    renderHome();
  } else if (state.room) {
    renderRoom();
  } else {
    renderHome();
  }
}

function leaveReviewToHome() {
  $('.modal-backdrop')?.remove();
  window.onkeydown = null;
  state.review = null;
  state.game = null;
  history.replaceState({}, '', location.pathname);
  renderHome();
}

function reasonLabel(r) {
  return ({
    mate: 'Échec et mat',
    stalemate: 'Pat',
    fifty: 'Règle des 50 coups',
    repetition: 'Triple répétition',
    material: 'Matériel insuffisant',
  }[r] || r);
}

function broadcastGame() {
  if (state.room?.local) return;
  broadcast('game', {
    game: state.game.export(),
    clocks: state.clocks,
    activeMatchPlayers: state.activeMatchPlayers,
  });
}

function toast(message) {
  $('.toast')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="toast">${escapeHtml(message)}</div>`);
  setTimeout(() => $('.toast')?.remove(), 2100);
}

function bindCommon() {
  $$('[data-home]').forEach(b => {
    b.onclick = () => {
      history.replaceState({}, '', location.pathname);
      renderHome();
    };
  });
  $$('[data-room-nav]').forEach(b => {
    b.onclick = () => (state.room && !state.room.local ? renderRoom() : showJoin());
  });
  $$('[data-armory]').forEach(b => { b.onclick = showArmoryModal; });
  $$('[data-profile]').forEach(b => { b.onclick = showProfileModal; });
  $$('[data-tournaments]').forEach(b => { b.onclick = renderTournaments; });
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  // Pas de profil dans cet onglet : le joueur se connecte ou s'inscrit avant tout le reste
  if (!state.profileId) return showWelcome();
  // Joueur d'avant les profils : il choisit d'abord son pseudo
  if (state.player.name === 'Novice') return showPseudoPrompt(startApp);
  startApp();
}

function startApp() {
  const code = new URLSearchParams(location.search).get('room');
  if (code && !location.hash.startsWith(INVITE_HASH)) joinRoom(code.toUpperCase());
  else renderHome();
  openInviteFromHash();
  window.addEventListener('hashchange', openInviteFromHash);
  startLobby();

  probeRelay().then(available => {
    state.relay = available;
    if (available) {
      openLobbySocket();
      return;
    }
    // Jeu servi comme simples fichiers : on arrête le relais et on met en avant l'invitation directe
    const socket = state.socket;
    state.socket = null;
    socket?.close();
    if (state.screen === 'room') renderRoom();
    const joinHint = $('[data-join] small');
    if (joinHint) joinHint.textContent = JOIN_HINT_DIRECT;
  });
}

boot();
