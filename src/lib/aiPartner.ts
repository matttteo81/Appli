import { supabase } from './supabase';

export type AiMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
};

/** Historique du chat IA de l'utilisateur. */
export async function loadAiMessages(userId: string): Promise<AiMessage[]> {
  const { data } = await supabase
    .from('ai_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  return (data as AiMessage[]) ?? [];
}

export async function saveAiMessage(
  userId: string,
  role: 'user' | 'assistant',
  content: string,
): Promise<AiMessage | null> {
  const { data } = await supabase
    .from('ai_messages')
    .insert({ user_id: userId, role, content })
    .select('*')
    .single();
  return (data as AiMessage) ?? null;
}

export async function clearAiMessages(userId: string): Promise<void> {
  await supabase.from('ai_messages').delete().eq('user_id', userId);
}

export type AskParams = {
  history: { role: 'user' | 'assistant'; content: string }[];
  targetName: string;
  level: number;
  nativeName: string;
  userName: string;
};

/** Interroge le partenaire IA. Renvoie { reply } ou { error }. */
export async function askAiPartner(
  params: AskParams,
): Promise<{ reply?: string | null; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('ai-partner', {
      body: params,
    });
    if (error) return { error: 'invoke_failed' };
    return (data as { reply?: string | null; error?: string }) ?? {};
  } catch {
    return { error: 'invoke_failed' };
  }
}
