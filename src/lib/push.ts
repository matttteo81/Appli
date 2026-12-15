import { supabase } from './supabase';

/**
 * Envoie une notification push à ta moitié (si elle a autorisé les notifs).
 * Silencieux en cas d'échec : l'action principale (message, photo…) a déjà
 * réussi, la notif n'est qu'un bonus.
 */
export async function pushToPartner(
  toId: string | null | undefined,
  title: string,
  body: string,
  type = 'content',
  /** Données en plus (ex. photo et valeurs à pousser dans les widgets iOS). */
  extra?: Record<string, unknown>,
): Promise<{ error: string | null }> {
  if (!toId) return { error: 'no-partner' as string | null };
  try {
    const { error } = await supabase.functions.invoke('send-push', {
      body: { to_id: toId, title, body, data: { ...extra, type } },
    });
    return { error: error ? String(error.message ?? error) : null };
  } catch (e) {
    // on ignore : pas de notif, mais le contenu est bien enregistré.
    return { error: String(e) };
  }
}
