/**
 * Amorces de conversation — pour résoudre le « personne ne répond » :
 * quand une discussion est vide, on propose des ouvertures prêtes à envoyer,
 * dans la langue pratiquée, avec leur traduction.
 */
type Opener = { text: string; fr: string };

const OPENERS: Record<string, Opener[]> = {
  en: [
    { text: "Hi! How's your day going? 😊", fr: 'Salut ! Comment se passe ta journée ?' },
    { text: 'What made you start learning this language?', fr: "Qu'est-ce qui t'a donné envie d'apprendre cette langue ?" },
    { text: 'Can you teach me a useful everyday phrase?', fr: 'Tu peux m’apprendre une phrase utile du quotidien ?' },
  ],
  es: [
    { text: '¡Hola! ¿Qué tal tu día? 😊', fr: 'Salut ! Comment va ta journée ?' },
    { text: '¿Por qué empezaste a aprender este idioma?', fr: 'Pourquoi as-tu commencé cette langue ?' },
    { text: '¿Me enseñas una frase útil del día a día?', fr: 'Tu m’apprends une phrase utile du quotidien ?' },
  ],
  fr: [
    { text: 'Salut ! Comment se passe ta journée ? 😊', fr: 'Salut ! Comment se passe ta journée ?' },
    { text: 'Pourquoi apprends-tu cette langue ?', fr: 'Pourquoi apprends-tu cette langue ?' },
    { text: 'Tu peux m’apprendre une expression utile ?', fr: 'Tu peux m’apprendre une expression utile ?' },
  ],
  de: [
    { text: 'Hallo! Wie läuft dein Tag? 😊', fr: 'Salut ! Comment se passe ta journée ?' },
    { text: 'Warum lernst du diese Sprache?', fr: 'Pourquoi apprends-tu cette langue ?' },
    { text: 'Bringst du mir einen nützlichen Satz bei?', fr: 'Tu m’apprends une phrase utile ?' },
  ],
  it: [
    { text: 'Ciao! Come va la giornata? 😊', fr: 'Salut ! Comment se passe ta journée ?' },
    { text: 'Perché hai iniziato questa lingua?', fr: 'Pourquoi as-tu commencé cette langue ?' },
    { text: 'Mi insegni una frase utile di tutti i giorni?', fr: 'Tu m’apprends une phrase utile du quotidien ?' },
  ],
  pt: [
    { text: 'Oi! Como está o seu dia? 😊', fr: 'Salut ! Comment se passe ta journée ?' },
    { text: 'Por que você começou a aprender este idioma?', fr: 'Pourquoi as-tu commencé cette langue ?' },
    { text: 'Pode me ensinar uma frase útil do dia a dia?', fr: 'Tu m’apprends une phrase utile ?' },
  ],
  ja: [
    { text: 'こんにちは！今日はどうですか？😊', fr: 'Bonjour ! Comment se passe ta journée ?' },
    { text: 'なぜこの言語を勉強していますか？', fr: 'Pourquoi apprends-tu cette langue ?' },
    { text: '日常で使える表現を教えてくれますか？', fr: 'Tu m’apprends une expression du quotidien ?' },
  ],
  ko: [
    { text: '안녕하세요! 오늘 하루 어때요? 😊', fr: 'Bonjour ! Comment se passe ta journée ?' },
    { text: '왜 이 언어를 배우기 시작했어요?', fr: 'Pourquoi as-tu commencé cette langue ?' },
    { text: '매일 쓰는 유용한 표현 하나 알려줄래요?', fr: 'Tu m’apprends une expression utile ?' },
  ],
  zh: [
    { text: '你好！你今天过得怎么样？😊', fr: 'Bonjour ! Comment se passe ta journée ?' },
    { text: '你为什么开始学这门语言？', fr: 'Pourquoi as-tu commencé cette langue ?' },
    { text: '能教我一句日常用语吗？', fr: 'Tu m’apprends une phrase du quotidien ?' },
  ],
};

const FALLBACK = OPENERS.en;

/** Renvoie des amorces dans la langue cible (sinon anglais). */
export function icebreakersFor(langCode: string | undefined): Opener[] {
  if (langCode && OPENERS[langCode]) return OPENERS[langCode];
  return FALLBACK;
}
