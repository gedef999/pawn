// Profils joueurs enregistrés sur l'appareil (localStorage), sans serveur.
// Chaque profil garde son pseudo et ses stats d'une visite à l'autre. Le profil actif est propre à
// l'onglet (sessionStorage), ce qui permet à deux joueurs d'utiliser deux onglets du même navigateur.
import { normalizePlayer } from './progression.js';

const PROFILES_KEY = 'pawn_profiles'; // { [profileId]: données du joueur }
const LAST_KEY = 'pawn_last_profile';
const SESSION_KEY = 'pawn_profile';
const LEGACY_KEY = 'pawn_player'; // ancien format : un seul joueur par navigateur
const BACKUP_PREFIX = 'PAWN-PROFIL.';

export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 16;

function readAll() {
  try {
    const all = JSON.parse(localStorage.getItem(PROFILES_KEY) || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(all));
}

function newProfileId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'p' + [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

// L'identité réseau (id) change à chaque onglet : elle n'est jamais enregistrée dans le profil
function stripId(player) {
  const { id, ...data } = player;
  return data;
}

export function cleanPseudo(raw) {
  return String(raw || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, PSEUDO_MAX);
}

// Retourne un message d'erreur, ou '' si le pseudo est valable. exceptId : profil en cours de renommage.
export function pseudoProblem(raw, exceptId = null) {
  const name = cleanPseudo(raw);
  if (name.length < PSEUDO_MIN) return `Le pseudo doit faire au moins ${PSEUDO_MIN} caractères.`;
  // « Novice » est le nom donné aux joueurs qui n'ont encore choisi aucun pseudo
  if (name.toLowerCase() === 'novice') return 'Ce pseudo est réservé : choisissez le vôtre.';
  const taken = Object.entries(readAll()).some(([id, p]) => id !== exceptId && String(p.name).toLowerCase() === name.toLowerCase());
  return taken ? 'Ce pseudo existe déjà sur cet appareil. Choisissez-le dans la liste ou prenez-en un autre.' : '';
}

export function listProfiles() {
  return Object.entries(readAll())
    .map(([id, data]) => ({ profileId: id, ...normalizePlayer(data, id), lastSeen: data.lastSeen || 0 }))
    .sort((a, b) => b.lastSeen - a.lastSeen);
}

export function getProfile(profileId) {
  const data = readAll()[profileId];
  return data ? normalizePlayer(data, profileId) : null;
}

export function saveProfile(profileId, player) {
  if (!profileId) return;
  const all = readAll();
  all[profileId] = { ...stripId(player), lastSeen: Date.now() };
  writeAll(all);
  localStorage.setItem(LAST_KEY, profileId);
}

export function createProfile(name, data = {}) {
  const profileId = newProfileId();
  const player = normalizePlayer({ ...data, name: cleanPseudo(name) }, profileId);
  saveProfile(profileId, player);
  return profileId;
}

export function deleteProfile(profileId) {
  const all = readAll();
  delete all[profileId];
  writeAll(all);
  if (localStorage.getItem(LAST_KEY) === profileId) localStorage.removeItem(LAST_KEY);
}

export function setActiveProfile(profileId) {
  sessionStorage.setItem(SESSION_KEY, profileId);
  localStorage.setItem(LAST_KEY, profileId);
}

// Profil de cet onglet : celui déjà choisi ici, sinon le seul profil existant. null = il faut choisir ou s'inscrire.
export function resolveActiveProfile() {
  migrateLegacyPlayer();
  const all = readAll();
  const chosen = sessionStorage.getItem(SESSION_KEY);
  if (chosen && all[chosen]) return chosen;
  const ids = Object.keys(all);
  if (ids.length === 1) {
    setActiveProfile(ids[0]);
    return ids[0];
  }
  return null;
}

// Les joueurs d'avant les profils gardent leur progression : elle devient leur premier profil
function migrateLegacyPlayer() {
  if (Object.keys(readAll()).length) return;
  try {
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
    if (!old || typeof old !== 'object') return;
    const profileId = newProfileId();
    saveProfile(profileId, normalizePlayer(old, profileId));
    localStorage.removeItem(LEGACY_KEY);
  } catch {}
}

// --- Sauvegarde / restauration d'un profil (pour le copier sur un autre appareil) ---

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binary, ch => ch.charCodeAt(0)));
}

export function exportProfileCode(player) {
  return BACKUP_PREFIX + toBase64Url(JSON.stringify({ v: 1, ...stripId(player) }));
}

// Retourne les données du joueur, ou lève Error('invalid')
export function readBackupCode(raw) {
  const text = String(raw || '').replace(/\s+/g, '');
  if (!text.startsWith(BACKUP_PREFIX)) throw new Error('invalid');
  try {
    const data = JSON.parse(fromBase64Url(text.slice(BACKUP_PREFIX.length)));
    if (!data || typeof data.name !== 'string' || cleanPseudo(data.name).length < PSEUDO_MIN) throw new Error('invalid');
    const player = normalizePlayer(data, 'import');
    player.name = cleanPseudo(data.name);
    return stripId(player);
  } catch {
    throw new Error('invalid');
  }
}

// Restaure un profil sauvegardé. Un profil du même pseudo déjà présent est remplacé. Retourne son identifiant.
export function restoreBackup(raw) {
  const data = readBackupCode(raw);
  const existing = Object.entries(readAll()).find(([, p]) => String(p.name).toLowerCase() === data.name.toLowerCase());
  if (existing) {
    saveProfile(existing[0], normalizePlayer(data, existing[0]));
    return existing[0];
  }
  return createProfile(data.name, data);
}
