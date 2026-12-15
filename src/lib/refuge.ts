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

export type HairStyle =
  | 'short' | 'spiky' | 'curly' | 'buzz' | 'quiff' | 'side'
  | 'bob' | 'long' | 'bun' | 'pony' | 'braids' | 'wavy';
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
/** Coiffures proposées selon la silhouette choisie. */
export const HAIR_BY_BODY: Record<Look['body'], HairStyle[]> = {
  m: ['short', 'side', 'quiff', 'spiky', 'curly', 'buzz'],
  f: ['long', 'wavy', 'bob', 'bun', 'pony', 'braids'],
};
export const HAIR_STYLES: HairStyle[] = [...HAIR_BY_BODY.m, ...HAIR_BY_BODY.f];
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
  const body: Look['body'] = Math.random() < 0.5 ? 'm' : 'f';
  return {
    body,
    skin: Math.floor(Math.random() * SKINS.length),
    hair: pick(HAIR_BY_BODY[body]),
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
  /** Graines du couple (batch32). */
  seeds?: number;
  /** Garde-manger : aliment → quantité (batch32). */
  pantry?: Partial<Record<FoodId, number>>;
  /** Produits des animaux à vendre (batch32). */
  goods?: Partial<Record<GoodId, number>>;
};

export type RefugeAnimal = {
  id: string;
  couple_id: string;
  species: Species;
  name: string | null;
  color: number;
  origin: 'start' | 'visit' | 'ferme';
  adopted_at: string;
  /** Bonheur (0-100) au moment `happiness_at` ; baisse ensuite (batch31). */
  happiness?: number;
  happiness_at?: string;
  /** Derniers soins de chacun : { user_id: { feed?: iso, pet?: iso } }. */
  harvested_at?: string | null;
  care?: Record<string, { feed?: string; pet?: string }>;
};

/** Le bonheur d'un animal maintenant (1 point de moins toutes les 90 min). */
export function currentHappiness(a: RefugeAnimal, now = Date.now()): number {
  if (a.happiness == null || !a.happiness_at) return 80;
  const lost = Math.floor((now - Date.parse(a.happiness_at)) / 5_400_000);
  return Math.max(0, Math.min(100, a.happiness - lost));
}

export type CareKind = 'feed' | 'pet';

export type CareResult = {
  ok: boolean;
  reason?: 'cooldown';
  next_at?: string;
  gain?: number;
  together?: boolean;
  animal: RefugeAnimal;
};

export type Vote = 'yes' | 'no' | 'wait';

/** Le choix du premier compagnon, à deux (batch30). */
export type RefugeStart = {
  couple_id: string;
  options: { species: Species; color: number }[];
  picks: Record<string, { species: Species; name: string }>;
  first_by: string | null;
  first_at: string | null;
  created_at: string;
};

/** Délai après le premier choix avant que celui-ci l'emporte. */
export const START_DEADLINE_MS = 4 * 60 * 60 * 1000;

/** Tirage local (si le batch30 n'est pas encore installé). */
export function localStartOptions(): RefugeStart['options'] {
  return [...SPECIES]
    .sort(() => Math.random() - 0.5)
    .slice(0, 4)
    .map((species) => ({ species, color: Math.floor(Math.random() * 4) }));
}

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

// ─── Marché : aliments, prix et préférences ─────────────────────────
// Doit rester aligné avec _rf_food_price et _rf_food_loved (batch32).

export type FoodId = 'carrot' | 'wheat' | 'corn' | 'cabbage' | 'tomato' | 'turnip' | 'milk';

/** Aliments du marché : prix en graines et tuile du pack Kenney Tiny Farm. */
export const FOODS: { id: FoodId; price: number; tile: number }[] = [
  { id: 'carrot', price: 2, tile: 8 },
  { id: 'wheat', price: 2, tile: 68 },
  { id: 'corn', price: 3, tile: 32 },
  { id: 'cabbage', price: 3, tile: 56 },
  { id: 'tomato', price: 3, tile: 44 },
  { id: 'turnip', price: 4, tile: 20 },
  { id: 'milk', price: 4, tile: 123 },
];

export const LOVED_FOODS: Record<Species, FoodId[]> = {
  dog: ['milk', 'carrot'],
  cat: ['milk'],
  rabbit: ['carrot', 'cabbage'],
  hen: ['wheat', 'corn'],
  pig: ['turnip', 'tomato'],
  fox: ['corn', 'milk'],
  hedgehog: ['tomato'],
  duck: ['wheat'],
  sheep: ['cabbage', 'wheat'],
  owl: ['corn'],
  panda: ['cabbage'],
  frog: ['tomato'],
};

export type ShopResult = {
  ok: boolean;
  reason?: 'seeds' | 'pantry' | 'cooldown' | 'closed';
  seeds: number;
  pantry: Partial<Record<FoodId, number>>;
};

export type FeedResult = ShopResult & {
  next_at?: string;
  gain?: number;
  loved?: boolean;
  together?: boolean;
  animal: RefugeAnimal;
};

// ─── Le marchand : un jour sur deux (heure de Paris) ────────────────
// Doit rester aligné avec _rf_market_open (batch32).

/** Numéro du jour (heure de Paris) depuis le 1er janvier 2026. */
export function parisDayIndex(d = new Date()): number {
  let ymd: string;
  try {
    ymd = d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  } catch {
    ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse('2026-01-01T00:00:00Z')) / 86400000);
}
export const marketOpen = (d = new Date()) => parisDayIndex(d) % 2 === 0;
/** Une fois sur deux, c'est la vieille dame qui tient le stand. */
export const vendorIsLady = (d = new Date()) => Math.floor(parisDayIndex(d) / 2) % 2 === 1;

// ─── Produits des animaux (notre marché) ────────────────────────────
// Doit rester aligné avec _rf_product, _rf_product_every, _rf_good_price.

export type GoodId = 'egg' | 'wool' | 'lard';

export const GOODS: { id: GoodId; emoji: string; price: number; every: string }[] = [
  { id: 'egg', emoji: '🥚', price: 4, every: '1d' },
  { id: 'wool', emoji: '🧶', price: 10, every: '3d' },
  { id: 'lard', emoji: '🥓', price: 12, every: '3d' },
];

export const PRODUCT_OF: Partial<Record<Species, GoodId>> = { hen: 'egg', duck: 'egg', sheep: 'wool', pig: 'lard' };

export type HarvestResult = {
  ok: boolean;
  reason?: 'none' | 'cooldown' | 'sad';
  next_at?: string;
  good?: GoodId;
  goods: Partial<Record<GoodId, number>>;
  animal: RefugeAnimal;
};

export type SellResult = {
  ok: boolean;
  reason?: 'stock';
  seeds: number;
  goods: Partial<Record<GoodId, number>>;
  earned?: number;
};

// ─── Humeur des animaux (vue du refuge) ─────────────────────────────

export type Mood = 'happy' | 'content' | 'meh' | 'sad' | 'angry';

export const MOOD_EMOJI: Record<Mood, string> = { happy: '😄', content: '🙂', meh: '😒', sad: '😢', angry: '😠' };

/**
 * L'humeur du moment, d'après le bonheur et le caractère de l'animal : un
 * animal malheureux devient triste, ou grognon s'il a mauvais caractère.
 */
export function animalMood(a: RefugeAnimal): Mood {
  const h = currentHappiness(a);
  const grumpy = seeded(a.id, 9) < 0.3;
  if (h >= 75) return 'happy';
  if (h >= 55) return 'content';
  if (h >= 40) return 'meh';
  return grumpy ? 'angry' : 'sad';
}
