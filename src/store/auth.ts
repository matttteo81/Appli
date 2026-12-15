import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Couple, Profile } from '../types/db';
import { t } from '../i18n';
import { clearWidgets } from '../lib/widgets';

type AuthState = {
  initialized: boolean;
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  couple: Couple | null;
  partner: Profile | null;
  /** Vrai pendant la réinitialisation du mot de passe : la session existe
   *  déjà (code validé) mais on reste sur l'écran pour saisir le nouveau. */
  recovering: boolean;

  setRecovering: (v: boolean) => void;
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  leaveCouple: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updateCouple: (patch: Partial<Couple>) => Promise<void>;
  createCouple: () => Promise<string>; // renvoie le code d'invitation
  joinCouple: (code: string) => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
  initialized: false,
  loading: false,
  session: null,
  profile: null,
  couple: null,
  partner: null,
  recovering: false,

  setRecovering(v) {
    set({ recovering: v });
  },

  async init() {
    const { data } = await supabase.auth.getSession();
    set({ session: data.session });
    if (data.session) {
      await get().refresh();
    }
    // On écoute les changements de connexion (connexion/déconnexion).
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session });
      if (session) {
        // IMPORTANT : jamais sans .catch — une erreur ici serait non rattrapée
        // et ferait planter l'app en production.
        get().refresh().catch(() => {});
      } else {
        set({ profile: null, couple: null, partner: null });
      }
    });
    set({ initialized: true });
  },

  async refresh() {
    const session = get().session;
    if (!session) return;
    const userId = session.user.id;

    try {
    // 1) Profil de l'utilisateur — on le crée s'il n'existe pas encore.
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    // Réseau coupé : on garde l'état actuel plutôt que de tout vider.
    if (profileError) return;

    if (!profile) {
      const displayName =
        (session.user.user_metadata?.display_name as string) ?? 'Moi';
      // upsert (au lieu d'insert) : évite l'erreur de conflit si deux
      // rafraîchissements tentent de créer le profil en même temps.
      const { data: created } = await supabase
        .from('profiles')
        .upsert({ id: userId, display_name: displayName }, { onConflict: 'id' })
        .select('*')
        .single();
      if (created) {
        profile = created;
      } else {
        // Filet de sécurité : un appel concurrent a peut-être créé le profil,
        // on le relit plutôt que de laisser le profil à null.
        const { data: refetched } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();
        profile = refetched ?? null;
      }
    }
    set({ profile: profile as Profile | null });

    // 2) Couple + partenaire éventuels.
    if (profile?.couple_id) {
      const { data: couple, error: coupleError } = await supabase
        .from('couples')
        .select('*')
        .eq('id', profile.couple_id)
        .maybeSingle();
      if (!coupleError) set({ couple: (couple as Couple) ?? null });

      const { data: partner, error: partnerError } = await supabase
        .from('profiles')
        .select('*')
        .eq('couple_id', profile.couple_id)
        .neq('id', userId)
        .maybeSingle();
      if (!partnerError) set({ partner: (partner as Profile) ?? null });
    } else {
      set({ couple: null, partner: null });
    }
    } catch {
      // Une erreur (réseau, etc.) ne doit jamais remonter : sinon, appelée sans
      // .catch depuis onAuthStateChange, elle ferait planter l'app.
    }
  },

  async signUp(email, password, displayName) {
    set({ loading: true });
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim() } },
      });
      if (error) throw error;
      // Selon la config Supabase, la session peut être immédiate.
      const { data } = await supabase.auth.getSession();
      set({ session: data.session });
      if (data.session) await get().refresh();
    } finally {
      set({ loading: false });
    }
  },

  async signIn(email, password) {
    set({ loading: true });
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      const { data } = await supabase.auth.getSession();
      set({ session: data.session });
      await get().refresh();
    } finally {
      set({ loading: false });
    }
  },

  async signOut() {
    // Ce téléphone ne doit plus recevoir les notifications de ce compte
    // (sinon, après un changement de compte, on reçoit celles de l'ancien).
    try {
      if (get().profile?.push_token) await get().updateProfile({ push_token: null });
    } catch {}
    await supabase.auth.signOut();
    set({ session: null, profile: null, couple: null, partner: null });
  },

  async deleteAccount() {
    // Le serveur efface le compte, ses contenus et ses fichiers (photos, vocaux).
    const { error } = await supabase.functions.invoke('account', { body: { action: 'delete' } });
    if (error) throw error;
    clearWidgets();
    // Le compte n'existe plus : on ferme la session sur ce téléphone seulement.
    await supabase.auth.signOut({ scope: 'local' });
    set({ session: null, profile: null, couple: null, partner: null });
  },

  async leaveCouple() {
    const { error } = await supabase.functions.invoke('account', { body: { action: 'leave' } });
    if (error) throw error;
    clearWidgets();
    // Sans couple, AuthGate ramène à l'écran d'appairage.
    set((s) => ({
      couple: null,
      partner: null,
      profile: s.profile ? { ...s.profile, couple_id: null } : null,
    }));
    await get().refresh();
  },

  async updateProfile(patch) {
    const profile = get().profile;
    if (!profile) return;
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', profile.id)
      .select('*')
      .single();
    if (error) throw error;
    set({ profile: data as Profile });
  },

  async updateCouple(patch) {
    const couple = get().couple;
    if (!couple) return;
    const { data, error } = await supabase
      .from('couples')
      .update(patch)
      .eq('id', couple.id)
      .select('*')
      .single();
    if (error) throw error;
    set({ couple: data as Couple });
  },

  async createCouple() {
    const profile = get().profile;
    if (!profile) throw new Error(t('errors.profileNotFound'));

    // Création sécurisée côté serveur (génère le code, crée l'animal,
    // rattache le créateur). Voir la fonction SQL create_couple().
    const { data, error } = await supabase.rpc('create_couple');
    if (error) throw error;

    await get().refresh();
    return (data as Couple).invite_code;
  },

  async joinCouple(code) {
    const profile = get().profile;
    if (!profile) throw new Error(t('errors.profileNotFound'));

    // Adhésion sécurisée côté serveur (recherche par code sans exposer
    // la table couples). Voir la fonction SQL join_couple_by_code().
    const { data, error } = await supabase.rpc('join_couple_by_code', {
      p_code: code.trim().toUpperCase(),
    });
    if (error) {
      // Le serveur répond en français : on traduit les cas connus.
      const m = error.message ?? '';
      if (/d[ée]jà complet/i.test(m)) throw new Error(t('pair.errFull'));
      if (/d[ée]jà partie/i.test(m)) throw new Error(t('pair.errAlready'));
      if (/Trop d/i.test(m)) throw new Error(t('pair.errTooMany'));
      if (/Code invalide/i.test(m)) throw new Error(t('pair.errInvalid'));
      throw error;
    }
    if (!(data as Couple | null)?.id) throw new Error(t('pair.errInvalid'));

    await get().refresh();
  },
}));
