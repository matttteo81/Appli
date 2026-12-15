import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { t } from '../i18n';

const KEY = 'fil_translate_ok';

/**
 * Traduire envoie le texte du message à MyMemory (service externe).
 * On prévient la première fois ; l'accord est gardé sur le téléphone.
 */
export async function askTranslateConsent(): Promise<boolean> {
  if ((await AsyncStorage.getItem(KEY).catch(() => null)) === '1') return true;
  return new Promise((resolve) => {
    Alert.alert(t('messages.translateAskTitle'), t('messages.translateAskBody'), [
      { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
      {
        text: t('settings.continue'),
        onPress: () => {
          AsyncStorage.setItem(KEY, '1').catch(() => {});
          resolve(true);
        },
      },
    ]);
  });
}
