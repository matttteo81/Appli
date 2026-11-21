// Données des jeux à deux.
//
// Les textes sont dans les traductions (`gamesData.*`) : on garde ici des
// indices stables. Les réponses enregistrées en base (`game_responses.item_key`)
// sont l'indice de la question, donc les deux partenaires voient la même
// question même s'ils n'ont pas la même langue.
import i18n, { LANGS, t } from '../i18n';

/**
 * Mots à faire deviner en dessinant. Ces mots français servent d'IDENTIFIANTS :
 * c'est eux qui sont enregistrés dans `pictionary.word` (ne pas les changer ni
 * les réordonner). L'affichage passe par `pictionaryWord()`.
 */
export const PICTIONARY_WORDS: string[] = [
  'chat', 'maison', 'soleil', 'voiture', 'arbre', 'fleur', 'cœur', 'avion',
  'pizza', 'lune', 'poisson', 'téléphone', 'montagne', 'parapluie', 'guitare',
  'robot', 'fusée', 'glace', 'ballon', 'clé', 'lunettes', 'vélo', 'papillon',
  'cadeau', 'fantôme', 'ananas', 'chapeau', 'échelle', 'tortue', 'nuage',
  'gâteau', 'étoile', 'chien', 'oiseau', 'bateau', 'château', 'serpent',
  'champignon', 'bougie', 'escargot', 'pomme', 'banane', 'sapin', 'ours',
  'lit', 'chaise', 'horloge', 'crayon', 'ampoule', 'valise',
];

/** Le mot à dessiner (identifiant français stocké en base) dans la langue en cours. */
export function pictionaryWord(id: string): string {
  const i = PICTIONARY_WORDS.indexOf(id);
  return i < 0 ? id : t(`gamesData.words.${i}`);
}

/** Toutes les façons d'écrire ce mot (identifiant + chaque traduction de Fil). */
export function pictionaryAnswers(id: string): string[] {
  const i = PICTIONARY_WORDS.indexOf(id);
  if (i < 0) return [id];
  const out = new Set<string>([id]);
  for (const l of LANGS) {
    const v = i18n.t(`gamesData.words.${i}`, { lng: l.code }) as string;
    if (v) out.add(v);
  }
  return [...out];
}

/** « Tu préfères ? » : deux options, chacun vote, on compare. */
export const TU_PREFERES_COUNT = 25;
export function tuPreferes(i: number): { a: string; b: string } {
  return { a: t(`gamesData.prefer.${i}.a`), b: t(`gamesData.prefer.${i}.b`) };
}

export const QUI_PROMPTS_COUNT = 22;
export const quiPrompt = (i: number) => t(`gamesData.who.${i}`);

export const KNOW_QUESTIONS_COUNT = 12;
export const knowQuestion = (i: number) => t(`gamesData.know.${i}`);

// Les 36 questions (version condensée, 3 séries).
export const Q36_QUESTIONS_COUNT = 36;
export const q36Question = (i: number) => t(`gamesData.q36.${i}`);
