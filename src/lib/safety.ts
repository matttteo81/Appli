import { supabase } from './supabase';

/** Motifs de signalement — la drague en tête (positionnement Wingo). */
export const REPORT_REASONS: { key: string; label: string }[] = [
  { key: 'dating', label: '💔 Drague / avances non désirées' },
  { key: 'harassment', label: '😡 Harcèlement / insultes' },
  { key: 'inappropriate', label: '🔞 Contenu inapproprié' },
  { key: 'spam', label: '📢 Spam / publicité' },
  { key: 'fake', label: '🎭 Faux profil / arnaque' },
  { key: 'other', label: '… Autre' },
];

/** Signale un utilisateur (confidentiel : l'auteur ne peut pas relire). */
export async function reportUser(
  meId: string,
  reportedId: string,
  reason: string,
  details?: string,
): Promise<void> {
  const { error } = await supabase.from('reports').insert({
    reporter_id: meId,
    reported_id: reportedId,
    reason,
    details: details ?? null,
  });
  if (error) throw error;
}

/** Bloque un utilisateur : il disparaît de la découverte (dans les deux sens). */
export async function blockUser(meId: string, blockedId: string): Promise<void> {
  const { error } = await supabase
    .from('blocks')
    .insert({ blocker_id: meId, blocked_id: blockedId });
  if (error && !String(error.message).includes('duplicate')) throw error;
}

export async function unblockUser(meId: string, blockedId: string): Promise<void> {
  await supabase
    .from('blocks')
    .delete()
    .eq('blocker_id', meId)
    .eq('blocked_id', blockedId);
}

/** Liste des identifiants que j'ai bloqués (pour filtrer côté client). */
export async function fetchBlockedIds(meId: string): Promise<string[]> {
  const { data } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', meId);
  return (data ?? []).map((b) => b.blocked_id);
}
