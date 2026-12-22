import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Keyboard,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { encode as b64encode, decode as b64decode } from 'base64-arraybuffer';
import {
  EmptyState,
  Input,
  Screen,
  ScreenHeader,
  ThemedText,
} from '../../src/components/ui';
import { colors } from '../../src/theme/colors';
import { fonts, radius, spacing } from '../../src/theme/typography';
import { useCoupleTable } from '../../src/hooks/useCoupleTable';
import { useAuth } from '../../src/store/auth';
import { useTabBarSpace } from '../../src/theme/tabBar';
import { supabase } from '../../src/lib/supabase';
import type { Message, SavedGif } from '../../src/types/db';
import { BUILTIN_GIFS, gifSource } from '../../src/lib/gifs';
import { privateMedia, useSignedMedia } from '../../src/lib/privateMedia';
import { askTranslateConsent } from '../../src/lib/translateConsent';
import { needsTranslation, readerLang, translateText } from '../../src/lib/translate';
import { useFocusEffect } from 'expo-router';
import { MessagesSkeleton } from '../../src/components/Skeleton';
import { scheduleMissYouReminder } from '../../src/lib/missYouReminder';
import { markSeen } from '../../src/lib/homeBadges';
import { useBadgeRefresh } from '../../src/store/badges';
import { sendAttention } from '../../src/lib/nudges';
import { pushToPartner } from '../../src/lib/push';
import { toast } from '../../src/store/toast';
import { VoiceRecorder } from '../../src/components/VoiceRecorder';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { HoldToTalk } from '../../src/components/chat/HoldToTalk';
import { VoiceOverlay, zoneAt, type VoiceLive } from '../../src/components/chat/VoiceOverlay';
import { VoiceBubble } from '../../src/components/chat/VoiceBubble';
import { KeyboardIcon, PlusIcon, SmileIcon, VoiceIcon } from '../../src/components/chat/ComposerIcons';
import { isVoiceNote, uploadVoiceNote, voiceSeconds } from '../../src/lib/voiceNote';
import { StickerPicker } from '../../src/components/chat/StickerPicker';
import { Sticker } from '../../src/components/chat/Sticker';
import { isSticker, stickerCode, stickerValue } from '../../src/lib/stickers';
import { usePartnerPresence } from '../../src/hooks/usePartnerPresence';
import { TypingBubble } from '../../src/components/TypingBubble';
import { lang, useT } from '../../src/i18n';

/** Image vide affichée le temps de signer l'URL d'une photo de l'album. */
const BLANK_IMAGE =
  'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const MSG_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

/**
 * Message supprimé : on garde la ligne (pour que la conversation reste
 * lisible et que ta moitié voie qu'un message a été retiré) mais on efface
 * son contenu. Le marqueur se met dans `image_url`, déjà libre pour ce type
 * de valeur (« photo:… », « builtin:… »).
 */
const DELETED_MARK = 'deleted';

type MsgAnim = 'send' | 'receive' | 'none';

/**
 * Rangée de message, animée comme dans Messages sur iPhone :
 *  - 'send'    : ta bulle part du champ de saisie et s'envole jusqu'à sa place
 *                (on mesure la distance réelle entre le champ et la bulle) ;
 *  - 'receive' : la bulle de ta moitié surgit depuis son coin bas-gauche ;
 *  - 'none'    : message déjà là à l'ouverture → affiché sans animation.
 */
