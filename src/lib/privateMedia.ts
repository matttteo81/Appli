import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/**
 * Vocaux et GIF du couple : fichiers PRIVÉS, lus par un lien temporaire.
 *
 * La base garde l'adresse d'origine (…/object/public/<bucket>/<chemin>) comme
 * simple identifiant ; on en tire le chemin et on demande un lien signé, que
 * le serveur ne donne qu'aux deux membres du couple.
 */
const MARK = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/(voice|gifs)\/([^?]+)/;
const LIFE_S = 60 * 60 * 12;

export function privateMedia(url: string | null | undefined): { bucket: 'voice' | 'gifs'; path: string } | null {
  const m = url?.match(MARK);
  return m ? { bucket: m[1] as 'voice' | 'gifs', path: decodeURIComponent(m[2]) } : null;
}

const cache = new Map<string, { url: string; until: number }>();

/** Adresse lisible de chaque média. Absente du résultat si elle est indisponible. */
export async function signMedia(urls: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const todo: Record<string, { url: string; path: string }[]> = {};
  for (const url of new Set(urls)) {
    const media = privateMedia(url);
    const hit = cache.get(url);
    if (!media) out[url] = url;
    else if (hit && hit.until > Date.now()) out[url] = hit.url;
    else (todo[media.bucket] ??= []).push({ url, path: media.path });
  }
  for (const [bucket, items] of Object.entries(todo)) {
    const { data } = await supabase.storage.from(bucket).createSignedUrls(items.map((i) => i.path), LIFE_S);
    data?.forEach((d, i) => {
      const item = items[i];
      if (!d.signedUrl || !item) return;
      out[item.url] = d.signedUrl;
      // Renouvelé une heure avant la fin.
      cache.set(item.url, { url: d.signedUrl, until: Date.now() + (LIFE_S - 3600) * 1000 });
    });
  }
  return out;
}

/** Version React : se met à jour quand la liste change. */
export function useSignedMedia(urls: string[]): Record<string, string> {
  const key = [...new Set(urls)].sort().join('\n');
  const [signed, setSigned] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!key) return;
    let active = true;
    signMedia(key.split('\n'))
      .then((s) => { if (active) setSigned((prev) => ({ ...prev, ...s })); })
      .catch(() => {});
    return () => { active = false; };
  }, [key]);
  return signed;
}
