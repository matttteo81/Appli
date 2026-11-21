/**
 * Les 5 langages de l'amour + un mini-quiz à choix forcé.
 * Chaque réponse pointe vers un langage ; on compte les points pour
 * dresser le profil de chacun, puis on compare les deux partenaires.
 */
import { t } from '../i18n';

export type Lang = 'words' | 'time' | 'gifts' | 'service' | 'touch';

export const LANGS: Record<
  Lang,
  { emoji: string; label: string; color: string; desc: string; tip: string }
> = {
  words: {
    emoji: '💬',
    get label() { return t('loveLanguages.words.label'); },
    color: '#EF8C7C',
    get desc() { return t('loveLanguages.words.desc'); },
    get tip() { return t('loveLanguages.words.tip'); },
  },
  time: {
    emoji: '⏳',
    get label() { return t('loveLanguages.time.label'); },
    color: '#A8C3A0',
    get desc() { return t('loveLanguages.time.desc'); },
    get tip() { return t('loveLanguages.time.tip'); },
  },
  gifts: {
    emoji: '🎁',
    get label() { return t('loveLanguages.gifts.label'); },
    color: '#F2A65A',
    get desc() { return t('loveLanguages.gifts.desc'); },
    get tip() { return t('loveLanguages.gifts.tip'); },
  },
  service: {
    emoji: '🤝',
    get label() { return t('loveLanguages.service.label'); },
    color: '#7FB0E0',
    get desc() { return t('loveLanguages.service.desc'); },
    get tip() { return t('loveLanguages.service.tip'); },
  },
  touch: {
    emoji: '🤗',
    get label() { return t('loveLanguages.touch.label'); },
    color: '#C58BC0',
    get desc() { return t('loveLanguages.touch.desc'); },
    get tip() { return t('loveLanguages.touch.tip'); },
  },
};

export const LANG_ORDER: Lang[] = ['words', 'time', 'gifts', 'service', 'touch'];

type Option = { text: string; lang: Lang };
export const LOVE_QUESTIONS: { a: Option; b: Option }[] = [
  {
    a: { get text() { return t('loveLanguages.q0a'); }, lang: 'words' },
    b: { get text() { return t('loveLanguages.q0b'); }, lang: 'time' },
  },
  {
    a: { get text() { return t('loveLanguages.q1a'); }, lang: 'gifts' },
    b: { get text() { return t('loveLanguages.q1b'); }, lang: 'service' },
  },
  {
    a: { get text() { return t('loveLanguages.q2a'); }, lang: 'touch' },
    b: { get text() { return t('loveLanguages.q2b'); }, lang: 'words' },
  },
  {
    a: { get text() { return t('loveLanguages.q3a'); }, lang: 'time' },
    b: { get text() { return t('loveLanguages.q3b'); }, lang: 'gifts' },
  },
  {
    a: { get text() { return t('loveLanguages.q4a'); }, lang: 'service' },
    b: { get text() { return t('loveLanguages.q4b'); }, lang: 'touch' },
  },
  {
    a: { get text() { return t('loveLanguages.q5a'); }, lang: 'words' },
    b: { get text() { return t('loveLanguages.q5b'); }, lang: 'gifts' },
  },
  {
    a: { get text() { return t('loveLanguages.q6a'); }, lang: 'time' },
    b: { get text() { return t('loveLanguages.q6b'); }, lang: 'touch' },
  },
  {
    a: { get text() { return t('loveLanguages.q7a'); }, lang: 'service' },
    b: { get text() { return t('loveLanguages.q7b'); }, lang: 'words' },
  },
  {
    a: { get text() { return t('loveLanguages.q8a'); }, lang: 'gifts' },
    b: { get text() { return t('loveLanguages.q8b'); }, lang: 'touch' },
  },
  {
    a: { get text() { return t('loveLanguages.q9a'); }, lang: 'time' },
    b: { get text() { return t('loveLanguages.q9b'); }, lang: 'service' },
  },
  {
    a: { get text() { return t('loveLanguages.q10a'); }, lang: 'touch' },
    b: { get text() { return t('loveLanguages.q10b'); }, lang: 'gifts' },
  },
  {
    a: { get text() { return t('loveLanguages.q11a'); }, lang: 'words' },
    b: { get text() { return t('loveLanguages.q11b'); }, lang: 'service' },
  },
  {
    a: { get text() { return t('loveLanguages.q12a'); }, lang: 'time' },
    b: { get text() { return t('loveLanguages.q12b'); }, lang: 'words' },
  },
  {
    a: { get text() { return t('loveLanguages.q13a'); }, lang: 'service' },
    b: { get text() { return t('loveLanguages.q13b'); }, lang: 'gifts' },
  },
  {
    a: { get text() { return t('loveLanguages.q14a'); }, lang: 'touch' },
    b: { get text() { return t('loveLanguages.q14b'); }, lang: 'time' },
  },
];

/** Transforme les réponses (langage choisi par question) en scores 0-100. */
export function scoreProfile(answers: Lang[]): Record<Lang, number> {
  const counts: Record<Lang, number> = { words: 0, time: 0, gifts: 0, service: 0, touch: 0 };
  for (const l of answers) counts[l]++;
  const total = answers.length || 1;
  const out = {} as Record<Lang, number>;
  for (const l of LANG_ORDER) out[l] = Math.round((counts[l] / total) * 100);
  return out;
}

export function topLang(profile: Record<Lang, number>): Lang {
  return LANG_ORDER.reduce((best, l) => (profile[l] > profile[best] ? l : best), LANG_ORDER[0]);
}
