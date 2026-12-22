import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { decode } from 'base64-arraybuffer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Screen } from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useAuth } from '../../src/store/auth';
import { useTabBarSpace } from '../../src/theme/tabBar';
import { supabase } from '../../src/lib/supabase';
import { pushToPartner } from '../../src/lib/push';
import { toast } from '../../src/store/toast';
import { Village } from '../../src/components/refuge/Village';
import { SAY_MAX, useVillagePresence } from '../../src/lib/villagePresence';
import { AvatarCreator } from '../../src/components/refuge/AvatarCreator';
import { StarterPicker } from '../../src/components/refuge/StarterPicker';
import { VisitModal } from '../../src/components/refuge/VisitModal';
import { MarketModal, InfoModal, OurMarketModal } from '../../src/components/refuge/MarketModal';
import { RefugeView } from '../../src/components/refuge/RefugeView';
import { HouseModal } from '../../src/components/refuge/HouseModal';
import { TILE, ROWS } from '../../src/components/refuge/VillageScene';
import {
  marketOpen,
  vendorIsLady,
  localStartOptions,
  normalizeLook,
  randomLook,
  type Look,
  type CareKind,
  type CareResult,
  type FeedResult,
  type GoodId,
  type HarvestResult,
  type SellResult,
  type FoodId,
  type ShopResult,
  type RefugeAnimal,
  type RefugeRow,
  type RefugeStart,
  type RefugeVisit,
  type Species,
  type Vote,
} from '../../src/lib/refuge';
import { t as tt, useT } from '../../src/i18n';
import { longDate, timeOf } from '../../src/i18n/format';

