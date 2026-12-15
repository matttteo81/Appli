import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen, ScreenHeader, ThemedText } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/typography';
import { QuiGame } from '../../src/components/games/QuiGame';
import { KnowGame } from '../../src/components/games/KnowGame';
import { Q36Game } from '../../src/components/games/Q36Game';
import { PrefereGame } from '../../src/components/games/PrefereGame';
import { TruthLieGame } from '../../src/components/games/TruthLieGame';
import { DrawGuessGame } from '../../src/components/games/DrawGuessGame';
import { TouchGame } from '../../src/components/games/TouchGame';
import { SpicyGame } from '../../src/components/games/SpicyGame';
import { useT } from '../../src/i18n';

type GameId = 'draw' | 'touch' | 'spicy' | 'prefere' | 'truthlie' | 'qui' | 'know' | 'q36';

// `title` et `subtitle` sont des clés de traduction (traduites à l'affichage).
type Card = { emoji: string; title: string; subtitle: string; color: string; light?: boolean };
type Game = Card & { id: GameId };

// Le refuge (écran dédié, pas un jeu-modale).
const FERME: Card = {
  emoji: '🐾', title: 'games.refuge', subtitle: 'games.refugeSub', color: colors.sauge,
};

// Le jeu de dessin en direct.
const CREATIVE_GAMES: Game[] = [
  { id: 'draw', emoji: '🎨', title: 'games.draw', subtitle: 'games.drawSub', color: colors.ambre },
  { id: 'touch', emoji: '✋', title: 'games.touch', subtitle: 'games.touchSub', color: colors.corail },
  { id: 'spicy', emoji: '🌶️', title: 'games.spicy', subtitle: 'games.spicySub', color: colors.grenat, light: true },
];

// Tous les jeux de questions / quiz, regroupés.
const QUIZ_GAMES: Game[] = [
  { id: 'prefere', emoji: '🤔', title: 'games.prefere', subtitle: 'games.prefereSub', color: colors.corail },
  { id: 'truthlie', emoji: '🎭', title: 'games.truthlie', subtitle: 'games.truthlieSub', color: colors.sauge },
  { id: 'qui', emoji: '🙋', title: 'games.qui', subtitle: 'games.quiSub', color: colors.ambre },
  { id: 'know', emoji: '🧠', title: 'games.know', subtitle: 'games.knowSub', color: colors.corail },
  { id: 'q36', emoji: '💞', title: 'games.q36', subtitle: 'games.q36Sub', color: colors.sauge },
];

const GAMES: Game[] = [...CREATIVE_GAMES, ...QUIZ_GAMES];

export default function Games() {
  const router = useRouter();
  const t = useT();
  const [active, setActive] = useState<GameId | null>(null);
  const current = GAMES.find((g) => g.id === active);
  // Dans une Modal, la zone sûre n'est pas appliquée : on la reprend ici pour
  // que « Fermer » ne passe pas sous l'heure et la Dynamic Island.
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScreenHeader
        title={t('games.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/activites'))}
      />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <ThemedText variant="label" color={colors.texteGris} style={styles.section}>
          {t('games.sectionTogether')}
        </ThemedText>
        <GameCard card={FERME} onPress={() => router.push('/farm')} />
        {CREATIVE_GAMES.map((g) => (
          <GameCard key={g.id} card={g} onPress={() => setActive(g.id)} />
        ))}

        <ThemedText variant="label" color={colors.texteGris} style={[styles.section, { marginTop: spacing.lg }]}>
          {t('games.sectionQuiz')}
        </ThemedText>
        {QUIZ_GAMES.map((g) => (
          <GameCard key={g.id} card={g} onPress={() => setActive(g.id)} />
        ))}
      </ScrollView>

      <Modal visible={active !== null} animationType="slide" onRequestClose={() => setActive(null)}>
        <View style={{ flex: 1, backgroundColor: colors.creme, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={styles.modalHead}>
            <ThemedText variant="displaySmall" style={{ flex: 1 }} numberOfLines={1}>
              {current ? t(current.title) : ''}
            </ThemedText>
            <Pressable onPress={() => setActive(null)} hitSlop={12} style={styles.close} accessibilityRole="button">
              <ThemedText variant="bodyMedium" color={colors.corail}>{t('common.close')}</ThemedText>
            </Pressable>
          </View>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={20}
          >
            {active === 'draw' || active === 'touch' || active === 'spicy' ? (
              // Ces jeux gèrent leur propre plein écran (pas de scroll).
              <View style={{ flex: 1, padding: spacing.lg }}>
                {active === 'draw' && <DrawGuessGame />}
                {active === 'touch' && <TouchGame />}
                {active === 'spicy' && <SpicyGame />}
              </View>
            ) : (
              <ScrollView
                contentContainerStyle={{ flexGrow: 1, padding: spacing.lg }}
                keyboardShouldPersistTaps="handled"
              >
                {active === 'prefere' && <PrefereGame />}
                {active === 'truthlie' && <TruthLieGame />}
                {active === 'qui' && <QuiGame />}
                {active === 'know' && <KnowGame />}
                {active === 'q36' && <Q36Game />}
              </ScrollView>
            )}
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </Screen>
  );
}

/** Une carte de jeu (emoji + titre + sous-titre). */
function GameCard({ card, onPress }: { card: Card; onPress: () => void }) {
  const t = useT();
  // Texte clair sur les fonds sombres (défis coquins), foncé ailleurs.
  const ink = card.light ? colors.creme : colors.encre;
  return (
    <Pressable onPress={onPress} style={[styles.card, { backgroundColor: card.color }]}>
      <Text style={{ fontSize: 40 }}>{card.emoji}</Text>
      <View style={{ flex: 1 }}>
        <ThemedText variant="title" color={ink}>{t(card.title)}</ThemedText>
        <ThemedText variant="body" color={ink} style={{ opacity: 0.85 }}>{t(card.subtitle)}</ThemedText>
      </View>
      <Text style={{ fontSize: 22, color: ink }}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.xs, marginLeft: spacing.xs },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  close: { paddingVertical: 6, paddingHorizontal: 4 },
});
