import { AppState } from 'react-native';
import type { RealtimeChannel, RealtimeChannelOptions } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Fermetures en cours, par nom de canal. Tant qu'un canal se ferme,
 * `supabase.channel(nom)` rend l'ancien (déjà mort) : il faut donc attendre.
 */
const closing = new Map<string, Promise<unknown>>();

function drop(topic: string, ch: RealtimeChannel) {
  const done: Promise<unknown> = supabase
    .removeChannel(ch)
    .catch(() => {})
    .finally(() => {
      if (closing.get(topic) === done) closing.delete(topic);
    });
  closing.set(topic, done);
}

/**
 * Un canal en direct partagé à deux (même nom sur les deux téléphones), qui
 * se rouvre tout seul s'il est coupé par le serveur ou par une mise en veille.
 */
export function openLive(
  topic: string,
  opts: RealtimeChannelOptions,
  setup: (ch: RealtimeChannel) => void,
  onReady: (ch: RealtimeChannel) => void,
) {
  let ch: RealtimeChannel | null = null;
  let disposed = false;
  let opening = false;
  let tries = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;

  const open = async () => {
    if (disposed || opening) return;
    opening = true;
    if (retry) clearTimeout(retry);
    retry = null;
    if (ch) drop(topic, ch);
    ch = null;
    await closing.get(topic);
    opening = false;
    if (disposed) return;
    const mine = supabase.channel(topic, opts);
    ch = mine;
    setup(mine);
    mine.subscribe((status) => {
      if (disposed || ch !== mine) return;
      if (status === 'SUBSCRIBED') {
        tries = 0;
        onReady(mine);
      } else if (!retry) {
        // Coupé : nouvel essai, de plus en plus espacé (2 s → 30 s).
        retry = setTimeout(() => {
          retry = null;
          if (mine.state !== 'joined') open();
        }, Math.min(30000, 2000 * 2 ** tries++));
      }
    });
  };
  open();

  const app = AppState.addEventListener('change', (s) => {
    if (s !== 'active' || disposed) return;
    if (ch && ch.state !== 'joined' && ch.state !== 'joining') {
      tries = 0;
      open();
    }
  });

  return {
    /** Envoie un message à l'autre ; ignoré si le canal n'est pas ouvert. */
    send(event: string, payload: Record<string, unknown>) {
      if (!ch || ch.state !== 'joined') return;
      ch.send({ type: 'broadcast', event, payload }).catch(() => {});
    },
    close() {
      disposed = true;
      if (retry) clearTimeout(retry);
      app.remove();
      if (ch) drop(topic, ch);
      ch = null;
    },
  };
}
