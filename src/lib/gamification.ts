/** Gamification : XP → niveau, et titres de progression. */

const XP_PER_LEVEL = 100;

export type LevelInfo = {
  level: number;
  into: number; // XP acquis dans le niveau courant
  per: number; // XP nécessaires par niveau
  progress: number; // 0..1
  title: string;
};

const TITLES: { min: number; title: string }[] = [
  { min: 1, title: 'Débutant·e' },
  { min: 3, title: 'Curieux·se' },
  { min: 6, title: 'Habitué·e' },
  { min: 10, title: 'Bavard·e' },
  { min: 15, title: 'Polyglotte en herbe' },
  { min: 25, title: 'Globe-trotteur' },
  { min: 40, title: 'Maître des langues' },
];

export function levelInfo(xp: number): LevelInfo {
  const safe = Math.max(0, xp || 0);
  const level = Math.floor(safe / XP_PER_LEVEL) + 1;
  const into = safe % XP_PER_LEVEL;
  let title = TITLES[0].title;
  for (const t of TITLES) if (level >= t.min) title = t.title;
  return { level, into, per: XP_PER_LEVEL, progress: into / XP_PER_LEVEL, title };
}

/** La série est-elle active aujourd'hui ? (streak_last == date du jour, UTC) */
export function practicedToday(streakLast: string | null): boolean {
  if (!streakLast) return false;
  const today = new Date().toISOString().slice(0, 10);
  return streakLast === today;
}

/** Montants d'XP par type d'action. */
export const XP = {
  message: 5,
  ai: 5,
  moment: 10,
  correction: 8,
  reply: 4,
} as const;
