// =====================================================================
// Edge Function : widget-feed
// =====================================================================
// Les widgets iOS vont chercher EUX-MÊMES les dernières photos « widget »
// et le dessin partagé, sans attendre que l'app soit ouverte.
//
//   POST { action: 'token' }  (avec la session de l'utilisateur)
//        → { token } : clé personnelle rangée dans l'App Group du téléphone.
//   GET  ?t=<token>&since=<ISO début de journée locale>
//        → { partnerName, today, photos: [{ path, url, caption }], drawing, music }
//   POST { action: 'share', url, note?, t? }  (« Envoyer à Fil »)
//        → enregistre le morceau partagé (lien Spotify, Apple Music, Deezer,
//          YouTube…) et prévient ta moitié. Avec la session de l'app, ou avec
//          la clé `t` depuis l'extension de partage iOS (qui n'a pas de session).
//
// La clé est une signature HMAC (secret = clé service role, qui ne quitte
// jamais le serveur) : elle n'ouvre que la lecture de ces contenus et
// l'envoi d'un morceau à ta moitié.
// Déployée sans vérification JWT : le widget n'a pas de session Supabase.
// =====================================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { resolveSong } from '../_shared/songs.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY);

async function sign(userId: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SERVICE_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`widget:${userId}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Comparaison à temps constant. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function verify(t: string): Promise<string | null> {
  const [userId, sig] = t.split('.');
  if (!userId || !sig || !/^[0-9a-f-]{36}$/i.test(userId)) return null;
  return same(sig, await sign(userId)) ? userId : null;
}

function songPayload(s: {
  url: string; title: string | null; artist: string | null; art_url: string | null;
  note: string | null; created_at: string;
}) {
  return {
    connected: true,
    playing: false,
    title: s.title ?? '',
    artist: s.artist ?? '',
    art: s.art_url ?? '',
    url: s.url,
    note: s.note ?? '',
    at: s.created_at,
  };
}

async function share(userId: string, link: string, note: string) {
  const { data: me } = await admin
    .from('profiles')
    .select('id, couple_id, display_name')
    .eq('id', userId)
    .maybeSingle();
  if (!me?.couple_id) return json({ error: 'pas_de_couple' }, 400);

  let song;
  try {
    song = await resolveSong(link);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 422);
  }

  const { data: row, error } = await admin
    .from('shared_songs')
    .insert({
      couple_id: me.couple_id,
      author_id: me.id,
      url: song.url,
      title: song.title,
      artist: song.artist,
      art_url: song.art,
      service: song.service,
      note: note || null,
    })
    .select('url, title, artist, art_url, note, created_at')
    .single();
  if (error) return json({ error: error.message }, 500);

  // Notification à ta moitié : son widget musique se met à jour tout seul.
  const { data: partner } = await admin
    .from('profiles')
    .select('push_token')
    .eq('couple_id', me.couple_id)
    .neq('id', me.id)
    .maybeSingle();
  if (partner?.push_token) {
    const from = me.display_name ?? '';
    const line = song.artist ? `${song.title} · ${song.artist}` : song.title;
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: partner.push_token,
        title: `🎧 ${from}`,
        body: note ? `${line}\n« ${note} »` : line,
        sound: 'default',
        mutableContent: true,
        data: { type: 'song', url: song.url, from_name: from },
      }),
    }).catch(() => {});
  }

  return json({ ok: true, song: songPayload(row) });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      // Qui parle : la session de l'app, ou la clé du widget (extension).
      let me: string | null = null;
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      if (typeof body?.t === 'string' && body.t.includes('.')) {
        me = await verify(body.t);
      } else if (jwt) {
        const { data } = await admin.auth.getUser(jwt);
        me = data?.user?.id ?? null;
      }
      if (!me) return json({ error: 'non connecté' }, 401);

      // 1) L'app demande sa clé de widget.
      if (body?.action !== 'share') return json({ token: `${me}.${await sign(me)}` });

      // 1 bis) « Envoyer à Fil » : un morceau pour ta moitié.
      return await share(me, String(body.url ?? ''), String(body.note ?? '').slice(0, 200));
    }

    // 2) Le widget lit son contenu.
    const url = new URL(req.url);
    const userId = await verify(url.searchParams.get('t') ?? '');
    if (!userId) return json({ error: 'clé invalide' }, 401);

    const { data: me } = await admin
      .from('profiles')
      .select('id, couple_id')
      .eq('id', userId)
      .maybeSingle();
    if (!me?.couple_id) return json({ photos: [], drawing: '[]', today: false });

    const { data: partner } = await admin
      .from('profiles')
      .select('id, display_name')
      .eq('couple_id', me.couple_id)
      .neq('id', userId)
      .maybeSingle();

    // Photos envoyées POUR ce widget par ta moitié : celles d'aujourd'hui,
    // sinon la dernière reçue.
    const sinceRaw = url.searchParams.get('since');
    const since = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? sinceRaw : null;
    let photos: { storage_path: string; caption: string | null; created_at: string }[] = [];
    let today = false;
    if (partner?.id) {
      const { data: recent } = await admin
        .from('photos')
        .select('storage_path, caption, created_at')
        .eq('couple_id', me.couple_id)
        .eq('author_id', partner.id)
        .eq('challenge', 'widget')
        .order('created_at', { ascending: false })
        .limit(6);
      const all = recent ?? [];
      const todays = since
        ? all.filter((p) => Date.parse(p.created_at) >= Date.parse(since))
        : [];
      today = todays.length > 0;
      // Du plus ancien au plus récent.
      photos = (today ? todays : all.slice(0, 1)).reverse();
    }
    let signed: { path: string | null; signedUrl: string }[] = [];
    if (photos.length > 0) {
      const { data } = await admin.storage
        .from('photos')
        .createSignedUrls(photos.map((p) => p.storage_path), 60 * 10);
      signed = (data ?? []) as typeof signed;
    }

    // Dessin libre partagé (traits compacts, coordonnées 0..1).
    const { data: strokes } = await admin
      .from('drawing_strokes')
      .select('color, width, points')
      .eq('couple_id', me.couple_id)
      .eq('board', 'free')
      .order('created_at', { ascending: true })
      .limit(400);
    const r = (n: number) => Math.round(n * 1000) / 1000;
    const drawing = JSON.stringify(
      (strokes ?? []).map((s: any) => ({
        c: s.color,
        w: s.width ?? 4,
        p: (s.points ?? []).map((pt: number[]) => [r(pt[0]), r(pt[1])]),
      })),
    );

    // Dernier morceau que ta moitié t'a envoyé (widget musique).
    let music: unknown = null;
    if (partner?.id) {
      const { data: song } = await admin
        .from('shared_songs')
        .select('url, title, artist, art_url, note, created_at')
        .eq('couple_id', me.couple_id)
        .eq('author_id', partner.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      music = song ? songPayload(song) : { connected: false };
    }

    return json({
      music,
      partnerName: partner?.display_name ?? '',
      today,
      photos: photos.map((p, i) => ({
        path: p.storage_path,
        url: signed[i]?.signedUrl ?? null,
        caption: p.caption ?? '',
      })),
      drawing,
    });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
