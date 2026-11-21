/** Dates et durées dans la langue choisie. */
import { lang, t } from './index';

/** « il y a 5 min », « il y a 2 h », « il y a 3 j ». */
export function ago(iso?: string | null): string {
  if (!iso) return '';
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return t('time.justNow');
  if (min < 60) return t('time.minAgo', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('time.hoursAgo', { n: h });
  return t('time.daysAgo', { n: Math.round(h / 24) });
}

/** « 21 novembre 2026 » / « November 21, 2026 »… */
export function longDate(d: string | number | Date, withYear = true): string {
  return new Date(d).toLocaleDateString(lang(), {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

/** « 21 nov. » */
export function shortDate(d: string | number | Date): string {
  return new Date(d).toLocaleDateString(lang(), { day: 'numeric', month: 'short' });
}

/** « 14:05 » ou « 2:05 PM » selon la langue. */
export function timeOf(d: string | number | Date): string {
  return new Date(d).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
}