function MsgRow({
  mine,
  anim,
  fromY,
  children,
}: {
  mine: boolean;
  anim: MsgAnim;
  /** Position verticale (écran) du champ de saisie, pour l'animation d'envoi. */
  fromY?: () => number;
  children: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(anim === 'none' ? 1 : 0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(anim === 'send' ? 0 : 1)).current;
  const rowRef = useRef<View>(null);
  const started = useRef(false);

  const fly = (distance: number) => {
    if (started.current) return;
    started.current = true;
    ty.setValue(distance);
    shown.setValue(1);
    Animated.parallel([
      Animated.spring(ty, { toValue: 0, friction: 10, tension: 65, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    if (anim === 'receive') {
      Animated.spring(v, { toValue: 1, friction: 8, tension: 70, useNativeDriver: true }).start();
    }
    if (anim === 'send') {
      // Filet de sécurité : si la mesure n'arrive pas, on anime quand même.
      const t = setTimeout(() => fly(48), 120);
      return () => clearTimeout(t);
    }
    // L'animation ne se joue qu'une fois, à l'apparition de la bulle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onLayout = () => {
    if (anim !== 'send' || started.current) return;
    const from = fromY?.() ?? 0;
    const node: any = rowRef.current;
    if (!from || !node?.measureInWindow) return;
    node.measureInWindow((_x: number, y: number) => {
      // Distance entre la bulle (sa place finale) et le champ de saisie.
      fly(Math.max(24, Math.min(700, from - y)));
    });
  };

  const scale = v.interpolate({
    inputRange: [0, 1],
    outputRange: [anim === 'send' ? 0.86 : 0.8, 1],
  });
  const opacity =
    anim === 'send'
      ? shown
      : v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const translateY =
    anim === 'send' ? ty : v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  return (
    <Animated.View
      ref={rowRef}
      onLayout={onLayout}
      style={[
        styles.bubbleRow,
        {
          justifyContent: mine ? 'flex-end' : 'flex-start',
          opacity,
          transformOrigin: mine ? 'right bottom' : 'left bottom',
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export default function Messages() {
  const t = useT();
  const tabSpace = useTabBarSpace();
  // Clavier ouvert : il recouvre la barre d'onglets, le champ se colle au
  // clavier. Clavier fermé : le champ se pose juste au-dessus de la barre.
  // Hauteur du clavier, suivie à la main : le KeyboardAvoidingView calculait
  // mal sa marge sous la barre flottante et le champ restait caché derrière
  // le clavier pendant qu'on écrivait.
  const [keyboardH, setKeyboardH] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      if (ios) LayoutAnimation.configureNext(LayoutAnimation.create(e.duration || 250, 'keyboard', 'opacity'));
      setKeyboardH(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      if (ios) LayoutAnimation.configureNext(LayoutAnimation.create(e.duration || 250, 'keyboard', 'opacity'));
      setKeyboardH(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const { rows, loading } = useCoupleTable<Message>('messages', 'created_at', false, 4000);
  const { rows: savedGifs } = useCoupleTable<SavedGif>('saved_gifs', 'created_at', false);
  const couple = useAuth((s) => s.couple);
  const profile = useAuth((s) => s.profile);
  const partner = useAuth((s) => s.partner);
  const [text, setText] = useState('');
  const [gifOpen, setGifOpen] = useState(false);
  const [tab, setTab] = useState<'mine' | 'gifs' | 'create'>('mine');
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [pending, setPending] = useState<Message[]>([]);
  const [missSending, setMissSending] = useState(false);
  const [missOpen, setMissOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  // Vocaux : mode « maintenir pour parler » et lecture (un seul lecteur pour tout l'écran).
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceSending, setVoiceSending] = useState(false);
  // Vocal enregistré, pas encore envoyé : on peut l'écouter ou le jeter.
  const [voiceDraft, setVoiceDraft] = useState<{ uri: string; seconds: number } | null>(null);
  // Écran plein « façon WeChat » pendant qu'on enregistre, et cadre de l'écran pour savoir où est le doigt.
  const [voiceLive, setVoiceLive] = useState<VoiceLive | null>(null);
  const voiceFrame = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const voicePlayer = useAudioPlayer(null);
  const voiceStatus = useAudioPlayerStatus(voicePlayer);
  const presence = usePartnerPresence();

  // ── Accusé de lecture ───────────────────────────────────────────────────
  // J'indique au serveur quand j'ai la messagerie sous les yeux ; l'app de ma
  // moitié s'en sert pour afficher « Lu à … » sous son dernier message.
  const focused = useRef(false);
  const myProfileId = profile?.id;
  const stampSeen = React.useCallback(() => {
    if (!myProfileId) return;
    supabase
      .from('profiles')
      .update({ messages_seen_at: new Date().toISOString() })
      .eq('id', myProfileId)
      .then(() => {}, () => {});
  }, [myProfileId]);

  // À l'ouverture de Messages : on marque comme lus + on efface la pastille.
  useFocusEffect(
    React.useCallback(() => {
      focused.current = true;
      markSeen('messages');
      useBadgeRefresh.getState().refresh();
      stampSeen();
      return () => {
        focused.current = false;
      };
    }, [stampSeen]),
  );

  // Quand ma moitié a-t-elle vu la conversation pour la dernière fois ?
  const partnerId = partner?.id;
  const [partnerSeenAt, setPartnerSeenAt] = useState<string | null>(
    partner?.messages_seen_at ?? null,
  );
  useEffect(() => {
    setPartnerSeenAt(partner?.messages_seen_at ?? null);
  }, [partner?.messages_seen_at]);
  useEffect(() => {
    if (!partnerId) return;
    const ch = supabase
      .channel(`seen-${partnerId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${partnerId}` },
        (payload) => {
          const at = (payload.new as { messages_seen_at?: string | null }).messages_seen_at;
          if (at) setPartnerSeenAt(at);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [partnerId]);

  // Position du champ de saisie à l'écran : point de départ de la bulle envoyée.
  const composerRef = useRef<View>(null);
  const composerY = useRef(0);
  const measureComposer = () => {
    const node: any = composerRef.current;
    node?.measureInWindow?.((_x: number, y: number) => {
      if (y > 0) composerY.current = y;
    });
  };

  const notLinked = () =>
    Alert.alert(t('messages.notLinkedTitle'), t('messages.notLinkedBody'));

  // Cœur du header : ouvre un petit choix (texte rapide ou message vocal).
  const openMiss = () => {
    if (!couple || !profile || !partner) return notLinked();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMissOpen(true);
  };

  // Envoi rapide « Tu me manques » (texte) → notification à ta moitié.
  const sendMissYou = async () => {
    if (missSending) return;
    if (!couple || !profile || !partner) return notLinked();
    setMissOpen(false);
    setMissSending(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await sendAttention({
        coupleId: couple.id, fromId: profile.id, fromName: profile.display_name,
        toId: partner.id, message: 'Tu me manques',
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(t('messages.missYouSentToast'));
    } catch {
      Alert.alert(t('common.oops'), t('messages.sendFailed'));
    } finally {
      setMissSending(false);
    }
  };

  // Message vocal personnalisé pour accompagner le « Tu me manques ».
  const openRecorder = () => {
    if (!couple || !profile || !partner) return notLinked();
    setMissOpen(false);
    setRecorderOpen(true);
  };

  // Un message optimiste « correspond » à un vrai message serveur (même auteur,
  // même texte, à quelques secondes près) → on retire alors le doublon local.
  const matched = (tm: Message) =>
    rows.some((r) => r.author_id === tm.author_id && r.body === tm.body &&
      Math.abs(new Date(r.created_at).getTime() - new Date(tm.created_at).getTime()) < 20000);

  useEffect(() => {
    setPending((p) => p.filter((tm) => !matched(tm)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const display = React.useMemo(() => [...pending.filter((tm) => !matched(tm)), ...rows], [pending, rows]);

  // Mon message le plus récent : c'est lui qui porte « Distribué » / « Lu à … ».
  const lastMineId = display.find((m) => m.author_id === profile?.id)?.id;
  const receiptFor = (m: Message): string => {
    if (m.id.startsWith('temp-')) return t('messages.receiptSending');
    if (partnerSeenAt && new Date(partnerSeenAt).getTime() >= new Date(m.created_at).getTime()) {
      return t('messages.receiptRead', { time: formatTime(partnerSeenAt) });
    }
    return t('messages.receiptDelivered');
  };

  // Rappel doux « ça fait 2 jours » : reprogrammé selon le dernier message.
  useEffect(() => {
    if (loading) return;
    const last = rows[0]?.created_at ? new Date(rows[0].created_at) : null;
    scheduleMissYouReminder(last, partner?.display_name);
  }, [rows, loading, partner?.display_name]);

  // Traduction : langue de lecture (appareil) + état par message.
  const reader = React.useMemo(() => readerLang(), []);
  const [tr, setTr] = useState<
    Record<string, { text?: string; loading?: boolean; shown?: boolean }>
  >({});

  const toggleTranslate = async (m: Message) => {
    if (!m.body) return;
    const cur = tr[m.id];
    if (cur?.shown) {
      setTr((s) => ({ ...s, [m.id]: { ...cur, shown: false } }));
      return;
    }
    if (cur?.text !== undefined || cur?.loading) {
      setTr((s) => ({ ...s, [m.id]: { ...cur, shown: true } }));
      return;
    }
    // Le texte part chez un service externe : on demande l'accord une fois.
    if (!(await askTranslateConsent())) return;
    setTr((s) => ({ ...s, [m.id]: { loading: true, shown: true } }));
    const out = await translateText(m.body, reader);
    setTr((s) => ({ ...s, [m.id]: { text: out ?? '', loading: false, shown: true } }));
  };

  const msgById = React.useMemo(() => {
    const m: Record<string, Message> = {};
    for (const r of rows) m[r.id] = r;
    return m;
  }, [rows]);

  // ── Animations d'arrivée ────────────────────────────────────────────────
  // Seuls les messages apparus APRÈS l'ouverture de l'écran sont animés.
  const openedAt = useRef(Date.now()).current;
  // Textes déjà animés via leur bulle provisoire : quand la vraie ligne
  // serveur la remplace, on ne rejoue pas l'animation.
  const animatedBodies = useRef(new Set<string>()).current;
  const animFor = (m: Message, mine: boolean): MsgAnim => {
    if (m.id.startsWith('temp-')) return 'send';
    if (new Date(m.created_at).getTime() < openedAt - 2000) return 'none';
    if (mine && m.body && animatedBodies.has(m.body)) return 'none';
    return mine ? 'send' : 'receive';
  };

  // ── « En train d'écrire… » ──────────────────────────────────────────────
  // Signal éphémère entre les deux téléphones (rien n'est enregistré en base).
  const [partnerTyping, setPartnerTyping] = useState(false);
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingOff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const coupleId = couple?.id;
  const myId = profile?.id;
  useEffect(() => {
    if (!coupleId || !myId) return;
    const ch = supabase
      .channel(`typing-${coupleId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.from === myId) return;
        if (typingOff.current) clearTimeout(typingOff.current);
        if (payload?.on) {
          setPartnerTyping(true);
          // Sans nouvelles pendant 5 s, on considère qu'elle/il a arrêté.
          typingOff.current = setTimeout(() => setPartnerTyping(false), 5000);
        } else {
          setPartnerTyping(false);
        }
      })
      .subscribe();
    typingChannel.current = ch;
    return () => {
      if (typingOff.current) clearTimeout(typingOff.current);
      typingChannel.current = null;
      supabase.removeChannel(ch);
    };
  }, [coupleId, myId]);

  const signalTyping = (on: boolean) => {
    const ch = typingChannel.current;
    if (!ch || !myId) return;
    const now = Date.now();
    // Au plus un signal toutes les 2 s pendant la frappe.
    if (on && now - lastTypingSent.current < 2000) return;
    lastTypingSent.current = on ? now : 0;
    ch.send({ type: 'broadcast', event: 'typing', payload: { from: myId, on } }).catch(() => {});
  };

  const onChangeDraft = (v: string) => {
    setText(v);
    signalTyping(v.trim().length > 0);
  };

  // Un message de ta moitié vient d'arriver : elle/il n'écrit plus — et si
  // j'ai l'écran sous les yeux, il est lu.
  const newestId = rows[0]?.id;
  useEffect(() => {
    setPartnerTyping(false);
    if (focused.current && rows[0] && rows[0].author_id !== myProfileId) stampSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestId]);

  const send = async () => {
    const body = text.trim();
    if (!body || !couple || !profile) return;
    measureComposer();
    setText('');
    signalTyping(false);
    animatedBodies.add(body);
    const replyId = replyTo?.id ?? null;
    setReplyTo(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Affichage instantané (optimiste) avant la confirmation serveur.
    const temp: Message = {
      id: 'temp-' + Date.now(), couple_id: couple.id, author_id: profile.id,
      body, image_url: null, reactions: {}, reply_to: replyId, created_at: new Date().toISOString(),
    };
    setPending((p) => [temp, ...p]);
    const { error } = await supabase.from('messages').insert({
      couple_id: couple.id, author_id: profile.id, body, reply_to: replyId,
    });
    if (error) {
      setPending((p) => p.filter((m) => m.id !== temp.id));
      setText(body);
      Alert.alert(t('common.oops'), t('messages.notSent'));
    } else {
      pushToPartner(partner?.id, `💬 ${profile.display_name}`, body, 'message');
    }
  };

  // Fin du vocal en cours de lecture.
  useEffect(() => {
    if (voiceStatus.didJustFinish) setPlayingId(null);
  }, [voiceStatus.didJustFinish]);

  const playVoice = async (id: string, uri: string | undefined) => {
    if (!uri) return;
    if (playingId === id) {
      voicePlayer.pause();
      setPlayingId(null);
      return;
    }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      voicePlayer.replace({ uri });
      voicePlayer.play();
      setPlayingId(id);
    } catch {
      toast(t('messages.voicePlayFailed'));
    }
  };

  /** Jeter le vocal enregistré sans l'envoyer. */
  const discardVoice = () => {
    if (playingId === 'draft') {
      voicePlayer.pause();
      setPlayingId(null);
    }
    setVoiceDraft(null);
  };

  const sendDraftVoice = async () => {
    if (!voiceDraft) return;
    const { uri, seconds } = voiceDraft;
    discardVoice();
    await sendVoice(uri, seconds);
  };

  const sendSticker = async (code: string) => {
    setStickerOpen(false);
    if (!couple || !profile) return;
    measureComposer();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const replyId = replyTo?.id ?? null;
    setReplyTo(null);
    const { error } = await supabase.from('messages').insert({
      couple_id: couple.id, author_id: profile.id, body: null, image_url: stickerValue(code), reply_to: replyId,
    });
    if (error) Alert.alert(t('common.oops'), t('messages.notSent'));
    else pushToPartner(partner?.id, `💬 ${profile.display_name}`, t('messages.pushSticker'), 'message');
  };

  const sendVoice = async (uri: string, seconds: number) => {
    if (!couple || !profile) return;
    setVoiceSending(true);
    measureComposer();
    const replyId = replyTo?.id ?? null;
    setReplyTo(null);
    try {
      const url = await uploadVoiceNote(couple.id, uri, seconds);
      const { error } = await supabase.from('messages').insert({
        couple_id: couple.id, author_id: profile.id, body: null, image_url: url, reply_to: replyId,
      });
      if (error) throw error;
      pushToPartner(partner?.id, `💬 ${profile.display_name}`, t('messages.pushVoice'), 'message');
    } catch {
      Alert.alert(t('common.oops'), t('messages.notSent'));
    } finally {
      setVoiceSending(false);
    }
  };

  const removeMessage = (message: Message) => {
    setActionMsg(null);
    Alert.alert(t('messages.deleteTitle'), t('messages.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          if (replyTo?.id === message.id) setReplyTo(null);
          // Un vocal : on efface aussi le fichier (sans bloquer si ça échoue).
          const media = isVoiceNote(message.image_url) ? privateMedia(message.image_url) : null;
          const { error } = await supabase
            .from('messages')
            .update({ body: null, image_url: DELETED_MARK, reactions: {} })
            .eq('id', message.id)
            .eq('author_id', profile?.id ?? '');
          if (error) Alert.alert(t('common.oops'), t('messages.deleteFailed'));
          else if (media) supabase.storage.from(media.bucket).remove([media.path]).catch(() => {});
        },
      },
    ]);
  };

  const react = async (message: Message, emoji: string) => {
    setActionMsg(null);
    await supabase.rpc('react_to_message', { p_message: message.id, p_emoji: emoji });
  };

  // Photos de l'album partagées dans la conversation : URLs signées à la demande.
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const paths = rows
      .map((m) => (m.image_url?.startsWith('photo:') ? m.image_url.slice(6) : null))
      .filter((p): p is string => !!p && photoUrls[p] === undefined);
    if (paths.length === 0) return;
    const uniq = [...new Set(paths)];
    let active = true;
    supabase.storage
      .from('photos')
      .createSignedUrls(uniq, 60 * 60)
      .then(({ data }) => {
        if (!active || !data) return;
        setPhotoUrls((prev) => {
          const next = { ...prev };
          data.forEach((d, i) => {
            // Chaîne vide = photo retirée de l'album depuis le partage.
            const p = d.path ?? uniq[i];
            if (p) next[p] = d.signedUrl ?? '';
          });
          return next;
        });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  // GIF du couple (fichiers privés) : liens temporaires.
  const mediaUrls = useSignedMedia(
    React.useMemo(
      () => [...rows.map((m) => m.image_url), ...savedGifs.map((g) => g.url)].filter((u): u is string => !!privateMedia(u)),
      [rows, savedGifs],
    ),
  );

  const previewOf = (m: Message | undefined) => {
    if (!m || m.image_url === DELETED_MARK) return t('messages.previewDeleted');
    if (m.image_url?.startsWith('photo:')) return t('messages.previewPhoto');
    if (isVoiceNote(m.image_url)) return t('messages.previewVoice');
    if (isSticker(m.image_url)) return t('messages.previewSticker');
    if (m.image_url) return t('messages.previewGif');
    return m.body ?? '';
  };

  const sendGif = async (imageUrl: string) => {
    if (!couple || !profile) return;
    await supabase.from('messages').insert({
      couple_id: couple.id,
      author_id: profile.id,
      body: null,
      image_url: imageUrl,
    });
    pushToPartner(partner?.id, `💬 ${profile.display_name}`, t('messages.pushGif'), 'message');
  };

  const sendBuiltin = async (id: string) => {
    setGifOpen(false);
    await sendGif(`builtin:${id}`);
  };

  // Ajoute un GIF à la bibliothèque « Mes GIFs » (partagée avec ta moitié).
  const saveGif = async (url: string) => {
    if (!couple || !profile) return;
    try {
      await supabase.from('saved_gifs').insert({ couple_id: couple.id, author_id: profile.id, url });
    } catch {
      // silencieux : l'envoi du GIF a déjà réussi, la sauvegarde est un bonus.
    }
  };

  // Renvoie un GIF déjà présent dans « Mes GIFs ».
  const sendSaved = async (url: string) => {
    setGifOpen(false);
    await sendGif(url);
  };

  // Importer un GIF déjà existant depuis la galerie et l'envoyer tel quel.
  const importGif = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('messages.photoAccessTitle'), t('messages.photoAccessBody'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      base64: true,
    });
    if (res.canceled || !res.assets[0]?.base64 || !couple) return;
    const asset = res.assets[0];
    const ext = (asset.uri.split('.').pop() || 'gif').toLowerCase();
    const isGif = ext === 'gif' || asset.mimeType === 'image/gif';
    setBusy(true);
    try {
      const kind = isGif ? 'gif' : ext === 'png' ? 'png' : 'jpg';
      const path = `${couple.id}/${Date.now()}.${kind}`;
      const { error } = await supabase.storage
        .from('gifs')
        .upload(path, b64decode(asset.base64!), {
          contentType: isGif ? 'image/gif' : kind === 'png' ? 'image/png' : 'image/jpeg',
        });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('gifs').getPublicUrl(path);
      await saveGif(pub.publicUrl);
      await sendGif(pub.publicUrl);
      setGifOpen(false);
    } catch (e: any) {
      Alert.alert(t('common.oops'), e?.message ?? t('messages.importFailed'));
    } finally {
      setBusy(false);
    }
  };

  const createFromPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('messages.photoAccessTitle'), t('messages.photoAccessBody'));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 8,
      quality: 1,
    });
    if (res.canceled || res.assets.length < 2) {
      if (!res.canceled) Alert.alert(t('messages.pickTwoTitle'), t('messages.pickTwoBody'));
      return;
    }
    setBusy(true);
    try {
      // Chargé à la demande (garde jpeg-js/gifenc hors du démarrage).
      const { makeGifFromPhotos } = await import('../../src/lib/makegif');
      const uris = res.assets.map((a) => a.uri);
      const bytes = await makeGifFromPhotos(uris, 500);
      const path = `${couple!.id}/${Date.now()}.gif`;
      const { error } = await supabase.storage
        .from('gifs')
        .upload(path, b64encode(bytes.buffer as ArrayBuffer), {
          contentType: 'image/gif',
        });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('gifs').getPublicUrl(path);
      await saveGif(pub.publicUrl);
      await sendGif(pub.publicUrl);
      setGifOpen(false);
    } catch (e: any) {
      Alert.alert(t('common.oops'), e?.message ?? t('messages.gifCreateFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title={t('messages.title')}
        subtitle={presence ? (presence.online ? t('messages.online') : presence.text) : undefined}
        right={
          <Pressable
            onPress={openMiss}
            disabled={missSending}
            style={[styles.missBtn, missSending && { opacity: 0.5 }]}
            accessibilityLabel={t('messages.missA11y')}
          >
            <Text style={styles.missHeart}>🤍</Text>
          </Pressable>
        }
      />
      {/* Clavier fermé : le champ se pose au-dessus de la barre d'onglets.
          Clavier ouvert : il se colle au clavier (sur Android, la fenêtre se
          redimensionne déjà toute seule). */}
      <View style={{ flex: 1, paddingBottom: keyboardH > 0 ? (Platform.OS === 'ios' ? keyboardH : 0) : tabSpace }}>
        {loading && display.length === 0 ? (
          <MessagesSkeleton />
        ) : display.length === 0 ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyState
              emoji="💬"
              title={t('messages.emptyTitle')}
              subtitle={t('messages.emptySubtitle')}
            />
          </View>
        ) : (
          <FlatList
            data={display}
            keyExtractor={(m) => m.id}
            inverted
            // Liste inversée : l'en-tête s'affiche tout en bas, sous le dernier message.
            ListHeaderComponent={partnerTyping ? <TypingBubble /> : null}
            // Peu de messages : ils se rangent en HAUT de l'écran et la
            // conversation descend, comme dans Messages (liste inversée →
            // « flex-end » correspond au haut).
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'flex-end',
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.md,
              gap: 4,
            }}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const mine = item.author_id === profile?.id;
              // « photo:<chemin> » = photo de l'album partagée (bucket privé → URL signée).
              const albumPath = item.image_url?.startsWith('photo:') ? item.image_url.slice(6) : null;
              const photoGone = albumPath !== null && photoUrls[albumPath] === '';
              const deleted = item.image_url === DELETED_MARK || photoGone;
              const voice = !deleted && isVoiceNote(item.image_url);
              const sticker = !deleted && isSticker(item.image_url);
              const src = deleted || voice || sticker
                ? null
                : albumPath
                ? { uri: photoUrls[albumPath] ?? BLANK_IMAGE }
                : privateMedia(item.image_url)
                ? { uri: mediaUrls[item.image_url!] ?? BLANK_IMAGE }
                : item.image_url
                  ? gifSource(item.image_url)
                  : null;
              const reactionEmojis = Object.values(item.reactions ?? {});
              const repliedTo = item.reply_to ? msgById[item.reply_to] : undefined;
              return (
                <MsgRow mine={mine} anim={animFor(item, mine)} fromY={() => composerY.current}>
                  <Pressable
                    onLongPress={() => {
                      if (item.image_url !== DELETED_MARK) setActionMsg(item);
                    }}
                    delayLongPress={250}
                    style={{ maxWidth: '86%' }}
                  >
                    {/* Extrait du message auquel on répond */}
                    {item.reply_to ? (
                      <View
                        style={[
                          styles.replySnippet,
                          { alignSelf: mine ? 'flex-end' : 'flex-start' },
                        ]}
                      >
                        <Text style={styles.replySnippetText} numberOfLines={1}>
                          ↩︎ {previewOf(repliedTo)}
                        </Text>
                      </View>
                    ) : null}

                    <View
                      style={[
                        { alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '100%' },
                        reactionEmojis.length > 0 && { marginBottom: 8 },
                      ]}
                    >
                      {deleted ? (
                        <View style={styles.deletedBubble}>
                          <Text style={styles.deletedText}>
                            {photoGone
                              ? t('messages.photoRemoved')
                              : mine
                                ? t('messages.youDeleted')
                                : t('messages.partnerDeleted', { name: partner?.display_name ?? t('common.partner') })}
                          </Text>
                        </View>
                      ) : voice ? (
                        <VoiceBubble
                          mine={mine}
                          seconds={voiceSeconds(item.image_url!)}
                          playing={playingId === item.id}
                          loading={!mediaUrls[item.image_url!]}
                          time={formatTime(item.created_at)}
                          onPress={() => playVoice(item.id, mediaUrls[item.image_url!])}
                          onLongPress={() => setActionMsg(item)}
                        />
                      ) : sticker ? (
                        <View style={styles.gifWrap}>
                          <Sticker code={stickerCode(item.image_url!)} size={124} />
                          <Text style={[styles.gifTime, { color: colors.texteGris }]}>
                            {formatTime(item.created_at)}
                          </Text>
                        </View>
                      ) : src ? (
                        <View style={styles.gifWrap}>
                          <Image source={src} style={styles.gif} contentFit="cover" />
                          <Text style={[styles.gifTime, { color: colors.texteGris }]}>
                            {formatTime(item.created_at)}
                          </Text>
                        </View>
                      ) : (
                        <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                          <Text style={[styles.body, { color: mine ? colors.creme : colors.encre }]}>
                            {item.body}
                          </Text>
                          <Text style={[styles.time, { color: mine ? 'rgba(251,246,239,0.7)' : colors.texteGris }]}>
                            {formatTime(item.created_at)}
                          </Text>
                        </View>
                      )}

                      {/* Réaction ancrée au coin bas-droit de la bulle */}
                      {reactionEmojis.length > 0 ? (
                        <View style={styles.reactionBadge}>
                          {reactionEmojis.map((e, i) => (
                            <Text key={i} style={styles.reactionEmoji}>{e}</Text>
                          ))}
                        </View>
                      ) : null}
                    </View>

                    {/* Traduction (si le message n'est pas déjà dans ta langue) */}
                    {item.body && needsTranslation(item.body, reader) ? (
                      <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '100%' }}>
                        <Pressable onPress={() => toggleTranslate(item)} hitSlop={6}>
                          <Text style={styles.translateLink}>
                            {tr[item.id]?.loading
                              ? '🌐 …'
                              : tr[item.id]?.shown
                              ? t('messages.translateHide')
                              : t('messages.translate')}
                          </Text>
                        </Pressable>
                        {tr[item.id]?.shown && !tr[item.id]?.loading ? (
                          tr[item.id]?.text ? (
                            <View style={styles.translated}>
                              <Text style={styles.translatedText}>{tr[item.id]?.text}</Text>
                            </View>
                          ) : (
                            <Text style={styles.translateFail}>{t('messages.translateUnavailable')}</Text>
                          )
                        ) : null}
                      </View>
                    ) : null}

                    {/* Accusé de lecture, sous mon dernier message */}
                    {item.id === lastMineId ? (
                      <Text style={styles.receipt}>{receiptFor(item)}</Text>
                    ) : null}
                  </Pressable>
                </MsgRow>
              );
            }}
          />
        )}

        {/* Aperçu du message auquel on répond */}
        {replyTo ? (
          <View style={styles.replyBar}>
            <View style={{ flex: 1 }}>
              <Text style={styles.replyBarLabel}>{t('messages.replyingTo')}</Text>
              <Text style={styles.replyBarText} numberOfLines={1}>
                {previewOf(replyTo)}
              </Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={10}>
              <Text style={styles.replyBarClose}>✕</Text>
            </Pressable>
          </View>
        ) : null}

        <View
          ref={composerRef}
          onLayout={measureComposer}
          style={styles.inputBar}
        >
          {/* Une seule barre arrondie : vocal · champ · GIF · plus (ou envoyer). */}
          <View style={styles.bar}>
            <Pressable
              onPress={() => { discardVoice(); setVoiceMode((v) => !v); }}
              hitSlop={6}
              style={styles.barIcon}
              accessibilityRole="button"
              accessibilityLabel={voiceMode ? t('messages.keyboardA11y') : t('messages.voiceModeA11y')}
            >
              {voiceMode ? <KeyboardIcon size={32} /> : <VoiceIcon size={32} />}
            </Pressable>
            {voiceMode && voiceDraft ? (
              <View style={styles.draft}>
                <Pressable
                  onPress={() => playVoice('draft', voiceDraft.uri)}
                  style={styles.draftPlay}
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.voiceListen')}
                >
                  <Text style={styles.draftPlayTxt}>
                    {playingId === 'draft' ? '❚❚' : '▶'}  {t('messages.voiceListen')} · {Math.max(1, Math.round(voiceDraft.seconds))}″
                  </Text>
                </Pressable>
                <Pressable onPress={discardVoice} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
                  <Text style={styles.draftCancel}>{t('common.cancel')}</Text>
                </Pressable>
              </View>
            ) : voiceMode ? (
              <HoldToTalk
                onDone={(uri, seconds, mode) => (mode === 'listen' ? setVoiceDraft({ uri, seconds }) : sendVoice(uri, seconds))}
                onLive={setVoiceLive}
                zoneAt={(x, y) => zoneAt(voiceFrame.current, x, y)}
                disabled={voiceSending}
              />
            ) : (
              <TextInput
                placeholder={t('messages.inputPlaceholder')}
                placeholderTextColor="#B8B8BE"
                value={text}
                onChangeText={onChangeDraft}
                style={styles.fieldInput}
                multiline
                scrollEnabled
              />
            )}
            {voiceMode && voiceDraft ? null : (
              <Pressable
                onPress={() => setStickerOpen(true)}
                hitSlop={6}
                style={styles.barIcon}
                accessibilityRole="button"
                accessibilityLabel={t('messages.stickerA11y')}
              >
                <SmileIcon size={32} />
              </Pressable>
            )}
            {voiceMode && voiceDraft ? (
              <Pressable
                onPress={sendDraftVoice}
                hitSlop={6}
                style={[styles.send, { marginBottom: 4 }]}
                accessibilityRole="button"
                accessibilityLabel={t('common.send')}
              >
                <Text style={styles.sendArrow}>↑</Text>
              </Pressable>
            ) : !voiceMode && text.trim().length > 0 ? (
              <Pressable
                onPress={send}
                hitSlop={6}
                style={styles.send}
                accessibilityRole="button"
                accessibilityLabel={t('common.send')}
              >
                <Text style={styles.sendArrow}>↑</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => { setGifOpen(true); setTab(savedGifs.length > 0 ? 'mine' : 'gifs'); }}
                hitSlop={6}
                style={styles.barIcon}
                accessibilityRole="button"
                accessibilityLabel={t('messages.gifA11y')}
              >
                <PlusIcon size={32} />
              </Pressable>
            )}
          </View>
        </View>
      </View>

      {/* Menu réactions / répondre (appui long) */}
      <Modal visible={!!actionMsg} transparent animationType="fade" onRequestClose={() => setActionMsg(null)}>
        <Pressable style={styles.actionBackdrop} onPress={() => setActionMsg(null)}>
          <View style={styles.actionSheet}>
            <View style={styles.reactPickRow}>
              {MSG_REACTIONS.map((e) => (
                <Pressable key={e} onPress={() => actionMsg && react(actionMsg, e)} style={styles.reactPick}>
                  <Text style={{ fontSize: 30 }}>{e}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={styles.replyAction}
              onPress={() => { setReplyTo(actionMsg); setActionMsg(null); }}
            >
              <Text style={styles.replyActionText}>↩︎  {t('messages.reply')}</Text>
            </Pressable>
            {actionMsg && actionMsg.author_id === profile?.id ? (
              <Pressable style={styles.replyAction} onPress={() => removeMessage(actionMsg)}>
                <Text style={[styles.replyActionText, { color: colors.corail }]}>🗑️  {t('common.delete')}</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      {/* Sélecteur de GIF */}
      <Modal visible={gifOpen} transparent animationType="slide" onRequestClose={() => setGifOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setGifOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.tabs}>
            <Pressable onPress={() => setTab('mine')} style={[styles.tab, tab === 'mine' && styles.tabOn]}>
              <Text style={[styles.tabTxt, tab === 'mine' && styles.tabTxtOn]}>{t('messages.gifTabMine')}</Text>
            </Pressable>
            <Pressable onPress={() => setTab('gifs')} style={[styles.tab, tab === 'gifs' && styles.tabOn]}>
              <Text style={[styles.tabTxt, tab === 'gifs' && styles.tabTxtOn]}>{t('messages.gifTabBuiltin')}</Text>
            </Pressable>
            <Pressable onPress={() => setTab('create')} style={[styles.tab, tab === 'create' && styles.tabOn]}>
              <Text style={[styles.tabTxt, tab === 'create' && styles.tabTxtOn]}>{t('messages.gifTabAdd')}</Text>
            </Pressable>
          </View>

          {tab === 'mine' ? (
            savedGifs.length === 0 ? (
              <View style={styles.createBox}>
                <Text style={{ fontSize: 44 }}>🎞️</Text>
                <ThemedText variant="bodyMedium" center style={{ marginTop: spacing.sm }}>
                  {t('messages.gifMineEmptyTitle')}
                </ThemedText>
                <ThemedText variant="body" color={colors.texteGris} center style={{ marginTop: 4, paddingHorizontal: spacing.lg }}>
                  {t('messages.gifMineEmptyBody')}
                </ThemedText>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={styles.gifGrid}>
                {savedGifs.map((g) => (
                  <Pressable key={g.id} onPress={() => sendSaved(g.url)} style={styles.gifCell}>
                    <Image source={{ uri: mediaUrls[g.url] ?? BLANK_IMAGE }} style={styles.gifThumb} contentFit="cover" />
                  </Pressable>
                ))}
              </ScrollView>
            )
          ) : tab === 'gifs' ? (
            <View style={styles.gifGrid}>
              {BUILTIN_GIFS.map((g) => (
                <Pressable key={g.id} onPress={() => sendBuiltin(g.id)} style={styles.gifCell}>
                  <Image source={g.source} style={styles.gifThumb} contentFit="cover" />
                  <Text style={styles.gifLabel} numberOfLines={1}>{g.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.createBox}>
              <Text style={{ fontSize: 44 }}>🎞️</Text>
              <ThemedText variant="bodyMedium" center style={{ marginTop: spacing.sm }}>
                {t('messages.gifCreateTitle')}
              </ThemedText>
              <ThemedText variant="body" color={colors.texteGris} center style={{ marginTop: 4, paddingHorizontal: spacing.lg }}>
                {t('messages.gifCreateBody')}
              </ThemedText>
              <Pressable onPress={importGif} disabled={busy} style={[styles.createBtn, busy && { opacity: 0.6 }]}>
                {busy ? (
                  <ActivityIndicator color={colors.encre} />
                ) : (
                  <Text style={styles.createBtnTxt}>{t('messages.gifImport')}</Text>
                )}
              </Pressable>

              <View style={styles.createDivider} />
              <ThemedText variant="body" color={colors.texteGris} center style={{ paddingHorizontal: spacing.lg }}>
                {t('messages.gifOrMake')}
              </ThemedText>
              <Pressable onPress={createFromPhotos} disabled={busy} style={[styles.createBtnSecondary, busy && { opacity: 0.6 }]}>
                <Text style={styles.createBtnSecondaryTxt}>{t('messages.gifFromPhotos')}</Text>
              </Pressable>

              {busy ? (
                <ThemedText variant="body" color={colors.texteGris} center style={{ marginTop: spacing.sm }}>
                  {t('messages.oneMoment')}
                </ThemedText>
              ) : null}
            </View>
          )}
        </View>
      </Modal>

      {/* Choix « Tu me manques » : texte rapide ou message vocal personnalisé */}
      <Modal visible={missOpen} transparent animationType="fade" onRequestClose={() => setMissOpen(false)}>
        <Pressable style={styles.missBackdrop} onPress={() => setMissOpen(false)}>
          <View style={styles.missSheet}>
            <Text style={styles.missTitle}>{t('messages.missTitle')}</Text>
            <Pressable style={styles.missOption} onPress={sendMissYou} disabled={missSending}>
              <Text style={styles.missOptionEmoji}>💌</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.missOptionText}>{t('messages.missQuick')}</Text>
                <Text style={styles.missOptionSub}>{t('messages.missQuickSub')}</Text>
              </View>
            </Pressable>
            <Pressable style={styles.missOption} onPress={openRecorder}>
              <Text style={styles.missOptionEmoji}>🎙️</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.missOptionText}>{t('messages.missVoice')}</Text>
                <Text style={styles.missOptionSub}>{t('messages.missVoiceSub')}</Text>
              </View>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <VoiceOverlay live={voiceLive} bottomInset={tabSpace} onFrame={(f) => { voiceFrame.current = f; }} />
      <StickerPicker visible={stickerOpen} onClose={() => setStickerOpen(false)} onPick={sendSticker} />

      {recorderOpen && couple && profile && partner ? (
        <VoiceRecorder
          visible={recorderOpen}
          onClose={() => setRecorderOpen(false)}
          couple={couple}
          profile={profile}
          partner={partner}
        />
      ) : null}
    </Screen>
  );
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(lang(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

const styles = StyleSheet.create({
  bubbleRow: { flexDirection: 'row', marginTop: 6 },
  bubble: {
    maxWidth: '100%',
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  mine: { backgroundColor: colors.prune, borderBottomRightRadius: 6 },
  theirs: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  body: { fontFamily: fonts.bodyRegular, fontSize: 16, lineHeight: 21 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 10, marginTop: 1, alignSelf: 'flex-end' },
  gifWrap: { alignItems: 'flex-end' },
  gif: { width: 160, height: 160, borderRadius: radius.lg, backgroundColor: colors.cremeDoux },
  gifTime: { fontFamily: fonts.bodyMedium, fontSize: 10, marginTop: 3 },
  replySnippet: {
    backgroundColor: 'rgba(74,59,107,0.12)',
    borderLeftWidth: 3,
    borderLeftColor: colors.prune,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 2,
    maxWidth: '100%',
  },
  replySnippetText: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris },
  reactionBadge: {
    position: 'absolute',
    bottom: -8,
    right: -4,
    flexDirection: 'row',
    gap: 2,
    backgroundColor: colors.creme,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: colors.bordure,
  },
  reactionEmoji: { fontSize: 12 },
  missBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.corail,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missHeart: { fontSize: 21 },
  missBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  missSheet: {
    backgroundColor: colors.creme,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  missTitle: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 19,
    color: colors.encre,
    marginBottom: spacing.xs,
  },
  missOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cremeDoux,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  missOptionEmoji: { fontSize: 28 },
  missOptionText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.encre },
  missOptionSub: { fontFamily: fonts.bodyRegular, fontSize: 13, color: colors.texteGris, marginTop: 2 },
  translateLink: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.corail, marginTop: 4 },
  translated: {
    backgroundColor: colors.cremeDoux,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 3,
    maxWidth: '100%',
  },
  translatedText: { fontFamily: fonts.bodyRegular, fontSize: 15, color: colors.encre, fontStyle: 'italic' },
  translateFail: { fontFamily: fonts.bodyRegular, fontSize: 12, color: colors.texteGris, marginTop: 3 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.cremeDoux,
    borderTopWidth: 1,
    borderTopColor: colors.bordure,
  },
  replyBarLabel: { fontFamily: fonts.bodySemiBold, fontSize: 11, color: colors.prune },
  replyBarText: { fontFamily: fonts.bodyRegular, fontSize: 14, color: colors.texteGris },
  replyBarClose: { fontSize: 18, color: colors.texteGris, paddingHorizontal: 4 },
  actionBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSheet: {
    backgroundColor: colors.creme,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.sm,
    width: '86%',
  },
  reactPickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  reactPick: { padding: 6 },
  replyAction: {
    borderTopWidth: 1,
    borderTopColor: colors.bordure,
    paddingTop: spacing.md,
    alignItems: 'center',
  },
  replyActionText: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.prune },
  deletedBubble: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.bordure,
    borderStyle: 'dashed',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  deletedText: { fontFamily: fonts.bodyRegular, fontSize: 14, fontStyle: 'italic', color: colors.texteGris },
  inputBar: {
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: colors.creme,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowColor: '#1B1B3A',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  barIcon: { height: 40, justifyContent: 'center', alignItems: 'center' },
  draft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  draftCancel: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.texteGris, paddingHorizontal: 4 },
  draftPlay: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(74,59,107,0.1)',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  draftPlayTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.prune },
  fieldInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingTop: 9,
    paddingBottom: 9,
    fontFamily: fonts.bodyRegular,
    fontSize: 16,
    lineHeight: 21,
    color: colors.texteSombre,
  },
  sendArrow: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 20, color: colors.creme },
  receipt: {
    alignSelf: 'flex-end',
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    color: colors.texteGris,
    marginTop: 3,
    marginRight: 4,
  },
  send: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginBottom: 4,
    backgroundColor: colors.prune,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.creme,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    minHeight: 320,
  },
  tabs: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.pill,
    alignItems: 'center',
    backgroundColor: colors.cremeDoux,
  },
  tabOn: { backgroundColor: colors.prune },
  tabTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.texteGris },
  tabTxtOn: { color: colors.creme },
  gifGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  gifCell: { width: '31%', alignItems: 'center' },
  gifThumb: { width: '100%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: colors.cremeDoux },
  gifLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.texteGris, marginTop: 4 },
  createBox: { alignItems: 'center', paddingVertical: spacing.xl },
  createBtn: {
    backgroundColor: colors.ambre,
    borderRadius: radius.pill,
    paddingVertical: 16,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.lg,
  },
  createBtnTxt: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.encre },
  createDivider: {
    height: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.bordure,
    marginVertical: spacing.lg,
  },
  createBtnSecondary: {
    borderRadius: radius.pill,
    paddingVertical: 13,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.prune,
  },
  createBtnSecondaryTxt: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.prune },
});
