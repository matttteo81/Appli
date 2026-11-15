import { Platform } from 'react-native';

/**
 * Pont app → widgets iOS.
 * On écrit quelques valeurs dans l'« App Group » partagé, puis on demande à
 * iOS de rafraîchir les widgets.
 *
 * IMPORTANT : rien de natif ne s'exécute au chargement du module. Tout est
 * chargé à la demande et protégé (try/catch). Si le module widget n'est pas
 * présent dans le build, c'est un simple no-op — aucun risque de plantage.
 */
const APP_GROUP = 'group.com.matteo81.fil.widgets';

export type WidgetData = {
  // Compte à rebours (prochain à venir) + jours ensemble + série.
  reunionDate?: string | null;
  reunionLabel?: string | null;
  togetherSince?: string | null;
  streak?: number | null;
  // Partenaire : heure/météo/localisation + humeur.
  partnerName?: string | null;
  partnerCity?: string | null;
  partnerTimezone?: string | null;
  partnerWeatherEmoji?: string | null;
  partnerTemp?: string | null;
  partnerWeatherLabel?: string | null;
  partnerMoodEmoji?: string | null;
  partnerMoodLabel?: string | null;
  // Distance entre vous deux (km) + ton prénom (pastilles du widget).
  distanceKm?: number | null;
  myName?: string | null;
};

export function syncWidgets(data: WidgetData) {
  if (Platform.OS !== 'ios') return;
  try {
    // Chargé seulement ici (pas au démarrage) et protégé.
    const { ExtensionStorage } = require('@bacons/apple-targets');
    const storage = new ExtensionStorage(APP_GROUP);
    const s = (k: string, v?: string | null) => storage.set(k, v ?? '');

    s('reunion_date', data.reunionDate);
    s('reunion_label', data.reunionLabel ?? 'Retrouvailles');
    s('together_since', data.togetherSince);
    storage.set('streak', typeof data.streak === 'number' ? data.streak : 0);

    s('partner_name', data.partnerName);
    s('partner_city', data.partnerCity);
    s('partner_timezone', data.partnerTimezone);
    s('partner_weather_emoji', data.partnerWeatherEmoji);
    s('partner_temp', data.partnerTemp);
    s('partner_weather_label', data.partnerWeatherLabel);
    s('partner_mood_emoji', data.partnerMoodEmoji);
    s('partner_mood_label', data.partnerMoodLabel);
    s('distance_km', typeof data.distanceKm === 'number' ? String(data.distanceKm) : '');
    s('my_name', data.myName);

    ExtensionStorage.reloadWidget();
  } catch {
    // Pas de widget dans ce build : on ignore silencieusement.
  }
}

/**
 * Widgets « média » (asynchrones) : dernière photo partagée (vignette) et
 * dessin libre partagé (traits vectoriels, dessinés nativement par le widget).
 * Tout est protégé : en cas d'échec, le widget affiche juste un état vide.
 */
