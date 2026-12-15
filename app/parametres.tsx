import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { decode } from 'base64-arraybuffer';
import { Screen, ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { radius, spacing } from '../src/theme/typography';
import { useAuth } from '../src/store/auth';
import { useLock } from '../src/store/lock';
import { supabase } from '../src/lib/supabase';
import { pushToPartner } from '../src/lib/push';
import { refreshMyLocation } from '../src/lib/autoLocation';
import { LANGS, setLanguage, useLang, useT, type LangCode } from '../src/i18n';
import { syncLanguageToWidgets } from '../src/lib/widgets';
import AsyncStorage from '@react-native-async-storage/async-storage';

function Row({
  title,
  subtitle,
  onPress,
  right,
  danger,
  disabled,
}: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      style={[styles.row, disabled && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1 }}>
        <ThemedText variant="bodyMedium" color={danger ? colors.corail : colors.texteSombre}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText variant="body" color={colors.texteGris} style={{ fontSize: 13, marginTop: 1 }}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {right ?? (onPress ? <Text style={styles.chevron}>›</Text> : null)}
    </Pressable>
  );
}

export default function Parametres() {
  const router = useRouter();
  const couple = useAuth((s) => s.couple);
  const updateCouple = useAuth((s) => s.updateCouple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const t = useT();
  const partnerName = partner?.display_name ?? t('settings.partnerFallback');
  const updateProfile = useAuth((s) => s.updateProfile);
  const signOut = useAuth((s) => s.signOut);
  const deleteAccount = useAuth((s) => s.deleteAccount);
  const leaveCouple = useAuth((s) => s.leaveCouple);
  const [leaving, setLeaving] = useState(false);
  const lang = useLang();
  const [langOpen, setLangOpen] = useState(false);
  const [langAuto, setLangAuto] = useState(true);
  React.useEffect(() => {
    AsyncStorage.getItem('fil_lang_v1').then((v) => setLangAuto(!v)).catch(() => {});
  }, []);
  const chooseLang = async (code: LangCode | null) => {
    setLangOpen(false);
    setLangAuto(code === null);
    await setLanguage(code);
    syncLanguageToWidgets();
  };
  const lockEnabled = useLock((s) => s.enabled);
  const setLockEnabled = useLock((s) => s.setEnabled);

  const autoLocation = profile?.auto_location !== false;
  const toggleAutoLocation = async (value: boolean) => {
    if (value) {
      // Activer : on demande la permission de localisation.
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          t('settings.locationDeniedTitle'),
          t('settings.locationDeniedBody'),
        );
        return;
      }
    }
    try {
      await updateProfile({ auto_location: value });
      if (value && profile) {
        // Mise à jour immédiate de la position.
        await refreshMyLocation({ ...profile, auto_location: true }, updateProfile);
      }
    } catch {
      Alert.alert(t('common.oops'), t('settings.saveSettingFailed'));
    }
  };

  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingTogether, setUploadingTogether] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingWidget, setUploadingWidget] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const pickAndUpload = async (
    prefix: string,
    setBusy: (b: boolean) => void,
    apply: (path: string) => Promise<void>,
  ) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('settings.photosDeniedTitle'), t('settings.photosDeniedBody'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (res.canceled || !res.assets[0]?.base64 || !couple) return;
    setBusy(true);
    try {
      const ext = (res.assets[0].uri.split('.').pop() || 'jpg').toLowerCase();
      const path = `${couple.id}/${prefix}-${Date.now()}.${ext === 'png' ? 'png' : 'jpg'}`;
      const { error } = await supabase.storage
        .from('photos')
        .upload(path, decode(res.assets[0].base64!), {
          contentType: ext === 'png' ? 'image/png' : 'image/jpeg',
        });
      if (error) throw error;
      await apply(path);
    } catch (e: any) {
      Alert.alert(t('common.oops'), e?.message ?? t('settings.uploadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const changeBackground = () =>
    pickAndUpload('home', setUploadingBg, (path) => updateCouple({ home_photo_path: path }));
  const changeTogetherPhoto = () =>
    pickAndUpload('together', setUploadingTogether, (path) => updateCouple({ together_photo_path: path }));
  const pickWidgetPhoto = () =>
    pickAndUpload('widget', setUploadingWidget, async (path) => {
      await updateProfile({ widget_photo_path: path });
      pushToPartner(
        partner?.id,
        `🖼️ ${profile?.display_name ?? t('common.partner')}`,
        t('settings.widgetPhotoPush'),
      );
    });
  // Déjà une photo choisie : on propose de la changer ou de la retirer.
  const changeWidgetPhoto = () => {
    if (!profile?.widget_photo_path) return pickWidgetPhoto();
    Alert.alert(t('settings.widgetPhoto'), t('settings.widgetPhotoAlert', { name: partnerName }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.remove'),
        style: 'destructive',
        onPress: () => {
          updateProfile({ widget_photo_path: null }).catch(() => {});
        },
      },
      { text: t('settings.change'), onPress: pickWidgetPhoto },
    ]);
  };
  const changeAvatar = () =>
    pickAndUpload('avatar', setUploadingAvatar, (path) => updateProfile({ avatar_path: path }));

  const toggleLock = async (v: boolean) => {
    const ok = await setLockEnabled(v);
    if (!ok && v) {
      Alert.alert(t('settings.faceIdUnavailableTitle'), t('settings.faceIdUnavailableBody'));
    }
  };

  const confirmLeave = () =>
    Alert.alert(
      t('settings.leaveTitle'),
      partner ? t('settings.leaveBody', { name: partnerName }) : t('settings.leaveBodyAlone'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.leaveConfirm'),
          style: 'destructive',
          onPress: async () => {
            setLeaving(true);
            try {
              await leaveCouple();
            } catch {
              Alert.alert(t('common.oops'), t('settings.leaveFailed'));
            } finally {
              setLeaving(false);
            }
          },
        },
      ],
    );

  const confirmDelete = () => {
    Alert.alert(
      t('settings.deleteTitle'),
      t('settings.deleteBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.continue'),
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              t('settings.deleteSureTitle'),
              t('settings.deleteSureBody'),
              [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('settings.deleteForever'), style: 'destructive', onPress: runDelete },
              ],
            ),
        },
      ],
    );
  };

  const runDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      router.replace('/(auth)/sign-in');
    } catch {
      Alert.alert(t('common.oops'), t('settings.deleteFailed'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen edges={['top']}>
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText variant="bodyMedium" color={colors.corail}>‹ {t('common.back')}</ThemedText>
        </Pressable>
        <ThemedText variant="title">{t('settings.title')}</ThemedText>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 40 }}>
        {/* Langue */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>
            {t('settings.language').toUpperCase()}
          </ThemedText>
          <View style={styles.group}>
            <Row
              title={`🌍 ${LANGS.find((l) => l.code === lang)?.name ?? lang}`}
              subtitle={langAuto ? t('settings.languageAuto') : t('settings.languageManual')}
              onPress={() => setLangOpen(true)}
            />
          </View>
        </View>

        {/* Photos */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionPhotos')}</ThemedText>
          <View style={styles.group}>
            <Row
              title={t('settings.avatar')}
              subtitle={uploadingAvatar ? t('settings.uploading') : t('settings.avatarSub')}
              onPress={changeAvatar}
              disabled={uploadingAvatar}
            />
            <View style={styles.sep} />
            <Row
              title={t('settings.homePhoto')}
              subtitle={uploadingBg ? t('settings.uploading') : t('settings.homePhotoSub')}
              onPress={changeBackground}
              disabled={uploadingBg}
            />
            <View style={styles.sep} />
            <Row
              title={t('settings.togetherPhoto')}
              subtitle={uploadingTogether ? t('settings.uploading') : t('settings.togetherPhotoSub')}
              onPress={changeTogetherPhoto}
              disabled={uploadingTogether}
            />
            <View style={styles.sep} />
            <Row
              title={t('settings.widgetPhoto')}
              subtitle={
                uploadingWidget
                  ? t('settings.uploading')
                  : profile?.widget_photo_path
                    ? t('settings.widgetPhotoChosen', { name: partnerName })
                    : t('settings.widgetPhotoChoose', { name: partnerName })
              }
              onPress={changeWidgetPhoto}
              disabled={uploadingWidget}
            />
          </View>
        </View>

        {/* Sécurité */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionSecurity')}</ThemedText>
          <View style={styles.group}>
            <Row
              title={t('settings.faceIdLock')}
              subtitle={t('settings.faceIdLockSub')}
              right={<Switch value={lockEnabled} onValueChange={toggleLock} trackColor={{ true: colors.sauge }} />}
            />
          </View>
        </View>

        {/* Localisation */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionLocation')}</ThemedText>
          <View style={styles.group}>
            <Row
              title={t('settings.autoLocation')}
              subtitle={t('settings.autoLocationSub')}
              right={
                <Switch
                  value={autoLocation}
                  onValueChange={toggleAutoLocation}
                  trackColor={{ true: colors.sauge }}
                />
              }
            />
          </View>
        </View>

        {/* Contact */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionContact')}</ThemedText>
          <View style={styles.group}>
            <Row
              title={t('settings.writeUs')}
              subtitle={t('settings.writeUsSub')}
              onPress={() => router.push('/retour')}
            />
          </View>
        </View>

        {/* Confidentialité */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionPrivacy')}</ThemedText>
          <View style={styles.group}>
            <Row
              title={t('settings.privacyPolicy')}
              subtitle={t('settings.privacyPolicySub')}
              onPress={() => router.push('/confidentialite')}
            />
          </View>
        </View>

        {/* Compte */}
        <View>
          <ThemedText variant="label" color={colors.texteGris} style={styles.section}>{t('settings.sectionAccount')}</ThemedText>
          <View style={styles.group}>
            <Row title={t('settings.signOut')} onPress={signOut} />
            <View style={styles.sep} />
            <Row
              title={t('settings.leaveCouple')}
              subtitle={t('settings.leaveCoupleSub')}
              onPress={confirmLeave}
              disabled={leaving}
            />
            <View style={styles.sep} />
            <Row
              title={deleting ? t('settings.deleting') : t('settings.deleteAccount')}
              subtitle={t('settings.deleteAccountSub')}
              onPress={confirmDelete}
              danger
              disabled={deleting}
            />
          </View>
        </View>
      </ScrollView>
      <Modal visible={langOpen} transparent animationType="slide" onRequestClose={() => setLangOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.overlay }} onPress={() => setLangOpen(false)} />
        <View style={styles.langSheet}>
          <ThemedText variant="title" style={{ marginBottom: spacing.sm }}>{t('settings.language')}</ThemedText>
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            <Pressable onPress={() => chooseLang(null)} style={styles.langRow}>
              <ThemedText variant="bodyMedium">📱 {t('settings.languagePhone')}</ThemedText>
              {langAuto ? <Text style={styles.check}>✓</Text> : null}
            </Pressable>
            {LANGS.map((l) => (
              <Pressable key={l.code} onPress={() => chooseLang(l.code)} style={styles.langRow}>
                <ThemedText variant="bodyMedium">{l.name}</ThemedText>
                {!langAuto && lang === l.code ? <Text style={styles.check}>✓</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  langSheet: {
    maxHeight: '75%',
    backgroundColor: colors.creme,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
  },
  langRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.bordure,
  },
  check: { fontSize: 18, color: colors.ambre, fontWeight: '700' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  section: { marginBottom: spacing.sm, marginLeft: spacing.xs },
  group: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordure,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  sep: { height: 1, backgroundColor: colors.bordure, marginLeft: spacing.md },
  chevron: { fontSize: 22, color: colors.texteGris },
});
