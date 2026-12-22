import { File } from 'expo-file-system';
import { supabase } from './supabase';

/**
 * Vocaux de la messagerie. Le fichier va dans le stockage « voice » du couple
 * (privé, lu par lien temporaire) ; le message garde son adresse dans
 * `image_url`, comme les GIF. La durée est notée dans le nom du fichier
 * (…-d12.m4a) pour dessiner la bulle sans télécharger le son.
 */
const VOICE_FILE = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/voice\/[^?]+\.m4a/;

export function isVoiceNote(url: string | null | undefined): boolean {
  return !!url && VOICE_FILE.test(url);
}

/** Durée en secondes (au moins 1). */
export function voiceSeconds(url: string): number {
  const m = url.match(/-d(\d+)\.m4a/);
  return Math.max(1, m ? Number(m[1]) : 1);
}

/** Envoie l'enregistrement et renvoie l'adresse à garder dans le message. */
export async function uploadVoiceNote(coupleId: string, uri: string, seconds: number): Promise<string> {
  const bytes = await new File(uri).arrayBuffer();
  const rand = Math.random().toString(36).slice(2, 8);
  const path = `${coupleId}/${Date.now()}-${rand}-d${Math.max(1, Math.round(seconds))}.m4a`;
  const { error } = await supabase.storage
    .from('voice')
    .upload(path, bytes, { contentType: 'audio/m4a', upsert: false });
  if (error) throw error;
  return supabase.storage.from('voice').getPublicUrl(path).data.publicUrl;
}
