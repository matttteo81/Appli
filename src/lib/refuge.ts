/**
 * Le refuge : catalogue des animaux, options des personnages et types.
 * Les espèces doivent rester alignées avec `_rf_species()` (batch29).
 */

export type Species =
  | 'dog' | 'cat' | 'rabbit' | 'hen' | 'pig' | 'fox'
  | 'hedgehog' | 'duck' | 'sheep' | 'owl' | 'panda' | 'frog';

export const SPECIES: Species[] = [
  'dog', 'cat', 'rabbit', 'hen', 'pig', 'fox', 'hedgehog', 'duck', 'sheep', 'owl', 'panda', 'frog',
];

/** Les compagnons qu'on peut choisir au tout début. */
export const STARTERS: Species[] = ['dog', 'cat', 'rabbit', 'hen'];

/** Nombre de phrases d'arrivée (clés refuge.phrase.0 … 7). */
export const PHRASES = 8;

/**
 * Couleurs par espèce : 4 variantes [corps, détail, ventre/museau].
 * La variante est tirée au hasard à l'arrivée (colonne `color`).
 */
export const PALETTES: Record<Species, [string, string, string][]> = {
  dog: [
    ['#E8C9A0', '#A7754A', '#FFF4E6'],
    ['#FFFFFF', '#3A3A3A', '#F4F4F4'],
    ['#E6B15C', '#B47A2E', '#FFF1D6'],
    ['#A9A9B3', '#5E5E6A', '#E9E9EE'],
  ],
  cat: [
    ['#F2A65A', '#C9772F', '#FFF1E0'],
    ['#9A9AA8', '#5D5D6B', '#EDEDF2'],
    ['#3B3540', '#1E1A22', '#6B6370'],
    ['#FFFFFF', '#E0A060', '#FFF5EA'],
  ],
  rabbit: [
    ['#FFFFFF', '#F2B8C6', '#FFF6F8'],
    ['#C49A6C', '#8B6440', '#F4E3CF'],
    ['#B8B8C2', '#7A7A86', '#EFEFF3'],
    ['#F5E6C8', '#D9B88A', '#FFFBF2'],
  ],
  hen: [
    ['#FFFFFF', '#E8453C', '#F7F2EA'],
    ['#C7783D', '#E8453C', '#E9B98A'],
    ['#3E3A40', '#E8453C', '#6A646E'],
    ['#F3C96B', '#E8453C', '#FFF0C8'],
  ],
  pig: [
    ['#F7B6C2', '#E48A9C', '#FBD3DA'],
    ['#F2C9B0', '#D99A80', '#F9E2D4'],
    ['#C9A38B', '#8E6A55', '#E6CDBC'],
    ['#F7B6C2', '#4A3B44', '#FBD3DA'],
  ],
  fox: [
    ['#EE8A3C', '#3B2A22', '#FFF6EC'],
    ['#F4F4F6', '#B9BBC6', '#FFFFFF'],
    ['#B8B4B0', '#4C4744', '#F2F0EE'],
    ['#C9532E', '#3B2A22', '#FFF1E6'],
  ],
  hedgehog: [
    ['#8B6A4F', '#F2DEC4', '#5A4232'],
    ['#B7A08A', '#F7EBDC', '#7D6650'],
    ['#6E625A', '#EDE2D6', '#463D37'],
    ['#C9A27A', '#FFF0DE', '#8C6A48'],
  ],
  duck: [
    ['#FFE066', '#F59B2E', '#FFF3B0'],
    ['#FFFFFF', '#F59B2E', '#F2F2F2'],
    ['#C9A57A', '#F59B2E', '#E9D3B6'],
    ['#7BB58C', '#F59B2E', '#C8B08C'],
  ],
  sheep: [
    ['#FFFFFF', '#3E3A40', '#F4F1EC'],
    ['#F2E6D6', '#7A5C48', '#FBF5EC'],
    ['#8C8C96', '#2E2B30', '#B5B5BE'],
    ['#FFFFFF', '#F2B8C6', '#F4F1EC'],
  ],
  owl: [
    ['#A07A5A', '#F2C14E', '#E8D3B8'],
    ['#F4F4F6', '#F2C14E', '#FFFFFF'],
    ['#7D7A86', '#F29B4E', '#C9C6D0'],
    ['#C98E5A', '#F2C14E', '#F2DCC0'],
  ],
  panda: [
    ['#FFFFFF', '#2E2B30', '#F7F5F2'],
    ['#D8693A', '#3A2A24', '#FFF2E8'],
    ['#FFFFFF', '#6B4A3A', '#F7F5F2'],
    ['#F2EDE6', '#2E2B30', '#FFFFFF'],
  ],
  frog: [
    ['#7CC36E', '#4E9A44', '#E8F6C8'],
    ['#5DB8A8', '#3C8C7E', '#D8F2EA'],
    ['#E8C64E', '#B8962E', '#FFF5C8'],
    ['#E07A8E', '#B8566A', '#FBE0E6'],
  ],
};

