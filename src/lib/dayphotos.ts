/**
 * « La journée à deux » : chaque jour, sept moments à immortaliser, chacun
 * de son côté. Les photos sont taguées `AAAA-MM-JJ#clé` dans photos.challenge.
 */
import { t } from '../i18n';

export type DaySlot = { key: string; readonly label: string; emoji: string };

/** Le libellé est traduit à chaque lecture (`album.daySlot.<clé>`). */
function slot(key: string, emoji: string): DaySlot {
  return {
    key,
    emoji,
    get label() {
      return t(`album.daySlot.${key}`);
    },
  };
}

export const DAY_SLOTS: DaySlot[] = [
  slot('matin', '🌅'),
  slot('petitdej', '☕'),
  slot('act_matin', '🏃'),
  slot('dejeuner', '🍽️'),
  slot('act_aprem', '🎨'),
  slot('diner', '🍷'),
  slot('soir', '🌙'),
];

/** Clé du jour au format AAAA-MM-JJ. */
export function todayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/** Tag stocké dans photos.challenge pour un créneau donné. */
export function slotTag(slotKey: string, date = new Date()): string {
  return `${todayKey(date)}#${slotKey}`;
}
