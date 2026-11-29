// Système complet de grades, matières et déblocages — Pawn Chess Arena

export const MATERIALS = {
  wood: {
    id: 'wood',
    label: 'Bois Sculpté',
    short: 'BOIS',
    badgeColor: '#b98252',
    accent: '#d39b6a',
    glow: 'rgba(205, 142, 82, 0.35)',
  },
  metal: {
    id: 'metal',
    label: 'Acier Forgé',
    short: 'MÉTAL',
    badgeColor: '#9fb4c7',
    accent: '#c5d7e8',
    glow: 'rgba(165, 198, 230, 0.38)',
  },
  gold: {
    id: 'gold',
    label: 'Or Royal',
    short: 'OR',
    badgeColor: '#e6be63',
    accent: '#f7d889',
    glow: 'rgba(242, 198, 92, 0.48)',
  },
  immortal: {
    id: 'immortal',
    label: 'Immortel Obscur',
    short: 'IMMORTEL',
    badgeColor: '#8f151e',
    accent: '#d43b47',
    glow: 'rgba(155, 18, 30, 0.55)',
  },
};

export const PIECE_META = {
  pawn: { id: 'pawn', name: 'Pion', levelLabel: 'Niveau 1 · Novice', glyph: '♟', order: 1 },
  knight: { id: 'knight', name: 'Cavalier', levelLabel: 'Niveau 2 · Écuyer', glyph: '♞', order: 2 },
  bishop: { id: 'bishop', name: 'Fou', levelLabel: 'Niveau 3 · Stratège', glyph: '♝', order: 3 },
  rook: { id: 'rook', name: 'Tour', levelLabel: 'Niveau 4 · Bastion', glyph: '♜', order: 4 },
  queen: { id: 'queen', name: 'Reine', levelLabel: 'Prestige · Champion de Tournoi', glyph: '♛', order: 5 },
  king: { id: 'king', name: 'Roi', levelLabel: 'Légende · Maître de Survie', glyph: '♚', order: 6 },
};

