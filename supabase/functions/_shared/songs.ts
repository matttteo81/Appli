// =====================================================================
// Lecture d'un lien de musique partagé (Spotify, Apple Music, Deezer,
// YouTube / YouTube Music, ou n'importe quelle page avec des balises og:).
// Aucun compte ni clé : on n'utilise que les pages et API publiques.
// =====================================================================

export type Song = {
  url: string;
  title: string;
  artist: string;
  art: string | null;
  service: 'spotify' | 'apple' | 'deezer' | 'youtube' | 'other';
};

/** Premier lien http(s) trouvé dans un texte partagé. */
export function firstUrl(text: string): string | null {
  const m = String(text ?? '').match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[),.;!?]+$/, '') : null;
}

const UA = 'facebookexternalhit/1.1';

async function getJson(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(String(r.status));
  return await r.json();
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** Balises og: d'une page (en suivant les redirections des liens courts). */
async function og(url: string): Promise<{ finalUrl: string; tags: Record<string, string> }> {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  const html = (await r.text()).slice(0, 400_000);
  const tags: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    const val = tag.match(/content=["']([^"']*)["']/i)?.[1];
    if (key && val != null && !(key in tags)) tags[key] = decode(val);
  }
  if (!tags['og:title']) {
    const t = html.match(/<title>([^<]*)<\/title>/i)?.[1];
    if (t) tags['og:title'] = decode(t.trim());
  }
  return { finalUrl: r.url || url, tags };
}

function serviceOf(u: string): Song['service'] {
  if (/spotify\.(com|link)/i.test(u)) return 'spotify';
  if (/music\.apple\.com|itunes\.apple\.com/i.test(u)) return 'apple';
  if (/deezer\.(com|page\.link)|dzr\.page\.link|link\.deezer\.com/i.test(u)) return 'deezer';
  if (/youtube\.com|youtu\.be/i.test(u)) return 'youtube';
  return 'other';
}

/** Seuls les liens de services de musique sont lus (jamais une adresse quelconque). */
const MUSIC_HOSTS = /(^|\.)(spotify\.com|spotify\.link|apple\.com|deezer\.com|deezer\.page\.link|dzr\.page\.link|youtube\.com|youtu\.be|soundcloud\.com|tidal\.com|amazon\.[a-z.]+|qq\.com|163\.com|163cn\.tv|anghami\.com|boomplay\.com|jiosaavn\.com|music\.yandex\.[a-z]+|bandcamp\.com)$/i;

export async function resolveSong(raw: string): Promise<Song> {
  const url = firstUrl(raw);
  if (!url) throw new Error('lien_introuvable');
  let host = '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') throw new Error();
    host = u.hostname;
  } catch {
    throw new Error('lien_introuvable');
  }
  if (!MUSIC_HOSTS.test(host)) throw new Error('pas_un_lien_musique');
  let service = serviceOf(url);

  // Apple Music : l'API iTunes donne titre, artiste et pochette.
  if (service === 'apple') {
    try {
      const u = new URL(url);
      const id = u.searchParams.get('i') ?? u.pathname.match(/\/song\/[^/]*\/(\d+)/)?.[1];
      const country = u.pathname.split('/')[1] ?? 'us';
      if (id) {
        const j = await getJson(`https://itunes.apple.com/lookup?id=${id}&country=${country}`);
        const t = j?.results?.[0];
        if (t?.trackName) {
          return {
            url,
            service,
            title: t.trackName,
            artist: t.artistName ?? '',
            art: t.artworkUrl100 ? String(t.artworkUrl100).replace('100x100', '600x600') : null,
          };
        }
      }
    } catch {
      // on retombe sur la page
    }
  }

  // YouTube / YouTube Music : oEmbed public.
  if (service === 'youtube') {
    try {
      const plain = url.replace('music.youtube.com', 'www.youtube.com');
      const j = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(plain)}`);
      if (j?.title) {
        const author = String(j.author_name ?? '').replace(/ - Topic$/, '');
        // « Artiste - Titre (Official Video) » → on nettoie un peu.
        let title = String(j.title);
        const dash = title.match(/^(.+?)\s+[-–]\s+(.+)$/);
        let artist = author;
        const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/vevo$/, '');
        const a = norm(author);
        const d = dash ? norm(dash[1]) : '';
        if (dash && (!a || d.includes(a) || a.includes(d) || /vevo$/i.test(author))) {
          artist = dash[1];
          title = dash[2];
        }
        title = title.replace(/\s*[([](official|clip|lyrics?|audio|video|vid[ée]o|4k|hd|remaster)[^)\]]*[)\]]/gi, '').trim();
        return { url, service, title, artist, art: j.thumbnail_url ?? null };
      }
    } catch {
      // on retombe sur la page
    }
  }

  // Le reste (Spotify, Deezer, liens courts…) : balises og: de la page.
  const { finalUrl, tags } = await og(url);
  try {
    if (!MUSIC_HOSTS.test(new URL(finalUrl).hostname)) throw new Error();
  } catch {
    throw new Error('pas_un_lien_musique');
  }
  service = service === 'other' ? serviceOf(finalUrl) : service;

  if (service === 'deezer') {
    const id = finalUrl.match(/deezer\.com\/(?:[a-z]{2}\/)?track\/(\d+)/i)?.[1];
    if (id) {
      try {
        const t = await getJson(`https://api.deezer.com/track/${id}`);
        if (t?.title) {
          return {
            url: finalUrl,
            service,
            title: t.title,
            artist: t.artist?.name ?? '',
            art: t.album?.cover_big ?? t.album?.cover_medium ?? null,
          };
        }
      } catch {
        // balises og: ci-dessous
      }
    }
  }

  const title = tags['og:title'] ?? tags['twitter:title'] ?? '';
  const desc = tags['og:description'] ?? '';
  let artist = tags['music:musician_description'] ?? '';
  if (!artist && service === 'spotify') {
    // « Artiste · Album · Song · 1987 »
    const first = desc.split('·')[0]?.trim() ?? '';
    if (first && !/^(song|chanson|titre|album|playlist|podcast)$/i.test(first)) artist = first;
  }
  if (!artist && service === 'deezer') artist = desc.split(/[-–]/)[0]?.trim() ?? '';
  if (!title) throw new Error('morceau_introuvable');
  return {
    url: finalUrl,
    service,
    title: title.replace(/\s*[|–-]\s*(Spotify|Deezer|Apple Music|YouTube)$/i, '').trim(),
    artist,
    art: tags['og:image'] ?? tags['twitter:image'] ?? null,
  };
}
