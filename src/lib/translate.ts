import { supabase } from './supabase';

/**
 * Traduction des messages.
 *
 * Aujourd'hui : MyMemory (gratuit, sans clé) appelé directement.
 * Plus tard (Azure, meilleure qualité) : passe `USE_EDGE_FN` à `true` une fois
 * la fonction serveur `translate` déployée avec la clé Azure. Rien d'autre ne
 * change côté app — la clé reste côté serveur, jamais dans l'app.
 */
const USE_EDGE_FN = false;

/** Langue de lecture = langue de l'appareil (via Intl, intégré à Hermes). */
export function readerLang(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale; // ex. « fr-FR »
    return (loc.split('-')[0] || 'fr').toLowerCase();
  } catch {
    return 'fr';
  }
}

const FR_WORDS = new Set(
  'je tu il elle on nous vous ils elles le la les un une des du de et est suis es sommes êtes sont pas ne que qui quoi oui non avec pour dans sur mon ma mes ton ta tes bonjour salut coucou merci bien très trop aussi mais ça ce cette comment pourquoi quand où toi moi aime manques bisous amour'.split(
    ' ',
  ),
);
const EN_WORDS = new Set(
  'i you he she we they the a an and is am are was were not no yes with for in on my your his her our hi hello hey thanks thank good very too also but this that how why when where what who do does did have has miss love babe now just see sorry fine about really'.split(
    ' ',
  ),
);

/**
 * Détection légère de la langue d'un message : « zh », « fr », « en », ou
 * « und » (indéterminé : trop court, ponctuation, emoji…).
 */
export function detectLang(text: string): string {
  if (/[㐀-䶿一-鿿豈-﫿]/.test(text)) return 'zh';
  const words = text.toLowerCase().match(/[a-zàâäçéèêëîïôöùûüÿœ']+/g) ?? [];
  let fr = /[àâçéèêëîïôùûœ]/i.test(text) ? 1 : 0;
  let en = 0;
  for (const w of words) {
    const bare = w.replace(/^(j|l|d|c|m|t|s|n|qu)'/, '');
    if (FR_WORDS.has(w) || FR_WORDS.has(bare)) fr++;
    if (EN_WORDS.has(w) || EN_WORDS.has(w.replace(/'(m|s|re|ve|ll|d|t)$/, ''))) en++;
  }
  if (fr === 0 && en === 0) return 'und';
  if (fr === en) return 'und';
  return fr > en ? 'fr' : 'en';
}

/** Faut-il proposer « Traduire » ? Oui si la langue est connue et différente. */
export function needsTranslation(text: string, reader: string): boolean {
  const src = detectLang(text);
  return src !== 'und' && src !== reader;
}

/** MyMemory attend des codes précis pour le chinois. */
function apiLang(code: string): string {
  return code === 'zh' ? 'zh-CN' : code;
}

const cache = new Map<string, string>();

async function viaMyMemory(text: string, target: string, source: string): Promise<string | null> {
  // Le « | » de langpair DOIT être encodé (%7C). Laissé tel quel, l'URL est
  // invalide et iOS la ré-encode en entier : le texte partait doublement
  // encodé et revenait sous la forme « I'm%20fine… ».
  const url =
    'https://api.mymemory.translated.net/get?q=' +
    encodeURIComponent(text) +
    '&langpair=' +
    encodeURIComponent(`${apiLang(source)}|${apiLang(target)}`);
  const res = await fetch(url);
  const json: any = await res.json();
  let out = json?.responseData?.translatedText;
  if (typeof out !== 'string' || !out.trim()) return null;
  // Ceinture et bretelles : si le service renvoie quand même du texte encodé.
  if (/%[0-9A-Fa-f]{2}/.test(out)) {
    try {
      out = decodeURIComponent(out);
    } catch {
      // on garde le texte tel quel
    }
  }
  // Traduction identique au texte d'origine : rien d'utile à afficher.
  if (out.trim().toLowerCase() === text.trim().toLowerCase()) return null;
  return out;
}

async function viaEdge(text: string, target: string, source: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('translate', {
    body: { text, to: target, from: source },
  });
  if (error) return null;
  const out = (data as any)?.translated;
  return typeof out === 'string' && out.trim() ? out : null;
}

/**
 * Traduit `text` vers `target`. Renvoie null si la source == cible ou en cas
 * d'échec. Les résultats sont mis en cache pour ne pas retraduire deux fois.
 */
export async function translateText(
  text: string,
  target: string,
  source?: string,
): Promise<string | null> {
  const src = source ?? detectLang(text);
  if (src === target || src === 'und') return null;
  const key = `${src}|${target}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const out = USE_EDGE_FN
      ? await viaEdge(text, target, src)
      : await viaMyMemory(text, target, src);
    if (out) cache.set(key, out);
    return out;
  } catch {
    return null;
  }
}
