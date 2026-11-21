/**
 * Traductions de Fil.
 *
 * - La langue suit celle du téléphone (si Fil la parle, sinon l'anglais) ;
 *   on peut la forcer dans Paramètres → Langue.
 * - Le français (`locales/fr.json`) est la langue de référence : toute
 *   nouvelle clé s'y ajoute d'abord, puis dans les autres fichiers.
 * - Dans un composant : `const t = useT();` puis `t('music.sendTo', { name })`.
 *   Hors composant : `t(...)` importé d'ici.
 */
import './polyfills';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LANGS, resources, type LangCode } from './locales';

export { LANGS, type LangCode };

const LANG_KEY = 'fil_lang_v1';

function deviceLocales(): { languageCode?: string | null; languageScriptCode?: string | null; regionCode?: string | null }[] {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-localization').getLocales();
  } catch {
    try {
      return [{ languageCode: Intl.DateTimeFormat().resolvedOptions().locale.split('-')[0] }];
    } catch {
      return [];
    }
  }
}

/** Première langue du téléphone que Fil sait parler (sinon l'anglais). */
export function deviceLang(): LangCode {
  for (const l of deviceLocales()) {
    const code = (l.languageCode ?? '').toLowerCase();
    if (code in resources) return code as LangCode;
  }
  return 'en';
}

i18n.use(initReactI18next).init({
  resources,
  lng: deviceLang(),
  fallbackLng: ['en', 'fr'],
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Langue choisie à la main (null = celle du téléphone). */
export async function loadSavedLanguage(): Promise<LangCode | null> {
  try {
    const v = await AsyncStorage.getItem(LANG_KEY);
    if (v && v in resources) {
      if (i18n.language !== v) await i18n.changeLanguage(v);
      return v as LangCode;
    }
  } catch {
    // langue du téléphone
  }
  return null;
}

export async function setLanguage(code: LangCode | null) {
  try {
    if (code) await AsyncStorage.setItem(LANG_KEY, code);
    else await AsyncStorage.removeItem(LANG_KEY);
  } catch {
    // tant pis : la langue ne sera pas mémorisée
  }
  await i18n.changeLanguage(code ?? deviceLang());
}

export const t = (key: string, vars?: Record<string, unknown>): string => i18n.t(key, vars as any) as string;

/** `t` qui se met à jour quand on change de langue. */
export function useT() {
  return useTranslation().t as unknown as typeof t;
}

/** Langue en cours (code BCP 47, pour les dates : `toLocaleDateString(lang())`). */
export function lang(): string {
  return i18n.language || 'en';
}

export function useLang(): string {
  return useTranslation().i18n.language || 'en';
}

/** Langue écrite de droite à gauche (arabe…). */
export function isRTL(code = lang()) {
  return ['ar', 'he', 'fa', 'ur'].includes(code.split('-')[0]);
}

export default i18n;
