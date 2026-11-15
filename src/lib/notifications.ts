import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { toast } from '../store/toast';

/** Écran affiché en ce moment (tenu à jour par la navigation). */
let currentScreen = '';
export function setCurrentScreen(path: string) {
  currentScreen = path;
}

/**
 * Notification reçue quand l'app est OUVERTE : pas de bannière système (elle
 * ne sert que quand on n'est pas dans Fil). À la place, un petit message
 * discret dans l'app — sauf si on est déjà sur la conversation, ou pour un
 * « tu me manques » qui a son propre écran.
 */
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    try {
      const { title, body, data } = notification.request.content;
      const type = String((data as any)?.type ?? '');
      const who = title ?? 'Ta moitié';
      if (type === 'nudge') {
        // popup plein écran déjà affiché
      } else if (type === 'message') {
        if (!currentScreen.endsWith('messages')) toast(`${who} t’a envoyé un message`);
      } else if (type === 'photo') {
        toast(`${who} a ajouté une photo 💛`);
      } else if (body) {
        toast(`${who} ${body}`);
      }
    } catch {
      // jamais bloquant
    }
    return {
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

/**
 * Demande la permission et récupère le "jeton push Expo" de ce téléphone.
 * Ce jeton est ce qui permet au serveur d'envoyer une notification précise
 * à CE téléphone. Renvoie null si refusé ou sur simulateur.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  // Les notifications push ne marchent que sur un vrai appareil.
  if (!Device.isDevice) {
    console.warn('[Fil] Les notifications push nécessitent un vrai téléphone.');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Fil',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#F2A65A',
    });
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    const res = await Notifications.requestPermissionsAsync();
    status = res.status;
  }
  if (status !== 'granted') {
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    console.warn(
      "[Fil] projectId EAS manquant : impossible d'obtenir le jeton push. " +
        'Il sera disponible après `eas init` / le premier build.',
    );
    return null;
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (e) {
    console.warn('[Fil] Échec récupération du jeton push :', e);
    return null;
  }
}
