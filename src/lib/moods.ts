import { t } from '../i18n';

/**
 * Petites humeurs sélectionnables, partagées avec le partenaire.
 * `label` est la valeur enregistrée en base (`mood_label`, en français) :
 * elle sert d'identifiant ; on affiche toujours `moodLabel(label)`.
 */
export const MOODS: { id: string; emoji: string; label: string }[] = [
  { id: 'inLove', emoji: '😍', label: 'Amoureux·se' },
  { id: 'happy', emoji: '😊', label: 'Heureux·se' },
  { id: 'serene', emoji: '😌', label: 'Serein·e' },
  { id: 'cuddly', emoji: '🥰', label: 'Câlin·e' },
  { id: 'tired', emoji: '😴', label: 'Fatigué·e' },
  { id: 'nostalgic', emoji: '😔', label: 'Nostalgique' },
  { id: 'missYou', emoji: '😢', label: 'Tu me manques' },
  { id: 'grumpy', emoji: '😠', label: 'Grognon' },
  { id: 'excited', emoji: '🤩', label: 'Excité·e' },
  { id: 'party', emoji: '🥳', label: 'La fête' },
  { id: 'stressed', emoji: '😰', label: 'Stressé·e' },
  { id: 'sick', emoji: '🤒', label: 'Malade' },
];

/** Libellé affiché (dans la langue courante) d'une humeur enregistrée. */
export function moodLabel(stored: string): string;
export function moodLabel(stored: string | null | undefined): string | null;
export function moodLabel(stored: string | null | undefined): string | null {
  if (stored == null) return null;
  const m = MOODS.find((x) => x.label === stored);
  return m ? t(`moods.${m.id}`) : stored;
}