export const RANKS = [
  // Niveau 1 : Pion (0, 1, 2 victoires)
  { id: 'pawn_wood', piece: 'pawn', material: 'wood', prestige: 1, title: 'Pion Novice', subtitle: 'NIV. 1 · BOIS', track: 'wins', req: 0, requirementText: 'Grade de départ (Novice)' },
  { id: 'pawn_metal', piece: 'pawn', material: 'metal', prestige: 2, title: 'Pion de Fer', subtitle: 'NIV. 1 · MÉTAL', track: 'wins', req: 1, requirementText: '1 victoire cumulée' },
  { id: 'pawn_gold', piece: 'pawn', material: 'gold', prestige: 3, title: 'Pion d’Or', subtitle: 'NIV. 1 · OR', track: 'wins', req: 2, requirementText: '2 victoires cumulées' },

  // Niveau 2 : Cavalier (3, 4, 5 victoires)
  { id: 'knight_wood', piece: 'knight', material: 'wood', prestige: 4, title: 'Cavalier Novice', subtitle: 'NIV. 2 · BOIS', track: 'wins', req: 3, requirementText: '3 victoires cumulées' },
  { id: 'knight_metal', piece: 'knight', material: 'metal', prestige: 5, title: 'Cavalier d’Acier', subtitle: 'NIV. 2 · MÉTAL', track: 'wins', req: 4, requirementText: '4 victoires cumulées' },
  { id: 'knight_gold', piece: 'knight', material: 'gold', prestige: 6, title: 'Cavalier d’Or', subtitle: 'NIV. 2 · OR', track: 'wins', req: 5, requirementText: '5 victoires cumulées' },

  // Niveau 3 : Fou (6, 7, 8 victoires)
  { id: 'bishop_wood', piece: 'bishop', material: 'wood', prestige: 7, title: 'Fou Initié', subtitle: 'NIV. 3 · BOIS', track: 'wins', req: 6, requirementText: '6 victoires cumulées' },
  { id: 'bishop_metal', piece: 'bishop', material: 'metal', prestige: 8, title: 'Fou d’Acier', subtitle: 'NIV. 3 · MÉTAL', track: 'wins', req: 7, requirementText: '7 victoires cumulées' },
  { id: 'bishop_gold', piece: 'bishop', material: 'gold', prestige: 9, title: 'Fou d’Or', subtitle: 'NIV. 3 · OR', track: 'wins', req: 8, requirementText: '8 victoires cumulées' },

  // Niveau 4 : Tour (9, 10, 11 victoires)
  { id: 'rook_wood', piece: 'rook', material: 'wood', prestige: 10, title: 'Tour de Garde', subtitle: 'NIV. 4 · BOIS', track: 'wins', req: 9, requirementText: '9 victoires cumulées' },
  { id: 'rook_metal', piece: 'rook', material: 'metal', prestige: 11, title: 'Tour d’Acier', subtitle: 'NIV. 4 · MÉTAL', track: 'wins', req: 10, requirementText: '10 victoires cumulées' },
  { id: 'rook_gold', piece: 'rook', material: 'gold', prestige: 12, title: 'Tour d’Or', subtitle: 'NIV. 4 · OR', track: 'wins', req: 11, requirementText: '11 victoires cumulées' },

  // Prestige Tournoi : Reine (1, 2, 3 tournois remportés)
  { id: 'queen_wood', piece: 'queen', material: 'wood', prestige: 13, title: 'Reine des Tournois', subtitle: 'TOURNOI · BOIS', track: 'tournamentWins', req: 1, requirementText: 'Gagner 1 tournoi' },
  { id: 'queen_metal', piece: 'queen', material: 'metal', prestige: 14, title: 'Reine d’Acier', subtitle: 'TOURNOI · MÉTAL', track: 'tournamentWins', req: 2, requirementText: 'Gagner 2 tournois' },
  { id: 'queen_gold', piece: 'queen', material: 'gold', prestige: 15, title: 'Reine d’Or', subtitle: 'TOURNOI · OR', track: 'tournamentWins', req: 3, requirementText: 'Gagner 3 tournois' },

  // Prestige Survie : Roi (3, 4, 5 de suite) & Roi Immortel (6 de suite)
  { id: 'king_wood', piece: 'king', material: 'wood', prestige: 16, title: 'Roi Survivant', subtitle: 'SURVIE · BOIS', track: 'bestSurvivalStreak', req: 3, requirementText: '3 victoires de suite en Survie' },
  { id: 'king_metal', piece: 'king', material: 'metal', prestige: 17, title: 'Roi d’Acier', subtitle: 'SURVIE · MÉTAL', track: 'bestSurvivalStreak', req: 4, requirementText: '4 victoires de suite en Survie' },
  { id: 'king_gold', piece: 'king', material: 'gold', prestige: 18, title: 'Roi d’Or', subtitle: 'SURVIE · OR', track: 'bestSurvivalStreak', req: 5, requirementText: '5 victoires de suite en Survie' },
  { id: 'king_immortal', piece: 'king', material: 'immortal', prestige: 19, title: 'Roi Immortel', subtitle: 'TRANSCENDANT · ULTIME', track: 'bestSurvivalStreak', req: 6, requirementText: '6 victoires de suite en Survie' },
];

export function normalizePlayer(raw, fallbackId) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const player = {
    id: base.id || fallbackId,
    name: base.name || 'Novice',
    elo: Number.isFinite(base.elo) ? base.elo : 800,
    wins: Number.isFinite(base.wins) ? base.wins : 0,
    gamesPlayed: Number.isFinite(base.gamesPlayed) ? base.gamesPlayed : 0,
    tournamentWins: Number.isFinite(base.tournamentWins) ? base.tournamentWins : 0,
    survivalStreak: Number.isFinite(base.survivalStreak) ? base.survivalStreak : 0,
    bestSurvivalStreak: Number.isFinite(base.bestSurvivalStreak) ? base.bestSurvivalStreak : 0,
    equippedRankId: base.equippedRankId || null,
  };
  const highest = getHighestUnlockedRank(player);
  if (!player.equippedRankId || !isRankUnlocked(player, getRankById(player.equippedRankId))) {
    player.equippedRankId = highest.id;
  }
  syncPlayerBadgeFields(player);
  return player;
}

export function getRankById(id) {
  return RANKS.find(r => r.id === id) || RANKS[0];
}

export function isRankUnlocked(player, rank) {
  if (!rank) return false;
  if (rank.track === 'wins') return (player.wins || 0) >= rank.req;
  if (rank.track === 'tournamentWins') return (player.tournamentWins || 0) >= rank.req;
  if (rank.track === 'bestSurvivalStreak') return (player.bestSurvivalStreak || 0) >= rank.req;
  return false;
}

