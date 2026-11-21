/**
 * GIF animés prédéfinis, embarqués dans l'appli (donc dispo partout, même
 * en Chine, sans service externe). On les référence par un id `builtin:<id>`.
 */
import type { ImageSourcePropType } from 'react-native';
import { t } from '../i18n';

const GIFS: { id: string; labelKey: string; source: ImageSourcePropType }[] = [
  { id: 'coeur-bat', labelKey: 'messages.gifs.heartBeat', source: require('../../assets/gifs/coeur-bat.gif') },
  { id: 'pluie-coeurs', labelKey: 'messages.gifs.heartRain', source: require('../../assets/gifs/pluie-coeurs.gif') },
  { id: 'deux-coeurs', labelKey: 'messages.gifs.twoHearts', source: require('../../assets/gifs/deux-coeurs.gif') },
  { id: 'explosion-coeurs', labelKey: 'messages.gifs.explosion', source: require('../../assets/gifs/explosion-coeurs.gif') },
  { id: 'coeur-arc', labelKey: 'messages.gifs.rainbow', source: require('../../assets/gifs/coeur-arc.gif') },
  { id: 'bonne-nuit', labelKey: 'messages.gifs.goodNight', source: require('../../assets/gifs/bonne-nuit.gif') },
];

/** `label` est traduit à chaque lecture (suit la langue de l'app). */
export const BUILTIN_GIFS: { id: string; readonly label: string; source: ImageSourcePropType }[] = GIFS.map((g) => ({
  id: g.id,
  source: g.source,
  get label() {
    return t(g.labelKey);
  },
}));

const BUILTIN_MAP: Record<string, ImageSourcePropType> = Object.fromEntries(
  BUILTIN_GIFS.map((g) => [g.id, g.source]),
);

/** Renvoie la source d'affichage pour un champ image_url de message. */
export function gifSource(imageUrl: string): ImageSourcePropType | null {
  if (imageUrl.startsWith('builtin:')) {
    return BUILTIN_MAP[imageUrl.slice('builtin:'.length)] ?? null;
  }
  return { uri: imageUrl };
}