function isNight(timezone?: string | null) {
  let h = new Date().getHours();
  if (timezone) {
    try {
      h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    } catch {
      // fuseau inconnu : l'heure du téléphone
    }
  }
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
  const { width, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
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
  const [refugeOpen, setRefugeOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [market, setMarket] = useState(false);
  const [panel, setPanel] = useState<'board' | 'ourMarket' | 'house' | null>(null);
  const [night, setNight] = useState(isNight());
  // Les animaux ne dorment que s'il fait nuit chez vous deux : sinon ils
  // dormiraient sur un écran et marcheraient sur l'autre.
  const [asleep, setAsleep] = useState(false);
  const myZone = profile?.timezone;
  const theirZone = partner?.timezone ?? myZone;
  useEffect(() => {
    const check = () => {
      setNight(isNight());
      setAsleep(isNight(myZone) && isNight(theirZone));
    };
    check();
    const every = setInterval(check, 30000);
    return () => clearInterval(every);
  }, [myZone, theirZone]);
  // Choix du premier compagnon (à deux). `legacy` : batch30 pas encore installé.
  const [startState, setStartState] = useState<(RefugeStart & { legacy?: boolean }) | null>(null);
  const [giftOpened, setGiftOpened] = useState<boolean | null>(null);
  const giftKey = couple ? `fil_rf_gift_${couple.id}` : '';

  useEffect(() => {
    if (!giftKey) return;
    AsyncStorage.getItem(giftKey)
      .then((v) => setGiftOpened(v === '1'))
      .catch(() => setGiftOpened(false));
  }, [giftKey]);

  const myLook = profile ? looks[profile.id] ?? null : null;
  const theirLook = partner ? looks[partner.id] ?? null : null;
  const village = useVillagePresence(couple?.id, profile?.id);
  // Parler dans le village : bulles éphémères au-dessus des têtes.
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const sayIt = () => {
    if (!chatDraft.trim()) return;
    village.say(chatDraft);
    setChatDraft('');
  };

  const loadAll = useCallback(async () => {
    if (!couple || !profile) return;
    const ids = [profile.id, partner?.id].filter(Boolean) as string[];
    const [r, a, av] = await Promise.all([
      supabase.from('refuge').select('*').eq('couple_id', couple.id).maybeSingle(),
      supabase.from('refuge_animals').select('*').eq('couple_id', couple.id).order('adopted_at').order('id'),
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

    if (!r.data) {
      // Pas encore de refuge : le tirage du premier compagnon (et, si le délai
      // de 4 h est passé, le serveur ouvre le refuge tout seul).
      const st = await supabase.rpc('rf_start_state');
      if (st.error) {
        setStartState((cur) =>
          cur ?? {
            couple_id: couple.id,
            options: localStartOptions(),
            picks: {},
            first_by: null,
            first_at: null,
            created_at: new Date().toISOString(),
            legacy: true,
          },
        );
      } else {
        const again = await supabase.from('refuge').select('*').eq('couple_id', couple.id).maybeSingle();
        if (again.data) {
          setRefuge(again.data as RefugeRow);
          const a2 = await supabase.from('refuge_animals').select('*').eq('couple_id', couple.id).order('adopted_at').order('id');
          setAnimals((a2.data as RefugeAnimal[]) ?? []);
        }
        setStartState(st.data as RefugeStart);
      }
    }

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
      .channel(`refuge-${couple.id}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge_animals', filter: `couple_id=eq.${couple.id}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge', filter: `couple_id=eq.${couple.id}` }, () => loadAll())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'refuge_visits', filter: `couple_id=eq.${couple.id}` }, (p) => {
        setVisit((cur) => (cur && cur.id === (p.new as RefugeVisit).id ? (p.new as RefugeVisit) : cur));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge_avatars' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refuge_start', filter: `couple_id=eq.${couple.id}` }, () => loadAll())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [couple, loadAll]);

  // L'onglet reste monté : on recharge en y revenant (graines gagnées ailleurs dans l'app).
  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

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
    // Ancien mode (batch30 absent) : on ouvre directement.
    if (!startState || startState.legacy) {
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
      return;
    }

    const theirsBefore = partner ? startState.picks[partner.id] : undefined;
    const { data, error } = await supabase.rpc('rf_pick', { p_species: species, p_name: name });
    if (error) {
      Alert.alert(t('common.oops'), error.message);
      return;
    }
    setStartState(data as RefugeStart);
    const me = profile?.display_name ?? '';
    const a = tt(`refuge.species.${species}.a`);
    if (!partner) {
      // rien à prévenir
    } else if (theirsBefore?.species === species) {
      pushToPartner(partner.id, tt('refuge.push.startTitle'), tt('refuge.push.startBody', { name: me, A: a }), 'refuge');
    } else if (theirsBefore) {
      pushToPartner(partner.id, tt('refuge.push.pickTitle'), tt('refuge.push.pickOtherBody', { name: me, a }), 'refuge');
    } else {
      pushToPartner(partner.id, tt('refuge.push.pickTitle'), tt('refuge.push.pickBody', { name: me, a }), 'refuge');
    }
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

  /** Nourrir ou câliner un animal (le bonheur est calculé côté serveur). */
  const care = async (animal: RefugeAnimal, kind: CareKind) => {
    const label = animal.name || t(`refuge.species.${animal.species}.name`);
    const { data, error } = await supabase.rpc('rf_care', { p_animal: animal.id, p_kind: kind });
    if (error) {
      // batch31 pas encore installé : le câlin reste une simple animation.
      if (kind === 'feed') toast(t('refuge.missingDb'));
      return false;
    }
    const res = data as CareResult;
    if (res.animal) setAnimals((list) => list.map((a) => (a.id === res.animal.id ? { ...a, ...res.animal } : a)));
    if (!res.ok) {
      if (kind === 'feed' && res.next_at) {
        toast(t('refuge.care.fedCooldown', { name: label, time: timeOf(res.next_at) }));
      } else if (res.next_at) {
        toast(t('refuge.care.petCooldown', { name: label, time: timeOf(res.next_at) }));
      }
      return false;
    }
    const msg =
      kind === 'feed'
        ? t('refuge.care.fedToast', { name: label, n: res.gain ?? 0 })
        : t('refuge.care.pettedToast', { name: label, n: res.gain ?? 0 });
    toast(res.together ? `${msg} · ${t('refuge.care.together')}` : msg);
    return true;
  };

  const nameAnimal = async (id: string, name: string) => {
    await supabase.rpc('rf_name', { p_animal: id, p_name: name });
    loadAll();
  };

  /** Les graines et le garde-manger reviennent du serveur après chaque achat. */
  const applyShop = (res: { seeds?: number; pantry?: RefugeRow['pantry']; goods?: RefugeRow['goods'] }) =>
    setRefuge((r) =>
      r
        ? {
            ...r,
            seeds: res.seeds ?? r.seeds,
            pantry: res.pantry ?? r.pantry,
            goods: res.goods ?? r.goods,
          }
        : r,
    );

  /** Récolter ce que donne un animal (œuf, laine, lard). */
  const harvest = async (animal: RefugeAnimal) => {
    const label = animal.name || t(`refuge.species.${animal.species}.name`);
    const { data, error } = await supabase.rpc('rf_harvest', { p_animal: animal.id });
    if (error) {
      toast(t('refuge.shop.missingDb'));
      return;
    }
    const res = data as HarvestResult;
    applyShop(res);
    if (res.ok && res.good) {
      toast(t('refuge.goods.collected', { name: label, good: t(`refuge.goods.${res.good}.name`) }));
    } else if (res.reason === 'cooldown' && res.next_at) {
      toast(t('refuge.goods.cooldown', { name: label, date: longDate(res.next_at), time: timeOf(res.next_at) }));
    } else if (res.reason === 'sad') {
      toast(t('refuge.goods.sad', { name: label }));
    }
  };

  /** Ranger une photo du refuge dans notre maison (stockage, dossier « refuge »). */
  const capture = async (b64: string) => {
    if (!couple) return;
    const { error } = await supabase.storage
      .from('photos')
      .upload(`${couple.id}/refuge/${Date.now()}.jpg`, decode(b64), { contentType: 'image/jpeg' });
    if (error) {
      toast(t('refuge.view.captureFail'));
      throw error;
    }
    toast(t('refuge.view.captured'));
  };

  /** Vendre un produit à notre marché. */
  const sell = async (good: GoodId) => {
    const { data, error } = await supabase.rpc('rf_sell', { p_good: good, p_qty: 1 });
    if (error) {
      toast(t('refuge.shop.missingDb'));
      return;
    }
    const res = data as SellResult;
    applyShop(res);
    if (res.ok) toast(t('refuge.ourMarket.sold', { n: res.earned ?? 0 }));
  };

  const buy = async (food: FoodId) => {
    const { data, error } = await supabase.rpc('rf_buy', { p_food: food, p_qty: 1 });
    if (error) {
      toast(t('refuge.shop.missingDb'));
      return;
    }
    const res = data as ShopResult;
    applyShop(res);
    toast(
      res.ok
        ? t('refuge.shop.bought', { food: t(`refuge.food.${food}`) })
        : res.reason === 'closed'
          ? t('refuge.vendor.closedTitle')
          : t('refuge.shop.noSeeds'),
    );
  };

  const feed = async (animal: RefugeAnimal, food: FoodId | null): Promise<boolean> => {
    if (!food) return care(animal, 'feed'); // batch32 pas encore installé
    const label = animal.name || t(`refuge.species.${animal.species}.name`);
    const { data, error } = await supabase.rpc('rf_feed', { p_animal: animal.id, p_food: food });
    if (error) {
      toast(t('refuge.shop.missingDb'));
      return false;
    }
    const res = data as FeedResult;
    applyShop(res);
    if (res.animal) setAnimals((list) => list.map((a) => (a.id === res.animal.id ? { ...a, ...res.animal } : a)));
    if (!res.ok) {
      if (res.reason === 'cooldown' && res.next_at) toast(t('refuge.care.fedCooldown', { name: label, time: timeOf(res.next_at) }));
      return false;
    }
    const msg = res.loved
      ? t('refuge.shop.lovedToast', { name: label, n: res.gain ?? 0 })
      : t('refuge.care.fedToast', { name: label, n: res.gain ?? 0 });
    toast(res.together ? `${msg} · ${t('refuge.care.together')}` : msg);
    return true;
  };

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

  // 2) Puis le premier compagnon (cadeau surprise, choix à deux).
  if (!refuge) {
    if (!startState || giftOpened === null || !profile) {
      return (
        <Screen>
          <ActivityIndicator color={colors.encre} style={{ marginTop: 120 }} />
        </Screen>
      );
    }
    return (
      <Screen>
        <BackBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/games'))} />
        <StarterPicker
          state={startState}
          myId={profile.id}
          partnerName={partnerName}
          hasPartner={!!partner && !startState.legacy}
          revealed={giftOpened}
          onReveal={() => {
            setGiftOpened(true);
            if (giftKey) AsyncStorage.setItem(giftKey, '1').catch(() => {});
          }}
          onPick={start}
        />
      </Screen>
    );
  }

  const daysToNext = Math.max(0, Math.ceil((Date.parse(refuge.next_visit_at) - Date.now()) / 86400000));
  const waiting = visit?.status === 'waiting' ? visit : null;

  // Le village remplit tout l'écran : forêt au-dessus, prairie sous l'enclos
  // (là où passe la barre d'onglets).
  const tileH = TILE * (width / 360);
  const totalRows = Math.ceil(screenH / tileH);
  const extraTop = Math.max(0, Math.floor((screenH - tabSpace) / tileH) - ROWS);
  const extraBottom = Math.max(0, totalRows - ROWS - extraTop);

  return (
    <Screen background={night ? '#1B1B3A' : '#7cc86a'} edges={[]}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Village
          width={width}
          night={night}
          asleep={asleep}
          extraTop={extraTop}
          extraBottom={extraBottom}
          me={{ look: myLook, name: t('common.you'), pos: village.me, said: village.said.me }}
          partner={{ look: theirLook, name: partnerName, pos: village.partner, here: village.partnerHere, said: village.said.partner }}
          onWalk={village.moveTo}
          animals={animals}
          visit={waiting}
          onHouse={() => setPanel('house')}
          onMarket={() => setMarket(true)}
          marketOpen={marketOpen()}
          onOurMarket={() => setPanel('ourMarket')}
          onRefuge={() => {
            setPicked(null);
            setRefugeOpen(true);
          }}
          onBoard={() => setPanel('board')}
          boardAlert={!!waiting}
          onMe={() => setEditing(true)}
          onVisitor={() => setShowVisit(true)}
          onPet={(a) => {
            setPicked(a.id);
            setRefugeOpen(true);
          }}
        />
      </View>
      <View style={[styles.hud, { top: insets.top + spacing.xs }]} pointerEvents="box-none">
        <BackBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/games'))} floating />
        <View style={styles.hudRight}>
          <View style={styles.pill}>
            <Text style={styles.pillTxt}>🌱 {refuge.seeds ?? 0}</Text>
          </View>
          <View style={styles.pill}>
            <Text style={styles.pillTxt}>🐾 {animals.length}</Text>
          </View>
        </View>
      </View>

      {myLook ? (
        <Pressable
          onPress={() => setChatOpen(true)}
          style={[styles.talkBtn, { bottom: tabSpace + spacing.sm }]}
          accessibilityRole="button"
          accessibilityLabel={t('refuge.talk.button')}
        >
          <Text style={styles.talkIcon}>💬</Text>
          <Text style={styles.talkTxt}>{t('refuge.talk.button')}</Text>
        </Pressable>
      ) : null}

      <Modal visible={chatOpen} transparent animationType="fade" onRequestClose={() => setChatOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={{ flex: 1 }} onPress={() => setChatOpen(false)} accessibilityLabel={t('common.close')} />
          <View style={[styles.talkBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
            <Text style={styles.talkHint}>{t('refuge.talk.hint')}</Text>
            <View style={styles.talkRow}>
              <TextInput
                value={chatDraft}
                onChangeText={setChatDraft}
                placeholder={t('refuge.talk.placeholder')}
                placeholderTextColor="rgba(251,246,239,0.55)"
                maxLength={SAY_MAX}
                autoFocus
                returnKeyType="send"
                blurOnSubmit={false}
                onSubmitEditing={sayIt}
                style={styles.talkInput}
              />
              <Pressable
                onPress={sayIt}
                disabled={!chatDraft.trim()}
                style={[styles.talkSend, !chatDraft.trim() && { opacity: 0.4 }]}
                accessibilityRole="button"
                accessibilityLabel={t('common.send')}
              >
                <Text style={styles.talkSendTxt}>↑</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <InfoModal visible={panel === 'board'} onClose={() => setPanel(null)} title={t('refuge.board.title')}>
        {waiting ? (
          <Pressable
            onPress={() => {
              setPanel(null);
              setShowVisit(true);
            }}
            style={styles.banner}
          >
            <Text style={styles.bannerTxt}>
              {t('refuge.visit.banner', { A: t(`refuge.species.${waiting.species}.A`) })}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.hint}>
            {daysToNext <= 0 ? t('refuge.nextSoon') : t('refuge.nextIn', { count: daysToNext })}
          </Text>
        )}
        <Text style={styles.tip}>• {t('refuge.walkHint')}</Text>
        <Text style={styles.tip}>• {t('refuge.care.tip')}</Text>
        <Text style={styles.tip}>• {t('refuge.board.seedsTip')}</Text>
      </InfoModal>

      <OurMarketModal
        visible={panel === 'ourMarket'}
        onClose={() => setPanel(null)}
        seeds={refuge.seeds ?? 0}
        goods={refuge.goods ?? {}}
        onSell={sell}
      />

      {couple && profile ? (
        <HouseModal
          visible={panel === 'house'}
          onClose={() => setPanel(null)}
          coupleId={couple.id}
          myId={profile.id}
          onOpenCapsules={() => {
            setPanel(null);
            router.push('/notes');
          }}
          pantry={refuge.pantry ?? {}}
          goods={refuge.goods ?? {}}
        />
      ) : null}

      <MarketModal
        visible={market}
        onClose={() => setMarket(false)}
        seeds={refuge.seeds ?? 0}
        pantry={refuge.pantry ?? {}}
        open={marketOpen()}
        lady={vendorIsLady()}
        onBuy={buy}
      />

      <RefugeView
        visible={refugeOpen}
        onClose={() => setRefugeOpen(false)}
        animals={animals}
        pantry={refuge.pantry ?? null}
        night={night}
        asleep={asleep}
        bus={village.bus}
        selectedId={picked}
        onSelect={setPicked}
        onPet={(a) => care(a, 'pet')}
        onFeed={feed}
        onHarvest={harvest}
        onRename={(a, n) => nameAnimal(a.id, n)}
        onCapture={capture}
        onGoMarket={() => {
          setRefugeOpen(false);
          setTimeout(() => setMarket(true), 400);
        }}
      />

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

const styles = StyleSheet.create({
  talkBtn: {
    position: 'absolute',
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f3ece1',
    borderWidth: 2,
    borderColor: '#26203a',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#26203a',
    shadowOpacity: 0.3,
    shadowRadius: 0,
    shadowOffset: { width: 2, height: 2 },
  },
  talkIcon: { fontSize: 16 },
  talkTxt: { fontFamily: fonts.bodyBold, fontSize: 14, color: '#1B1B3A' },
  talkBar: {
    backgroundColor: 'rgba(27,27,58,0.94)',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: 6,
  },
  talkHint: { fontFamily: fonts.bodyMedium, fontSize: 12, color: 'rgba(251,246,239,0.7)' },
  talkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  talkInput: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(251,246,239,0.12)',
    color: '#FBF6EF',
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
  },
  talkSend: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F0A35E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  talkSendTxt: { fontFamily: fonts.bodyBold, fontSize: 20, color: '#1B1B3A' },
  hudRight: { flexDirection: 'row', gap: 6 },
  hud: {
    position: 'absolute',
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
  joyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  joyIcon: { fontSize: 14 },
  joyTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(27,27,58,0.12)', overflow: 'hidden' },
  joyFill: { height: 8, borderRadius: 4 },
  careRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  careBtn: {
    backgroundColor: colors.creme,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  careTxt: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.encre },
  nameInput: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.encre,
    borderBottomWidth: 1,
    borderBottomColor: colors.ambre,
    paddingVertical: 2,
  },
});
