import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Input, ThemedText } from '../../src/components/ui';
import { colors, skyGradients } from '../../src/theme/colors';
import { spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { SupabaseSetupNotice } from '../../src/components/SupabaseSetupNotice';
import { t as tr, useT } from '../../src/i18n';

/**
 * « Mot de passe oublié » : l'écran est prêt (app/(auth)/mot-de-passe.tsx) mais
 * le lien reste masqué tant que Supabase ne peut pas envoyer le code par
 * e-mail. Pour l'activer : brancher un SMTP dans Supabase → Authentication →
 * Emails, ajouter {{ .Token }} au modèle « Reset password », puis passer à true.
 */
const PASSWORD_RESET_ENABLED = false;

export default function SignIn() {
  const t = useT();
  const signIn = useAuth((s) => s.signIn);
  const loading = useAuth((s) => s.loading);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isSupabaseConfigured) return <SupabaseSetupNotice />;

  const onSubmit = async () => {
    setError(null);
    try {
      await signIn(email, password);
    } catch (e: any) {
      setError(traduireErreur(e?.message));
    }
  };

  return (
    <LinearGradient colors={skyGradients.nuit} style={{ flex: 1 }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: spacing.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <ThemedText variant="display" color={colors.creme} center>
            Fil
          </ThemedText>
          <ThemedText
            variant="body"
            color={colors.cremeDoux}
            center
            style={{ marginTop: 6, marginBottom: spacing.xl }}
          >
            {t('auth.tagline')}
          </ThemedText>

          <View style={{ gap: spacing.md }}>
            <Input
              placeholder={t('auth.email')}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Input
              placeholder={t('auth.password')}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {error ? (
              <ThemedText variant="body" color={colors.corail} center>
                {error}
              </ThemedText>
            ) : null}
            <Button title={t('auth.signIn')} onPress={onSubmit} loading={loading} />
            {PASSWORD_RESET_ENABLED ? (
              <Link href="/(auth)/mot-de-passe" style={{ alignSelf: 'center' }}>
                <ThemedText variant="body" color={colors.cremeDoux}>
                  {t('auth.forgotPassword')}
                </ThemedText>
              </Link>
            ) : null}
          </View>

          <View style={{ marginTop: spacing.xl, alignItems: 'center' }}>
            <ThemedText variant="body" color={colors.cremeDoux}>
              {t('auth.noAccount')}
            </ThemedText>
            <Link href="/(auth)/sign-up" style={{ marginTop: 4 }}>
              <ThemedText variant="bodyMedium" color={colors.ambre}>
                {t('auth.createAccount')}
              </ThemedText>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

export function traduireErreur(msg?: string): string {
  if (!msg) return tr('common.error');
  if (msg.includes('Invalid login')) return tr('auth.errInvalidLogin');
  if (msg.includes('already registered'))
    return tr('auth.errAlreadyRegistered');
  if (msg.toLowerCase().includes('password'))
    return tr('auth.errPasswordShort');
  if (msg.includes('Email not confirmed'))
    return tr('auth.errEmailNotConfirmed');
  return msg;
}
