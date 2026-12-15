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
/** Nombre maximum de photos « widget » gardées pour le défilement du jour. */
const WIDGET_PHOTOS_MAX = 6;

/** Jour local au format AAAA-MM-JJ (le même que côté widget). */
/** Traduction chargée à la demande (comme le reste de ce module). */
function tr(key: string): string {
  try {
    return require('../i18n').t(key);
  } catch {
    return key;
  }
}

function localDay(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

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

/** Langue de l'app → widgets et extension de partage (même langue partout). */
export function syncLanguageToWidgets() {
  if (Platform.OS !== 'ios') return;
  try {
    const { ExtensionStorage } = require('@bacons/apple-targets');
    const { lang } = require('../i18n');
    new ExtensionStorage(APP_GROUP).set('lang', String(lang()).split('-')[0]);
    ExtensionStorage.reloadWidget();
  } catch {
    // pas de widget dans ce build
  }
}

export function syncWidgets(data: WidgetData) {
  if (Platform.OS !== 'ios') return;
  try {
    // Chargé seulement ici (pas au démarrage) et protégé.
    const { ExtensionStorage } = require('@bacons/apple-targets');
    const storage = new ExtensionStorage(APP_GROUP);
    const s = (k: string, v?: string | null) => storage.set(k, v ?? '');

    s('reunion_date', data.reunionDate);
    s('reunion_label', data.reunionLabel ?? tr('root.widgetReunion'));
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
    try {
      s('lang', String(require('../i18n').lang()).split('-')[0]);
    } catch {
      // langue du téléphone
    }

    ExtensionStorage.reloadWidget();
  } catch {
    // Pas de widget dans ce build : on ignore silencieusement.
  }
}

/** Contenus du couple rangés sur le téléphone pour les widgets et le partage. */
const CLEARED = [
  'photo_b64', 'pinned_photo_b64', 'pinned_photo_path', 'drawing_json',
  'nudge_message', 'nudge_from', 'nudge_at',
  'wp_paths', 'wp_from', 'wp_day', 'feed_token',
  ...Array.from({ length: WIDGET_PHOTOS_MAX }, (_, i) => [`photo_b64_${i}`, `wp_b64_${i}`, `wp_caption_${i}`]).flat(),
];

/** Plus de couple (départ, compte supprimé) : on vide les widgets. */
export function clearWidgets() {
  if (Platform.OS !== 'ios') return;
  syncWidgets({ reunionLabel: '' });
  try {
    const { ExtensionStorage } = require('@bacons/apple-targets');
    const storage = new ExtensionStorage(APP_GROUP);
    for (const k of ['photo_count', 'wp_count', 'wp_total']) storage.set(k, 0);
    for (const k of CLEARED) storage.set(k, '');
    ExtensionStorage.reloadWidget();
  } catch {
    // pas de widget dans ce build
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

  // Clé personnelle du widget : il va chercher lui-même photos et dessin
  // (voir la fonction serveur widget-feed), même quand l'app est fermée.
  try {
    if (!storage.get?.('feed_token')) {
      const { data } = await supabase.functions.invoke('widget-feed', { body: { action: 'token' } });
      if (data?.token) {
        storage.set('feed_token', data.token);
        storage.set('feed_url', `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/widget-feed`);
      }
    }
  } catch {
    // sans clé, les widgets se mettent à jour à l'ouverture de l'app
  }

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
      // Les photos « pour le widget » ont leur propre widget (voir 1 ter).
      .or('challenge.is.null,challenge.neq.widget')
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
        storage.set('nudge_message', n.message || (n.audio_url ? tr('root.widgetVoiceMessage') : tr('root.missYou')));
        storage.set('nudge_from', me.partnerName ?? '');
        storage.set('nudge_at', String(Math.floor(new Date(n.created_at).getTime() / 1000)));
      }
    }
  } catch {
    // on garde l'ancienne
  }

  // 1 ter) Widget « Photo du jour » : les photos que ta moitié t'a envoyées
  //        POUR ton widget aujourd'hui (elles défilent, avec leur nombre).
  //        Aucune aujourd'hui → on garde la dernière reçue.
  try {
    if (me?.id) {
      const { data: wps } = await supabase
        .from('photos')
        .select('storage_path, caption, created_at')
        .eq('couple_id', coupleId)
        .eq('challenge', 'widget')
        .neq('author_id', me.id)
        .order('created_at', { ascending: false })
        .limit(WIDGET_PHOTOS_MAX);
      const all = (wps ?? []).filter((p: any) => p.storage_path);
      const today = localDay(new Date());
      const todays = all.filter((p: any) => localDay(new Date(p.created_at)) === today);
      // Du plus ancien au plus récent (le widget commence par la plus récente).
      const shown = (todays.length > 0 ? todays : all.slice(0, 1)).reverse();
      const signature = shown.map((p: any) => p.storage_path).join('|');
      if (shown.length === 0) {
        storage.set('wp_count', 0);
        storage.set('wp_paths', '');
      } else if (storage.get?.('wp_paths') !== signature) {
        const { data: signed } = await supabase.storage
          .from('photos')
          .createSignedUrls(shown.map((p: any) => p.storage_path), 60 * 60);
        const ImageManipulator = require('expo-image-manipulator');
        let n = 0;
        for (let i = 0; i < shown.length; i++) {
          const url = signed?.[i]?.signedUrl;
          if (!url) continue;
          try {
            const out = await ImageManipulator.manipulateAsync(
              url,
              [{ resize: { width: 600 } }],
              { compress: 0.55, base64: true, format: ImageManipulator.SaveFormat.JPEG },
            );
            if (out?.base64) {
              storage.set('wp_b64_' + n, out.base64);
              storage.set('wp_caption_' + n, shown[i].caption ?? '');
              n++;
            }
          } catch {}
        }
        storage.set('wp_count', n);
        storage.set('wp_total', todays.length > 0 ? n : 0);
        storage.set('wp_day', localDay(new Date(shown[shown.length - 1].created_at)));
        storage.set('wp_from', me.partnerName ?? '');
        storage.set('wp_paths', signature);
      }
    }
  } catch {
    // on garde les anciennes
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
