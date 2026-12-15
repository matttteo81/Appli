// =====================================================================
// Edge Function : send-nudge
// =====================================================================
// Envoie une vraie notification push au partenaire via l'API Expo Push.
// Appelée par l'appli après avoir enregistré un "nudge" en base.
//
// Déploiement (depuis ton ordinateur, une seule fois) :
//   supabase functions deploy send-nudge
//
// Elle utilise la clé "service role" (déjà disponible dans l'environnement
// des Edge Functions) pour lire le jeton push du partenaire en toute sécurité.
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
    const { to_id, from_name, message, audio_url } = await req.json();
    if (!to_id) {
      return new Response(JSON.stringify({ error: 'to_id manquant' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Client admin (service role) pour lire le jeton push du destinataire.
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
      .select('push_token, display_name, couple_id')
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

    const title = from_name ? `${from_name} pense à toi 💛` : 'Tu me manques 💛';
    const body = audio_url
      ? '🎙️ t’a envoyé un message vocal'
      : message && message.length > 0
        ? message
        : 'Tu me manques.';

    // Envoi via l'API Expo Push.
    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: recipient.push_token,
        title,
        body,
        sound: 'default',
        priority: 'high',
        // Réveille l'extension de notification iOS (widget « Tu me manques »).
        mutableContent: true,
        // Ces données servent à afficher le popup plein écran à l'ouverture.
        data: {
          type: 'nudge',
          message: message && message.length > 0 ? message : 'Tu me manques',
          from_name: from_name ?? '',
          audio_url: audio_url ?? '',
          widget: {
            nudge_message: audio_url ? '🎙️ Message vocal' : body,
            nudge_from: from_name ?? '',
            nudge_at: String(Math.floor(Date.now() / 1000)),
          },
        },
      }),
    });

    const pushJson = await pushRes.json();

    const failed = pushJson?.data?.status === 'error' || !!pushJson?.errors;
    if (failed) console.error('[send-nudge] Expo a refusé :', JSON.stringify(pushJson));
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
