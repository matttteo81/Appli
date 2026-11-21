import { t } from '../i18n';

/**
 * Météo actuelle via l'API Open-Meteo (gratuite, sans clé, mondiale).
 * Renvoie aussi le fuseau horaire IANA déduit des coordonnées.
 */
export type WeatherKind = 'clear' | 'clouds' | 'rain' | 'snow' | 'fog' | 'storm';

export type Weather = {
  temp: number;
  emoji: string;
  label: string;
  kind: WeatherKind;
  /** Code météo WMO (pour retraduire le libellé à l'affichage). */
  code: number;
  timezone: string;
};

/** Classe un code météo WMO en grande famille (pour la ferme, etc.). */
export function codeKind(code: number): WeatherKind {
  if (code >= 71 && code <= 77) return 'snow';
  if (code >= 85 && code <= 86) return 'snow';
  if (code >= 51 && code <= 67) return 'rain';
  if (code >= 80 && code <= 82) return 'rain';
  if (code >= 95) return 'storm';
  if (code === 45 || code === 48) return 'fog';
  if (code === 2 || code === 3) return 'clouds';
  return 'clear';
}

export async function fetchWeather(
  lat: number,
  lng: number,
): Promise<Weather | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,weather_code&timezone=auto`;
    const res = await fetch(url);
    const json = await res.json();
    const code = json?.current?.weather_code ?? 0;
    const info = codeInfo(code);
    return {
      temp: Math.round(json?.current?.temperature_2m ?? 0),
      emoji: info.emoji,
      label: info.label,
      kind: codeKind(code),
      code,
      timezone: json?.timezone ?? 'UTC',
    };
  } catch {
    return null;
  }
}

/** Correspondance code météo WMO → emoji + description (langue courante). */
export function codeInfo(code: number): { emoji: string; label: string } {
  if (code === 0) return { emoji: '☀️', label: t('weather.clear') };
  if (code === 1) return { emoji: '🌤️', label: t('weather.mostlyClear') };
  if (code === 2) return { emoji: '⛅', label: t('weather.partlyCloudy') };
  if (code === 3) return { emoji: '☁️', label: t('weather.overcast') };
  if (code === 45 || code === 48) return { emoji: '🌫️', label: t('weather.fog') };
  if (code >= 51 && code <= 57) return { emoji: '🌦️', label: t('weather.drizzle') };
  if (code >= 61 && code <= 67) return { emoji: '🌧️', label: t('weather.rain') };
  if (code >= 71 && code <= 77) return { emoji: '🌨️', label: t('weather.snow') };
  if (code >= 80 && code <= 82) return { emoji: '🌦️', label: t('weather.showers') };
  if (code >= 85 && code <= 86) return { emoji: '🌨️', label: t('weather.snowShowers') };
  if (code >= 95) return { emoji: '⛈️', label: t('weather.storm') };
  return { emoji: '🌡️', label: '' };
}
