import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { useTabBarSpace } from '../../src/theme/tabBar';
import { supabase } from '../../src/lib/supabase';
import { pushToPartner } from '../../src/lib/push';
import { toast } from '../../src/store/toast';
import { Village } from '../../src/components/refuge/Village';
import { AvatarCreator } from '../../src/components/refuge/AvatarCreator';
import { StarterPicker } from '../../src/components/refuge/StarterPicker';
import { VisitModal } from '../../src/components/refuge/VisitModal';
import { Critter } from '../../src/components/refuge/Critter';
import {
  normalizeLook,
  randomLook,
  type Look,
  type RefugeAnimal,
  type RefugeRow,
  type RefugeVisit,
  type Species,
  type Vote,
} from '../../src/lib/refuge';
import { t as tt, useT } from '../../src/i18n';
import { longDate } from '../../src/i18n/format';

function isNight(d = new Date()) {
  const h = d.getHours();
  return h < 7 || h >= 21;
}

/**
 * Le refuge : notre village, nos personnages, et les animaux qu'on accueille
 * ensemble. Remplace l'ancienne ferme.
 */
export default function RefugeScreen() {
  const t = useT();
  const router = useRouter();
  const tabSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const partnerName = partner?.display_name ?? t('common.partner');

  const [loading, setLoading] = useState(true);
  const [missingDb, setMissingDb] = useState(false);
  const [refuge, setRefuge] = useState<RefugeRow | null>(null);
  const [animals, setAnimals] = useState<RefugeAnimal[]>([]);
  const [visit, setVisit] = useState<RefugeVisit | null>(null);
  const [looks, setLooks] = useState<Record<string, Look>>({});
  const [editing, setEditing] = useState(false);
  const [showVisit, setShowVisit] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [night] = useState(isNight());

  const myLook = profile ? looks[profile.id] ?? null : null;
  const theirLook = partner ? looks[partner.id] ?? null : null;

  const loadAll = useCallback(async () => {
    if (!couple || !profile) return;
    const ids = [profile.id, partner?.id].filter(Boolean) as string[];
    const [r, a, av] = await Promise.all([
      supabase.from('refuge').select('*').eq('couple_id', couple.id).maybeSingle(),
      supabase.from('refuge_animals').select('*').eq('couple_id', couple.id).order('adopted_at'),
      supabase.from('refuge_avatars').select('user_id, look').in('user_id', ids),
    ]);
    if (r.error && /refuge/.test(r.error.message) && /exist|schema/i.test(r.error.message)) {
      setMissingDb(true);
      setLoading(false);
      return;
    }
    setRefuge((r.data as RefugeRow) ?? null);
    setAnimals((a.data as RefugeAnimal[]) ?? []);
    const next: Record<string, Look> = {};
    for (const row of (av.data as { user_id: string; look: unknown }[] | null) ?? []) {
      const l = normalizeLook(row.look);
      if (l) next[row.user_id] = l;
    }
    setLooks(next);

    if (r.data) {
      // Fait passer le temps côté serveur : visiteur du jour, visites expirées…
      const { data: v } = await supabase.rpc('rf_tick');
      const current = (v as RefugeVisit | null)?.id ? (v as RefugeVisit) : null;
      setVisit(current);
      // Un nouveau visiteur qu'on n'a pas encore vu → on ouvre directement.
      if (current && !current.votes?.[profile.id]) setShowVisit(true);
    }
    setLoading(false);
  }, [couple, profile, partner?.id]);

  useEffect(() => {
    if (!couple) return;
    loadAll();
    const ch = supabase
      .channel(`refuge-${couple.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge_animals', filter: `couple_id=eq.${couple.id}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge', filter: `couple_id=eq.${couple.id}` }, () => loadAll())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'refuge_visits', filter: `couple_id=eq.${couple.id}` }, (p) => {
        setVisit((cur) => (cur && cur.id === (p.new as RefugeVisit).id ? (p.new as RefugeVisit) : cur));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge_avatars' }, () => loadAll())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [couple, loadAll]);

  const saveLook = async (look: Look) => {
    if (!profile) return;
    const { error } = await supabase
      .from('refuge_avatars')
      .upsert({ user_id: profile.id, couple_id: couple?.id ?? null, look, updated_at: new Date().toISOString() });
    if (error) {
      Alert.alert(t('common.oops'), error.message);
      return;
    }
    setLooks((l) => ({ ...l, [profile.id]: look }));
    setEditing(false);
  };

  const start = async (species: Species, name: string) => {
    const { error } = await supabase.rpc('rf_start', { p_species: species, p_name: name });
    if (error) {
      Alert.alert(t('common.oops'), error.message);
      return;
    }
    pushToPartner(
      partner?.id,
      tt('refuge.push.startTitle'),
      tt('refuge.push.startBody', { name: profile?.display_name ?? '', A: tt(`refuge.species.${species}.a`) }),
      'refuge',
    );
    await loadAll();
  };

  const vote = async (v: Vote) => {
    if (!visit) return;
    const { data, error } = await supabase.rpc('rf_vote', { p_visit: visit.id, p_choice: v });
    if (error) {
      Alert.alert(t('common.oops'), error.message);
      await loadAll();
      return;
    }
    const next = data as RefugeVisit;
    setVisit(next);
    const a = tt(`refuge.species.${next.species}.a`);
    if (next.status === 'adopted') {
      pushToPartner(partner?.id, tt('refuge.push.adoptedTitle'), tt('refuge.push.adoptedBody', { a }), 'refuge');
      loadAll();
    } else if (v === 'yes' || v === 'wait') {
      pushToPartner(
        partner?.id,
        tt('refuge.push.visitTitle'),
        tt(v === 'yes' ? 'refuge.push.wantsBody' : 'refuge.push.waitBody', { name: profile?.display_name ?? '', a }),
        'refuge',
      );
      if (v === 'wait') setShowVisit(false);
    }
  };

  const nameAnimal = async (id: string, name: string) => {
    await supabase.rpc('rf_name', { p_animal: id, p_name: name });
    loadAll();
  };

  const soon = () => toast(t('refuge.soon'));

  // ----------------------------------------------------------------------

  if (loading) {
    return (
      <Screen background="#CFE9F7">
        <ActivityIndicator color={colors.encre} style={{ marginTop: 120 }} />
      </Screen>
    );
  }

  if (missingDb) {
    return (
      <Screen>
        <BackBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/games'))} />
        <Text style={[styles.empty, { padding: spacing.lg }]}>{t('refuge.missingDb')}</Text>
      </Screen>
    );
  }

  // 1) Son personnage d'abord.
  if (!myLook || editing) {
    return (
      <Screen>
        <BackBar onBack={() => (editing ? setEditing(false) : router.canGoBack() ? router.back() : router.replace('/games'))} />
        <AvatarCreator
          initial={myLook ?? randomLook()}
          onSave={saveLook}
          onCancel={myLook ? () => setEditing(false) : undefined}
        />
      </Screen>
    );
  }

  // 2) Puis le premier compagnon.
  if (!refuge) {
    return (
      <Screen>
        <BackBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/games'))} />
        <StarterPicker onStart={start} />
      </Screen>
    );
  }

  const daysToNext = Math.max(0, Math.ceil((Date.parse(refuge.next_visit_at) - Date.now()) / 86400000));

  return (
    <Screen background={night ? '#1B1B3A' : '#8EC5EA'}>
      <ScrollView contentContainerStyle={{ paddingBottom: tabSpace + spacing.lg }} bounces={false}>
        <View>
          <Village
            width={width}
            night={night}
            me={{ look: myLook, name: t('common.you') }}
            partner={{ look: theirLook, name: partnerName }}
            animals={animals}
            visit={visit?.status === 'waiting' ? visit : null}
            onHouse={soon}
            onMarket={soon}
            onOurMarket={soon}
            onRefuge={() => setSheet(true)}
            onMe={() => setEditing(true)}
            onVisitor={() => setShowVisit(true)}
          />
          <View style={styles.hud}>
            <BackBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/games'))} floating />
            <View style={styles.pill}>
              <Text style={styles.pillTxt}>🐾 {t('refuge.count', { count: animals.length })}</Text>
            </View>
          </View>
        </View>

        <View style={styles.info}>
          {visit?.status === 'waiting' ? (
            <Pressable onPress={() => setShowVisit(true)} style={styles.banner}>
              <Text style={styles.bannerTxt}>
                {t('refuge.visit.banner', { A: t(`refuge.species.${visit.species}.A`) })}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.hint}>
              {daysToNext <= 0 ? t('refuge.nextSoon') : t('refuge.nextIn', { count: daysToNext })}
            </Text>
          )}
          <Text style={styles.tip}>{t('refuge.tip')}</Text>
        </View>
      </ScrollView>

      {showVisit && visit && profile ? (
        <VisitModal
          visit={visit}
          myId={profile.id}
          partnerName={partnerName}
          onVote={vote}
          onName={nameAnimal}
          onClose={() => {
            setShowVisit(false);
            if (visit.status !== 'waiting') setVisit(null);
          }}
        />
      ) : null}

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('refuge.place.refuge')}</Text>
          <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}>
            {animals.map((a) => (
              <AnimalRow key={a.id} animal={a} onRename={(n) => nameAnimal(a.id, n)} />
            ))}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

function BackBar({ onBack, floating }: { onBack: () => void; floating?: boolean }) {
  const t = useT();
  return (
    <Pressable
      onPress={onBack}
      style={[styles.back, !floating && { alignSelf: 'flex-start', margin: spacing.md, marginBottom: 0 }]}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
    >
      <Text style={styles.backTxt}>‹ {t('common.back')}</Text>
    </Pressable>
  );
}

function AnimalRow({ animal, onRename }: { animal: RefugeAnimal; onRename: (name: string) => void }) {
  const t = useT();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(animal.name ?? '');
  return (
    <View style={styles.animalRow}>
      <Critter species={animal.species} color={animal.color} size={64} />
      <View style={{ flex: 1, gap: 2 }}>
        {edit ? (
          <TextInput
            value={name}
            onChangeText={setName}
            autoFocus
            maxLength={24}
            style={styles.nameInput}
            placeholder={t('refuge.visit.namePlaceholder')}
            placeholderTextColor={colors.texteGris}
            onSubmitEditing={() => {
              setEdit(false);
              onRename(name);
            }}
            onBlur={() => {
              setEdit(false);
              if (name !== (animal.name ?? '')) onRename(name);
            }}
          />
        ) : (
          <Pressable onPress={() => setEdit(true)}>
            <Text style={styles.animalName}>
              {animal.name || t(`refuge.species.${animal.species}.name`)} <Text style={styles.pencil}>✎</Text>
            </Text>
          </Pressable>
        )}
        <Text style={styles.animalMeta}>
          {t(`refuge.species.${animal.species}.name`)} · {t(`refuge.origin.${animal.origin}`, { date: longDate(animal.adopted_at) })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hud: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  back: { backgroundColor: 'rgba(27,27,58,0.72)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  backTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: '#FBF6EF' },
  pill: { backgroundColor: 'rgba(27,27,58,0.72)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  pillTxt: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: '#FBF6EF' },
  info: { padding: spacing.lg, gap: spacing.sm, backgroundColor: colors.creme },
  banner: { backgroundColor: colors.ambre, borderRadius: radius.lg, padding: spacing.md },
  bannerTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.encre, textAlign: 'center' },
  hint: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.encre, textAlign: 'center' },
  tip: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.texteGris, textAlign: 'center', lineHeight: 19 },
  empty: { fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.texteSombre, lineHeight: 22 },
  sheetBackdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.creme,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetTitle: { fontFamily: fonts.displayBold, fontSize: 22, color: colors.encre },
  animalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#E4F3D6',
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  animalName: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.encre },
  pencil: { fontSize: 13, color: colors.texteGris },
  animalMeta: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.texteGris },
  nameInput: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.encre,
    borderBottomWidth: 1,
    borderBottomColor: colors.ambre,
    paddingVertical: 2,
  },
});
