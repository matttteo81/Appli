// Edge Function Supabase : partenaire IA de pratique linguistique.
// -----------------------------------------------------------------------------
// Compatible avec toute API "OpenAI chat completions".
// Défaut : Google Gemini (endpoint compatible OpenAI), modèle rapide "lite".
// Secrets (Dashboard → Edge Functions → Secrets) :
//   AI_API_KEY   (obligatoire)
//   AI_BASE_URL  (optionnel, défaut Gemini OpenAI-compatible)
//   AI_MODEL     (optionnel, défaut gemini-flash-lite-latest)
// -----------------------------------------------------------------------------

const API_KEY = Deno.env.get('AI_API_KEY');
const BASE_URL =
  Deno.env.get('AI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta/openai';
const MODEL = Deno.env.get('AI_MODEL') || 'gemini-flash-lite-latest';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

const LEVELS: Record<number, string> = {
  1: 'absolute beginner (A1) — use very short, simple sentences and the most common words',
  2: 'elementary (A2) — simple everyday sentences',
  3: 'intermediate (B1) — natural but not too complex',
  4: 'advanced (B2) — rich vocabulary, idioms allowed',
  5: 'fluent (C1) — speak fully naturally',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const {
      history = [],
      targetName = 'the target language',
      level = 2,
      nativeName = 'their native language',
      userName = '',
      aiName = 'Wingo',
    } = await req.json();

    if (!API_KEY) {
      return json({ error: 'not_configured' }, 200);
    }

    const system = [
      `You are ${aiName}, a warm, patient language partner on Wingo, an app to learn languages (never a dating app).`,
      `Help ${userName || 'the learner'} practice ${targetName}.`,
      `ALWAYS reply in ${targetName}, at this level: ${LEVELS[level] ?? LEVELS[2]}.`,
      `Keep replies SHORT: 1 to 3 sentences.`,
      `If the learner makes a mistake, gently give the correction in parentheses, then continue naturally.`,
      `ALWAYS end with a short, friendly question to keep the conversation going.`,
      `Be encouraging and kind. Stay strictly about language learning and friendly conversation — never romantic or flirtatious.`,
      `If a word is likely too hard, you may add a short gloss in ${nativeName} in parentheses.`,
    ].join(' ');

    const messages = [
      { role: 'system', content: system },
      ...(Array.isArray(history) ? history.slice(-12) : []),
    ];

    const resp = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.8,
        max_tokens: 500,
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      return json({ error: 'provider_error', detail: t.slice(0, 300) }, 200);
    }
    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() ?? null;
    return json({ reply });
  } catch (e) {
    return json({ error: String(e) }, 200);
  }
});
