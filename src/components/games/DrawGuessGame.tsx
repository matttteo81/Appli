import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Input, ThemedText } from '../ui';
import { BRUSH_SIZES, BrushBar, CANVAS_BG, ERASER_SIZE, SharedCanvas } from '../SharedCanvas';
import { colors } from '../../theme/colors';
import { fonts, radius, spacing } from '../../theme/typography';
import { useAuth } from '../../store/auth';
import { supabase } from '../../lib/supabase';
import type { Pictionary } from '../../types/db';
import { PICTIONARY_WORDS, pictionaryAnswers, pictionaryWord } from '../../lib/gamesData';
import { useT } from '../../i18n';

const PALETTE = [colors.encre, colors.corail, colors.ambre, colors.sauge, colors.prune];

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    // Espaces, ponctuation et apostrophes (on garde les lettres de toutes les
    // écritures : cyrillique, arabe, CJK…).
    .replace(/[\s.,;:!?'’`"«»“”()\-_·]/g, '')
    .trim();
}

function randomWord(): string {
  return PICTIONARY_WORDS[Math.floor(Math.random() * PICTIONARY_WORDS.length)];
}

export function DrawGuessGame() {
  const t = useT();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);

  const [round, setRound] = useState<Pictionary | null>(null);
  const [color, setColor] = useState<string>(colors.encre);
  const [size, setSize] = useState<number>(BRUSH_SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [guess, setGuess] = useState('');
  const [wrong, setWrong] = useState(false);

  useEffect(() => {
    if (!couple) return;
    let active = true;
    const load = async () => {
      const { data } = await supabase
        .from('pictionary')
        .select('*')
        .eq('couple_id', couple.id)
        .maybeSingle();
      if (active) setRound((data as Pictionary) ?? null);
    };
    load();
    const channel = supabase
      .channel(`pict-${couple.id}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pictionary', filter: `couple_id=eq.${couple.id}` },
        (payload) => setRound(payload.new as Pictionary),
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [couple]);

  const startRound = async () => {
    if (!couple || !profile) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await supabase.from('drawing_strokes').delete().eq('couple_id', couple.id).eq('board', 'game');
    await supabase.from('pictionary').upsert(
      {
        couple_id: couple.id,
        drawer_id: profile.id,
        word: randomWord(),
        solved: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'couple_id' },
    );
    setGuess('');
    setWrong(false);
  };

  const newWord = async () => {
    if (!couple) return;
    await supabase.from('drawing_strokes').delete().eq('couple_id', couple.id).eq('board', 'game');
    await supabase
      .from('pictionary')
      .update({ word: randomWord(), solved: false, updated_at: new Date().toISOString() })
      .eq('couple_id', couple.id);
  };

  const submitGuess = async () => {
    if (!couple || !round?.word) return;
    // `round.word` est l'identifiant (le mot français) : on accepte sa
    // traduction dans n'importe quelle langue de Fil.
    const g = normalize(guess);
    if (g && pictionaryAnswers(round.word).some((w) => normalize(w) === g)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await supabase
        .from('pictionary')
        .update({ solved: true, updated_at: new Date().toISOString() })
        .eq('couple_id', couple.id);
    } else {
      setWrong(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setTimeout(() => setWrong(false), 1200);
    }
  };

  if (!couple || !profile) return null;

  const isDrawer = round?.drawer_id === profile.id;
  const active = round?.word && !round.solved;

  // Aucun round OU round résolu : écran de lancement.
  if (!active) {
    return (
      <View style={styles.center}>
        <Text style={{ fontSize: 54 }}>🎨</Text>
        <ThemedText variant="title" center style={{ marginTop: spacing.md }}>
          {t('drawGuess.title')}
        </ThemedText>
        {round?.solved && round.word ? (
          <ThemedText variant="body" color={colors.sauge} center style={{ marginTop: 6 }}>
            {t('drawGuess.found', { word: pictionaryWord(round.word) })}
          </ThemedText>
        ) : (
          <ThemedText variant="body" color={colors.texteGris} center style={{ marginTop: 6, paddingHorizontal: spacing.lg }}>
            {t('drawGuess.intro')}
          </ThemedText>
        )}
        <Pressable onPress={startRound} style={styles.primary}>
          <Text style={styles.primaryTxt}>{t('drawGuess.myTurn')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      {isDrawer ? (
        <View style={styles.wordBox}>
          <ThemedText variant="label" color={colors.cremeDoux}>
            {t('drawGuess.drawNoWriting')}
          </ThemedText>
          <ThemedText variant="displaySmall" color={colors.creme}>
            {pictionaryWord(round!.word ?? '')}
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.wordBox, { backgroundColor: colors.prune }]}>
          <ThemedText variant="label" color={colors.cremeDoux}>
            {t('drawGuess.partnerDrawing', { name: partner?.display_name ?? t('gameplay.yourPartnerCap') })}
          </ThemedText>
          <ThemedText variant="body" color={colors.creme}>
            {t('drawGuess.guessTheWord')}
          </ThemedText>
        </View>
      )}

      <SharedCanvas
        coupleId={couple.id}
        authorId={profile.id}
        board="game"
        editable={!!isDrawer}
        color={eraser ? CANVAS_BG : color}
        width={eraser ? ERASER_SIZE : size}
        style={{ minHeight: 260 }}
      />

      {isDrawer ? (
        <>
          <BrushBar
            palette={PALETTE}
            color={color}
            onColor={setColor}
            size={size}
            onSize={setSize}
            eraser={eraser}
            onEraser={setEraser}
          />
          <Pressable onPress={newWord} style={styles.ghost}>
            <Text style={styles.ghostTxt}>{t('drawGuess.otherWord')}</Text>
          </Pressable>
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Input
            placeholder={t('drawGuess.answerPlaceholder')}
            value={guess}
            onChangeText={setGuess}
            onSubmitEditing={submitGuess}
            style={[{ flex: 1 }, wrong && { borderColor: colors.corail, borderWidth: 2 }]}
          />
          <Pressable onPress={submitGuess} style={styles.guessBtn}>
            <Text style={styles.guessTxt}>{t('drawGuess.guess')}</Text>
          </Pressable>
        </View>
      )}
      {wrong ? (
        <ThemedText variant="body" color={colors.corail} center>
          {t('drawGuess.notYet')}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl },
  primary: {
    backgroundColor: colors.ambre,
    borderRadius: radius.pill,
    paddingVertical: 16,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  primaryTxt: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.encre },
  wordBox: {
    backgroundColor: colors.encre,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  palette: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.bordure },
  swatchOn: { borderWidth: 3, borderColor: colors.encre },
  ghost: { alignItems: 'center', paddingVertical: spacing.sm },
  ghostTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.prune },
  guessBtn: {
    backgroundColor: colors.ambre,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  guessTxt: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.encre },
});