export function palette(species: string, color = 0): [string, string, string] {
  const p = PALETTES[species as Species] ?? PALETTES.dog;
  return p[Math.abs(color) % p.length];
}

// ----------------------------------------------------------------------
// Personnages
// ----------------------------------------------------------------------

export type HairStyle = 'short' | 'spiky' | 'curly' | 'bob' | 'long' | 'bun' | 'pony' | 'buzz';
export type EyeStyle = 'dot' | 'round' | 'happy' | 'lash';
export type Outfit = 'tee' | 'hoodie' | 'dress' | 'overalls';

export type Look = {
  body: 'm' | 'f';
  skin: number;
  hair: HairStyle;
  hairColor: number;
  eyes: EyeStyle;
  outfit: Outfit;
  outfitColor: number;
};

export const SKINS = ['#FFE3CC', '#F6CBA6', '#E5AC80', '#C98B5B', '#9C6542', '#6E452B'];
export const HAIR_COLORS = ['#2B2118', '#5A3A22', '#8B5A2B', '#D9A441', '#F0DFA8', '#C2452D', '#E58FB0', '#7A6BD1', '#B9B9C4'];
export const OUTFIT_COLORS = ['#F2A65A', '#EF8C7C', '#7FB0E0', '#A8C3A0', '#4A3B6B', '#F2D06B', '#FFFFFF', '#2E2B30'];
export const HAIR_STYLES: HairStyle[] = ['short', 'spiky', 'curly', 'buzz', 'bob', 'long', 'bun', 'pony'];
export const EYE_STYLES: EyeStyle[] = ['dot', 'round', 'happy', 'lash'];
export const OUTFITS: Outfit[] = ['tee', 'hoodie', 'dress', 'overalls'];

export const DEFAULT_LOOK: Look = {
  body: 'm',
  skin: 1,
  hair: 'short',
  hairColor: 1,
  eyes: 'dot',
  outfit: 'tee',
  outfitColor: 0,
};

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export function randomLook(): Look {
  const body = Math.random() < 0.5 ? 'm' : 'f';
  return {
    body,
    skin: Math.floor(Math.random() * SKINS.length),
    hair: body === 'f' ? pick(['bob', 'long', 'bun', 'pony', 'curly'] as HairStyle[]) : pick(['short', 'spiky', 'curly', 'buzz'] as HairStyle[]),
    hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
    eyes: pick(EYE_STYLES),
    outfit: body === 'f' ? pick(OUTFITS) : pick(['tee', 'hoodie', 'overalls'] as Outfit[]),
    outfitColor: Math.floor(Math.random() * OUTFIT_COLORS.length),
  };
}

/** Complète un personnage venu de la base (anciennes versions, champs manquants). */
export function normalizeLook(raw: unknown): Look | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Look>;
  if (!r.hair) return null;
  return { ...DEFAULT_LOOK, ...r };
}

// ----------------------------------------------------------------------
// Données
// ----------------------------------------------------------------------

export type RefugeRow = {
  couple_id: string;
  started_at: string;
  next_visit_at: string;
  visits_count: number;
};

export type RefugeAnimal = {
  id: string;
  couple_id: string;
  species: Species;
  name: string | null;
  color: number;
  origin: 'start' | 'visit' | 'ferme';
  adopted_at: string;
};

export type Vote = 'yes' | 'no' | 'wait';

export type RefugeVisit = {
  id: string;
  couple_id: string;
  species: Species;
  color: number;
  phrase: number;
  votes: Record<string, Vote>;
  status: 'waiting' | 'adopted' | 'left';
  arrived_at: string;
  expires_at: string;
  resolved_at: string | null;
  animal_id: string | null;
};

/** Petit générateur pseudo-aléatoire stable (positions des animaux). */
export function seeded(id: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}
