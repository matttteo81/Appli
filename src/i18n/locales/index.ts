import fr from './fr.json';
import en from './en.json';
import es from './es.json';
import de from './de.json';
import it from './it.json';
import pt from './pt.json';
import nl from './nl.json';
import pl from './pl.json';
import tr from './tr.json';
import ru from './ru.json';
import uk from './uk.json';
import ar from './ar.json';
import hi from './hi.json';
import zh from './zh.json';
import ja from './ja.json';
import ko from './ko.json';
import id from './id.json';
import vi from './vi.json';
import th from './th.json';
import sv from './sv.json';

/** Langues de Fil, avec leur nom dans leur propre langue. */
export const LANGS = [
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'pl', name: 'Polski' },
  { code: 'sv', name: 'Svenska' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'ru', name: 'Русский' },
  { code: 'uk', name: 'Українська' },
  { code: 'ar', name: 'العربية' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'th', name: 'ไทย' },
  { code: 'zh', name: '中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
] as const;

export type LangCode = (typeof LANGS)[number]['code'];

export const resources: Record<LangCode, { translation: Record<string, unknown> }> = {
  fr: { translation: fr },
  en: { translation: en },
  es: { translation: es },
  de: { translation: de },
  it: { translation: it },
  pt: { translation: pt },
  nl: { translation: nl },
  pl: { translation: pl },
  sv: { translation: sv },
  tr: { translation: tr },
  ru: { translation: ru },
  uk: { translation: uk },
  ar: { translation: ar },
  hi: { translation: hi },
  id: { translation: id },
  vi: { translation: vi },
  th: { translation: th },
  zh: { translation: zh },
  ja: { translation: ja },
  ko: { translation: ko },
};