export async function syncMediaWidgets(
  coupleId?: string | null,
  /** Photo choisie par ta moitié pour TON widget (profiles.widget_photo_path). */
  pinnedPath?: string | null,
  /** Toi + le prénom de ta moitié : légende de la dernière photo, dernier « tu me manques ». */
  me?: { id: string; partnerName?: string | null } | null,
) {
  if (Platform.OS !== 'ios' || !coupleId) return;
  let storage: any;
  try {
    const { ExtensionStorage } = require('@bacons/apple-targets');
    storage = new ExtensionStorage(APP_GROUP);
  } catch {
    return; // pas de widget dans ce build
  }
  const { supabase } = require('./supabase');

  // 0) Photo choisie par ta moitié : si elle existe, le widget « Photos »
  //    l'affiche à la place du défilement. Chaîne vide = pas de photo choisie.
  try {
    if (pinnedPath) {
      // On ne retraite l'image que si le choix a changé.
      if (storage.get?.('pinned_photo_path') !== pinnedPath) {
        const { data: signed } = await supabase.storage
          .from('photos')
          .createSignedUrl(pinnedPath, 60 * 60);
        if (signed?.signedUrl) {
          const ImageManipulator = require('expo-image-manipulator');
          const out = await ImageManipulator.manipulateAsync(
            signed.signedUrl,
            [{ resize: { width: 700 } }],
            { compress: 0.6, base64: true, format: ImageManipulator.SaveFormat.JPEG },
          );
          if (out?.base64) {
            storage.set('pinned_photo_b64', out.base64);
            storage.set('pinned_photo_path', pinnedPath);
          }
        }
      }
    } else {
      storage.set('pinned_photo_b64', '');
      storage.set('pinned_photo_path', '');
    }
  } catch {
    // on garde l'ancienne photo choisie
  }

  // 1) Dernières photos → vignettes base64 (le widget les fait défiler)
  try {
    const { data: phs } = await supabase
      .from('photos')
      .select('storage_path, caption, author_id')
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false })
      .limit(6);
    const rows = (phs ?? []).filter((p: any) => p.storage_path);
    const paths = rows.map((p: any) => p.storage_path);
    if (paths.length > 0) {
      const { data: signed } = await supabase.storage.from('photos').createSignedUrls(paths, 60 * 60);
      const ImageManipulator = require('expo-image-manipulator');
      let count = 0;
      for (let i = 0; i < (signed?.length ?? 0); i++) {
        const url = signed[i]?.signedUrl;
        if (!url) continue;
        try {
          const out = await ImageManipulator.manipulateAsync(
            url,
            [{ resize: { width: 500 } }],
            { compress: 0.5, base64: true, format: ImageManipulator.SaveFormat.JPEG },
          );
          if (out?.base64) {
            storage.set('photo_b64_' + count, out.base64);
            if (count === 0) storage.set('photo_b64', out.base64); // compat
            // Widget « Dernière photo » : la plus récente, avec qui et légende.
            // (À la réception d'une notification, c'est l'extension qui l'écrit.)
            if (i === 0) {
              storage.set('live_photo_b64', out.base64);
              storage.set('live_photo_caption', rows[0]?.caption ?? '');
              storage.set(
                'live_photo_from',
                me ? (rows[0]?.author_id === me.id ? 'Toi' : me.partnerName ?? '') : '',
              );
            }
            count++;
          }
        } catch {
          // on saute cette photo
        }
      }
      storage.set('photo_count', count);
    }
  } catch {
    // on garde les anciennes vignettes
  }

  // 1 bis) Dernière attention reçue (« tu me manques ») pour son widget.
  try {
    if (me?.id) {
      const { data: last } = await supabase
        .from('nudges')
        .select('message, audio_url, created_at')
        .eq('to_id', me.id)
        .order('created_at', { ascending: false })
        .limit(1);
      const n = last?.[0];
      if (n) {
        storage.set('nudge_message', n.message || (n.audio_url ? '🎙️ Message vocal' : 'Tu me manques'));
        storage.set('nudge_from', me.partnerName ?? '');
        storage.set('nudge_at', String(Math.floor(new Date(n.created_at).getTime() / 1000)));
      }
    }
  } catch {
    // on garde l'ancienne
  }

  // 2) Dessin libre → JSON compact de traits (dessinés par le widget)
  try {
    const { data: strokes } = await supabase
      .from('drawing_strokes')
      .select('color,width,points')
      .eq('couple_id', coupleId)
      .eq('board', 'free')
      .order('created_at', { ascending: true })
      .limit(300);
    const r = (n: number) => Math.round(n * 1000) / 1000; // 3 décimales
    const compact = (strokes ?? []).map((s: any) => ({
      c: s.color,
      w: s.width,
      p: (s.points ?? []).map((pt: number[]) => [r(pt[0]), r(pt[1])]),
    }));
    storage.set('drawing_json', JSON.stringify(compact));
  } catch {
    // on garde l'ancien dessin
  }

  try {
    const { ExtensionStorage } = require('@bacons/apple-targets');
    ExtensionStorage.reloadWidget();
  } catch {}
}
