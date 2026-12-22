import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Icônes rondes de la barre de messages : vocal, clavier, GIF (smiley) et plus.
 * Un cercle fin, le dessin au centre, une seule couleur.
 */
type P = { size?: number; color?: string };

const STROKE = 1.9;

function Ring({ size = 32, color = '#3F3F46', children }: P & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Circle cx={16} cy={16} r={14.6} stroke={color} strokeWidth={STROKE} />
      {children}
    </Svg>
  );
}

/** Ondes sonores : passer en mode vocal. */
export function VoiceIcon({ size, color = '#3F3F46' }: P) {
  return (
    <Ring size={size} color={color}>
      <Circle cx={11.2} cy={16} r={1.5} fill={color} />
      <Path d="M14.6 12.4a5.2 5.2 0 0 1 0 7.2" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Path d="M17.6 9.6a9.2 9.2 0 0 1 0 12.8" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Ring>
  );
}

/** Clavier : revenir au texte. */
export function KeyboardIcon({ size, color = '#3F3F46' }: P) {
  return (
    <Ring size={size} color={color}>
      <Rect x={8.4} y={11} width={15.2} height={10} rx={2} stroke={color} strokeWidth={1.6} />
      {[11.2, 14.4, 17.6, 20.8].map((x) => (
        <Rect key={x} x={x - 0.8} y={13.4} width={1.6} height={1.6} rx={0.4} fill={color} />
      ))}
      <Rect x={12} y={17.2} width={8} height={1.6} rx={0.8} fill={color} />
    </Ring>
  );
}

/** Smiley : ouvrir les GIF. */
export function SmileIcon({ size, color = '#3F3F46' }: P) {
  return (
    <Ring size={size} color={color}>
      <Circle cx={12} cy={13.2} r={1.5} fill={color} />
      <Circle cx={20} cy={13.2} r={1.5} fill={color} />
      <Path d="M10.6 18.2c2.9 3.2 7.9 3.2 10.8 0" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Ring>
  );
}

/** Plus : ajouter (importer ou créer un GIF). */
export function PlusIcon({ size, color = '#3F3F46' }: P) {
  return (
    <Ring size={size} color={color}>
      <Path d="M16 10v12M10 16h12" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Ring>
  );
}
