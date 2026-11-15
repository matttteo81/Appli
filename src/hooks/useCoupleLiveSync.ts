import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../store/auth';
import type { Couple, Profile } from '../types/db';

/** Champs « de présence » : ils changent toutes les minutes, on les ignore. */
const NOISE = new Set(['last_active', 'updated_at']);

function meaningfulChange(a: Record<string, unknown> | null, b: Record<string, unknown>) {
  if (!a) return true;
  for (const k of Object.keys(b)) {
    if (NOISE.has(k)) continue;
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return true;
  }
  return false;
}

/**
 * Garde le profil de ta moitié, le tien et le couple à jour EN DIRECT.
 *
 * Sans ça, l'humeur, la ville, la photo de profil, la photo du widget ou la
 * date « ensemble depuis » de l'autre ne se mettaient à jour qu'à la
 * réouverture de l'app. Ici, toute modification arrive par Realtime et met le
 * store à jour aussitôt ; on rafraîchit aussi au retour au premier plan.
 */
export function useCoupleLiveSync() {
  const coupleId = useAuth((s) => s.couple?.id);
  const myId = useAuth((s) => s.profile?.id);

  useEffect(() => {
    if (!coupleId || !myId) return;
    const ch = supabase
      .channel(`live-${coupleId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `couple_id=eq.${coupleId}` },
        (payload) => {
          const row = payload.new as Profile;
          if (!row?.id) return;
          const st = useAuth.getState();
          if (row.id === myId) {
            if (meaningfulChange(st.profile as any, row as any)) useAuth.setState({ profile: row });
          } else if (meaningfulChange(st.partner as any, row as any)) {
            useAuth.setState({ partner: row });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'couples', filter: `id=eq.${coupleId}` },
        (payload) => {
          const row = payload.new as Couple;
          if (row?.id) useAuth.setState({ couple: row });
        },
      )
      .subscribe((status) => {
        // (Re)connexion du temps réel : on rattrape ce qui a pu être manqué.
        if (status === 'SUBSCRIBED') useAuth.getState().refresh().catch(() => {});
      });

    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') useAuth.getState().refresh().catch(() => {});
    });
    return () => {
      sub.remove();
      supabase.removeChannel(ch);
    };
  }, [coupleId, myId]);
}
