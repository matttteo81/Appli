// =====================================================================
// Edge Function : send-push
// =====================================================================
// Envoie une notification push générique à ta moitié via l'API Expo Push.
// Utilisée pour prévenir d'un nouveau message, d'une photo, d'un petit mot…
//
// Déploiement (depuis ton ordinateur, une seule fois) :
//   supabase functions deploy send-push
//
// Entrée attendue (JSON) :
//   { to_id: string, title?: string, body?: string, data?: object }
//
// Elle lit le jeton push du destinataire avec la clé "service role"
// (disponible dans l'environnement des Edge Functions).
// =====================================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { to_id, title, body, data, claim_token } = await req.json();

    // « Ce téléphone est à moi » : un jeton push n'appartient qu'à UN compte.
    // Quand on change de compte sur un même téléphone, on retire le jeton des
    // autres profils — sinon on reçoit les notifications de ses propres envois.
    if (claim_token) {
      const adminClaim = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      );
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: caller } = await adminClaim.auth.getUser(jwt);
      const me = caller?.user?.id;
      if (!me) {
        return new Response(JSON.stringify({ error: 'non connecté' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      await adminClaim
        .from('profiles')
        .update({ push_token: null })
        .eq('push_token', claim_token)
        .neq('id', me);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!to_id) {
      return new Response(JSON.stringify({ error: 'to_id manquant' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Seule sa moitié peut recevoir : on vérifie la session, puis le couple.
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await admin.auth.getUser(jwt);
    const me = caller?.user?.id;
    const refuse = (status: number, error: string) =>
      new Response(JSON.stringify({ ok: false, error }), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    if (!me) return refuse(401, 'non connecté');
    const { data: mine } = await admin.from('profiles').select('couple_id').eq('id', me).maybeSingle();

    const { data: recipient, error } = await admin
      .from('profiles')
      .select('push_token, couple_id')
      .eq('id', to_id)
      .maybeSingle();

    if (error) throw error;
    if (!mine?.couple_id || recipient?.couple_id !== mine.couple_id) return refuse(403, 'pas ta moitié');
    if (!recipient?.push_token) {
      return new Response(
        JSON.stringify({ ok: false, reason: 'no_push_token' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipient.push_token,
        title: title ?? 'Fil 💛',
        body: body ?? '',
        sound: 'default',
        priority: 'high',
        // Réveille l'extension de notification iOS (widgets en direct).
        mutableContent: true,
        data: data ?? {},
      }),
    });

    const pushJson = await pushRes.json();
    const failed = pushJson?.data?.status === 'error' || !!pushJson?.errors;
    if (failed) console.error('[send-push] Expo a refusé :', JSON.stringify(pushJson));
    return new Response(JSON.stringify({ ok: !failed, expo: pushJson }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