export function getUnlockedRanks(player) {
  return RANKS.filter(r => isRankUnlocked(player, r));
}

export function getHighestUnlockedRank(player) {
  const unlocked = getUnlockedRanks(player);
  return unlocked.reduce((best, cur) => (cur.prestige > best.prestige ? cur : best), RANKS[0]);
}

export function getActiveRank(player) {
  const chosen = player?.equippedRankId ? getRankById(player.equippedRankId) : null;
  if (chosen && isRankUnlocked(player, chosen)) return chosen;
  return getHighestUnlockedRank(player || {});
}

export function syncPlayerBadgeFields(player) {
  const active = getActiveRank(player);
  const pieceMeta = PIECE_META[active.piece];
  const matMeta = MATERIALS[active.material];
  player.grade = pieceMeta.name;
  player.piece = active.piece;
  player.material = active.material;
  player.rankTitle = active.title;
  player.materialLabel = matMeta.short;
  return player;
}

export function getNextMilestone(player) {
  const wins = player.wins || 0;
  const nextLinear = RANKS.find(r => r.track === 'wins' && r.req > wins);
  if (nextLinear) {
    const prevReq = Math.max(0, nextLinear.req - 1);
    return {
      rank: nextLinear,
      current: wins,
      target: nextLinear.req,
      percent: Math.min(100, Math.max(6, Math.round(((wins - prevReq) / Math.max(1, nextLinear.req - prevReq)) * 100))),
      label: `${nextLinear.title} (${MATERIALS[nextLinear.material].label})`,
      hint: `${wins} / ${nextLinear.req} victoires`,
    };
  }
  const tWins = player.tournamentWins || 0;
  if (tWins < 3) {
    const nextQueen = RANKS.find(r => r.track === 'tournamentWins' && r.req > tWins);
    return {
      rank: nextQueen,
      current: tWins,
      target: nextQueen.req,
      percent: Math.round((tWins / nextQueen.req) * 100),
      label: `${nextQueen.title} — Gagner un Tournoi`,
      hint: `${tWins} / ${nextQueen.req} tournois`,
    };
  }
  const sBest = player.bestSurvivalStreak || 0;
  if (sBest < 6) {
    const nextKing = RANKS.find(r => r.track === 'bestSurvivalStreak' && r.req > sBest);
    return {
      rank: nextKing,
      current: sBest,
      target: nextKing.req,
      percent: Math.round((sBest / nextKing.req) * 100),
      label: `${nextKing.title} — Série en Survie`,
      hint: `${sBest} / ${nextKing.req} survie`,
    };
  }
  return {
    rank: getRankById('king_immortal'),
    current: 19,
    target: 19,
    percent: 100,
    label: 'Roi Immortel atteint — Tous les grades maîtrisés',
    hint: 'MAX',
  };
}

export function recordMatchOutcome(player, { won, mode, tournamentWon = false, newSurvivalStreak = null }) {
  const beforeIds = new Set(getUnlockedRanks(player).map(r => r.id));
  player.gamesPlayed = (player.gamesPlayed || 0) + 1;

  if (won) {
    player.wins = (player.wins || 0) + 1;
    player.elo = (player.elo || 800) + 18;
  } else if (won === false) {
    player.elo = Math.max(400, (player.elo || 800) - 10);
  }

  if (mode === 'hill') {
    if (typeof newSurvivalStreak === 'number') {
      player.survivalStreak = newSurvivalStreak;
    } else {
      player.survivalStreak = won ? (player.survivalStreak || 0) + 1 : 0;
    }
    if (player.survivalStreak > (player.bestSurvivalStreak || 0)) {
      player.bestSurvivalStreak = player.survivalStreak;
    }
  }

  if (tournamentWon) {
    player.tournamentWins = (player.tournamentWins || 0) + 1;
    player.elo = (player.elo || 800) + 35;
  }

  const afterUnlocked = getUnlockedRanks(player);
  const newlyUnlocked = afterUnlocked.filter(r => !beforeIds.has(r.id));
  if (newlyUnlocked.length) {
    const bestNew = newlyUnlocked.reduce((a, b) => (b.prestige > a.prestige ? b : a));
    const currentEquipped = getActiveRank(player);
    if (bestNew.prestige >= currentEquipped.prestige) {
      player.equippedRankId = bestNew.id;
    }
  }
  syncPlayerBadgeFields(player);
  return newlyUnlocked;
}
