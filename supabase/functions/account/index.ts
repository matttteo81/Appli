// =====================================================================
// Edge Function : account
// =====================================================================
//   POST { action: 'leave' }   quitter le couple (ce qu'on a partagé reste
//                              chez l'autre ; si on était seul, tout est effacé)
//   POST { action: 'delete' }  supprimer le compte, ses contenus ET ses fichiers
//
// La base fait le tri (fonction SQL _fil_leave, batch 33) et renvoie les
// fichiers à retirer du stockage. On n'agit que sur le compte connecté.
// =====================================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function removeAll(bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) console.error(`[account] fichiers non supprimés (${bucket}) :`, error.message);
  }
}

/** Tous les fichiers d'un dossier, sous-dossiers compris. */
async function listAll(bucket: string, dir: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.storage.from(bucket).list(dir, { limit: 100, offset });
    if (error) {
      console.error(`[account] liste impossible (${bucket}) :`, error.message);
      return out;
    }
    for (const f of data ?? []) {
      // Un dossier n'a pas d'identifiant.
      if (f.id) out.push(`${dir}/${f.name}`);
      else out.push(...(await listAll(bucket, `${dir}/${f.name}`)));
    }
    if ((data?.length ?? 0) < 100) return out;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await admin.auth.getUser(jwt);
    const me = caller?.user?.id;
    if (!me) return json({ error: 'non connecté' }, 401);

    const { action } = await req.json();
    if (action !== 'leave' && action !== 'delete') return json({ error: 'action inconnue' }, 400);

    const { data, error } = await admin.rpc('_fil_leave', { p_user: me, p_erase: action === 'delete' });
    if (error) throw error;
    const left = data as { couple_id: string | null; last: boolean; files: string[]; media: string[] };

    // Un chemin vient d'une ligne écrite par l'utilisateur : on ne supprime
    // que dans le dossier de SON couple.
    const folder = left.couple_id ? `${left.couple_id}/` : null;
    const safe = (p: string) => !!folder && p.startsWith(folder) && !p.includes('..');

    if (left.couple_id && left.last) {
      for (const bucket of ['photos', 'voice', 'gifs']) {
        await removeAll(bucket, await listAll(bucket, left.couple_id));
      }
    } else {
      await removeAll('photos', left.files.filter(safe));
      for (const bucket of ['voice', 'gifs']) {
        const mark = `/${bucket}/`;
        const paths = left.media
          .filter((u) => u.includes('/storage/v1/object/') && u.includes(mark))
          .map((u) => decodeURIComponent(u.split(mark)[1].split('?')[0]))
          .filter(safe);
        await removeAll(bucket, paths);
      }
    }

    if (action === 'delete') {
      const { error: delErr } = await admin.auth.admin.deleteUser(me);
      if (delErr) throw delErr;
    }
    return json({ ok: true });
  } catch (e) {
    console.error('[account]', e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
