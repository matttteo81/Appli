import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '../src/components/ui';
import { colors } from '../src/theme/colors';
import { fonts, radius, spacing } from '../src/theme/typography';
import { useAuth } from '../src/store/auth';
import { languageName } from '../src/lib/languages';
import { XP } from '../src/lib/gamification';
import { translateText } from '../src/lib/translate';
import {
  AiMessage,
  askAiPartner,
  clearAiMessages,
  loadAiMessages,
  saveAiMessage,
} from '../src/lib/aiPartner';

export default function AiScreen() {
  const router = useRouter();
  const me = useAuth((s) => s.profile);
  const registerActivity = useAuth((s) => s.registerActivity);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);
  const listRef = useRef<FlatList<AiMessage>>(null);

  const targetLang = me?.learning_langs?.[0];
  const targetCode = targetLang?.code ?? 'en';
  const targetName = languageName(targetCode);
  const myNative = me?.native_langs?.[0] ?? 'fr';

  const ask = useCallback(
    async (history: { role: 'user' | 'assistant'; content: string }[]) => {
      if (!me) return;
      setThinking(true);
      const res = await askAiPartner({
        history,
        targetName,
        level: targetLang?.level ?? 2,
        nativeName: languageName(myNative),
        userName: me.display_name,
      });
      setThinking(false);
      if (res.error === 'not_configured') {
        setNotConfigured(true);
        return;
      }
      if (res.reply) {
        const saved = await saveAiMessage(me.id, 'assistant', res.reply);
        if (saved) setMessages((prev) => [...prev, saved]);
      }
    },
    [me, targetName, targetLang?.level, myNative],
  );

  // Chargement + salutation initiale si vide.
  useEffect(() => {
    if (!me) return;
    (async () => {
      const hist = await loadAiMessages(me.id);
      setMessages(hist);
      setLoading(false);
      if (hist.length === 0) {
        // On déclenche une salutation (le "Hi!" n'est pas stocké).
        await ask([{ role: 'user', content: 'Hi!' }]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  const send = useCallback(async () => {
    const body = text.trim();
    if (!body || !me || thinking) return;
    setText('');
    const saved = await saveAiMessage(me.id, 'user', body);
    const next = saved ? [...messages, saved] : messages;
    if (saved) setMessages(next);
    registerActivity(XP.ai);
    await ask(next.map((m) => ({ role: m.role, content: m.content })));
  }, [text, me, thinking, messages, ask]);

  const reset = useCallback(async () => {
    if (!me) return;
    await clearAiMessages(me.id);
    setMessages([]);
    await ask([{ role: 'user', content: 'Hi!' }]);
  }, [me, ask]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText style={{ fontSize: 24 }}>‹</ThemedText>
        </Pressable>
        <View style={styles.avatar}>
          <ThemedText style={{ fontSize: 22 }}>🤖</ThemedText>
        </View>
        <View style={{ flex: 1 }}>
          <ThemedText variant="title" color={colors.encre}>Partenaire IA</ThemedText>
          <ThemedText variant="label" color={colors.vert}>● toujours dispo · {targetName}</ThemedText>
        </View>
        <Pressable onPress={reset} hitSlop={12}>
          <ThemedText style={{ fontSize: 18, color: colors.texteGris }}>↺</ThemedText>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bleu} size="large" />
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {notConfigured ? (
            <View style={styles.notice}>
              <ThemedText variant="bodyMedium" color={colors.encre}>⚙️ Partenaire IA à activer</ThemedText>
              <ThemedText variant="body" color={colors.texteGris} style={{ marginTop: 4 }}>
                Ajoute une clé API (Groq gratuit, OpenAI…) dans les secrets Supabase
                (AI_API_KEY) pour activer la conversation.
              </ThemedText>
            </View>
          ) : null}

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item }) => (
              <Bubble message={item} mine={item.role === 'user'} targetLang={myNative} />
            )}
          />

          {thinking ? (
            <View style={styles.typing}>
              <ThemedText variant="body" color={colors.texteGris}>🤖 écrit…</ThemedText>
            </View>
          ) : null}

          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={`Écris en ${targetName}…`}
              placeholderTextColor={colors.texteGris}
              multiline
            />
            <Pressable style={styles.sendBtn} onPress={send} disabled={thinking}>
              <ThemedText style={{ fontSize: 18 }}>➤</ThemedText>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

function Bubble({
  message,
  mine,
  targetLang,
}: {
  message: AiMessage;
  mine: boolean;
  targetLang: string;
}) {
  const [translation, setTranslation] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const onTranslate = async () => {
    if (translation) {
      setShow((v) => !v);
      return;
    }
    setBusy(true);
    const out = await translateText(message.content, targetLang);
    setTranslation(out ?? '— traduction indisponible —');
    setShow(true);
    setBusy(false);
  };

  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      <ThemedText variant="body" color={mine ? '#FFFFFF' : colors.texteSombre}>
        {message.content}
      </ThemedText>
      {show && translation ? (
        <ThemedText variant="body" color={mine ? '#EAF1FF' : colors.prune} style={styles.translation}>
          {translation}
        </ThemedText>
      ) : null}
      {!mine ? (
        <Pressable onPress={onTranslate} hitSlop={6} style={{ marginTop: 4 }}>
          <ThemedText variant="label" color={colors.prune}>
            {busy ? '🌐 …' : show ? '🌐 Masquer' : '🌐 Traduire'}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.fond },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordure,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EAF1FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    margin: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#FFF4E5',
    borderWidth: 1,
    borderColor: 'rgba(242,113,28,0.3)',
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.bleu, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.carte, borderBottomLeftRadius: 6 },
  translation: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
    fontStyle: 'italic',
  },
  typing: { paddingHorizontal: spacing.lg, paddingBottom: 4 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.bordure,
    backgroundColor: colors.fond,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    backgroundColor: colors.carte,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    color: colors.texteSombre,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.bleu,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
