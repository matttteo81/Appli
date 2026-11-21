import React, { useMemo } from 'react';
import { PixelSprite } from './PixelSprite';
import { INK, CREAM, outline, type Grid } from '../../lib/pixelArt';
import { HAIR_COLORS, OUTFIT_COLORS, SKINS, type Look } from '../../lib/refuge';

const W = 16;
const H = 27;

function darken(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amt))));
  return `#${((c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
}

/**
 * Construit le personnage pixel par pixel (16 × 27), par couches :
 * cheveux de derrière → corps → tête → visage → cheveux de devant, puis
 * contour automatique. Rôles : k peau, h cheveux, c tenue, C tenue foncée,
 * l pantalon, f chaussures, e yeux, r joues, m bouche, W blanc.
 */
export function buildAvatar(look: Look, wave = false): Grid {
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill('.'));
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
  };
  const row = (y: number, x1: number, x2: number, c: string) => {
    for (let x = x1; x <= x2; x++) put(x, y, c);
  };
  const Y = 1; // marge en haut (pour le contour)

  // --- Cheveux de derrière ---
  if (look.hair === 'long') for (let y = 6; y <= 19; y++) { row(Y + y, 2, 3, 'h'); row(Y + y, 12, 13, 'h'); }
  if (look.hair === 'bob') for (let y = 6; y <= 12; y++) { row(Y + y, 2, 3, 'h'); row(Y + y, 12, 13, 'h'); }
  if (look.hair === 'pony') for (let y = 5; y <= 13; y++) row(Y + y, 13, 14, 'h');

  // --- Corps ---
  const dress = look.outfit === 'dress';
  const overalls = look.outfit === 'overalls';
  const hoodie = look.outfit === 'hoodie';
  row(Y + 13, 7, 8, 'k'); // cou
  for (let y = 14; y <= 19; y++) row(Y + y, 5, 10, overalls && y <= 15 ? 'W' : 'c');
  if (dress) { row(Y + 18, 4, 11, 'c'); row(Y + 19, 4, 11, 'c'); row(Y + 20, 4, 11, 'C'); }
  if (overalls) {
    for (let y = 16; y <= 19; y++) row(Y + y, 6, 9, 'l');
    put(6, Y + 14, 'l'); put(6, Y + 15, 'l'); put(9, Y + 14, 'l'); put(9, Y + 15, 'l');
  }
  if (hoodie) { put(5, Y + 13, 'C'); put(6, Y + 13, 'C'); put(9, Y + 13, 'C'); put(10, Y + 13, 'C'); row(Y + 17, 6, 9, 'C'); }
  if (look.outfit === 'tee') { put(7, Y + 14, 'C'); put(8, Y + 14, 'C'); }
  // Bras : manche puis main.
  const sleeve = hoodie ? 'c' : 'k';
  for (let y = 14; y <= 18; y++) put(4, Y + y, y <= 15 ? 'c' : sleeve);
  put(4, Y + 19, 'k');
  if (wave) {
    for (let y = 10; y <= 14; y++) put(12, Y + y, y >= 13 ? 'c' : sleeve);
    put(12, Y + 9, 'k');
    put(11, Y + 14, 'c');
  } else {
    for (let y = 14; y <= 18; y++) put(11, Y + y, y <= 15 ? 'c' : sleeve);
    put(11, Y + 19, 'k');
  }
  // Jambes et chaussures.
  const leg = dress ? 'k' : 'l';
  for (let y = dress ? 21 : 20; y <= 22; y++) { row(Y + y, 6, 7, leg); row(Y + y, 8, 9, '.'); put(8, Y + y, leg); put(9, Y + y, leg); put(7, Y + y, '.'); }
  row(Y + 23, 5, 6, 'f'); row(Y + 23, 9, 10, 'f');
  if (!dress) row(Y + 20, 6, 9, 'l');

  // --- Tête ---
  row(Y + 3, 5, 10, 'k');
  row(Y + 4, 4, 11, 'k');
  for (let y = 5; y <= 10; y++) row(Y + y, 3, 12, 'k');
  row(Y + 11, 4, 11, 'k');
  row(Y + 12, 5, 10, 'k');

  // --- Visage ---
  const ey = Y + 8;
  switch (look.eyes) {
    case 'happy':
      put(4, ey, 'e'); put(5, ey - 1, 'e'); put(6, ey, 'e');
      put(9, ey, 'e'); put(10, ey - 1, 'e'); put(11, ey, 'e');
      break;
    case 'round':
      put(5, ey - 1, 'e'); put(5, ey, 'e'); put(6, ey - 1, 'W'); put(6, ey, 'e');
      put(9, ey - 1, 'e'); put(9, ey, 'e'); put(10, ey - 1, 'W'); put(10, ey, 'e');
      break;
    case 'lash':
      put(5, ey, 'e'); put(5, ey - 1, 'e'); put(4, ey - 2, 'e');
      put(10, ey, 'e'); put(10, ey - 1, 'e'); put(11, ey - 2, 'e');
      break;
    default:
      put(5, ey, 'e'); put(5, ey - 1, 'e');
      put(10, ey, 'e'); put(10, ey - 1, 'e');
  }
  put(4, Y + 9, 'r'); put(11, Y + 9, 'r');
  put(7, Y + 10, 'm'); put(8, Y + 10, 'm');

  // --- Cheveux de devant ---
  const top = () => { row(Y + 2, 5, 10, 'h'); row(Y + 3, 4, 11, 'h'); row(Y + 4, 3, 12, 'h'); };
  switch (look.hair) {
    case 'buzz':
      row(Y + 3, 5, 10, 'h'); row(Y + 4, 4, 11, 'h');
      break;
    case 'spiky':
      top(); put(4, Y + 1, 'h'); put(7, Y + 1, 'h'); put(10, Y + 1, 'h'); put(6, Y + 0, 'h'); put(9, Y + 0, 'h');
      row(Y + 5, 3, 5, 'h'); row(Y + 5, 10, 12, 'h'); put(3, Y + 6, 'h'); put(12, Y + 6, 'h');
      break;
    case 'curly':
      top(); row(Y + 1, 5, 10, 'h'); row(Y + 5, 3, 12, 'h');
      for (let y = 5; y <= 8; y++) { put(2, Y + y, 'h'); put(13, Y + y, 'h'); }
      put(5, Y + 5, 'k'); put(8, Y + 5, 'k'); put(11, Y + 5, 'k');
      break;
    case 'bun':
      top(); row(Y + 0, 6, 9, 'h'); row(Y + 1, 6, 9, 'h');
      row(Y + 5, 3, 6, 'h'); row(Y + 5, 9, 12, 'h'); put(3, Y + 6, 'h'); put(12, Y + 6, 'h');
      break;
    case 'long':
    case 'bob':
      top(); row(Y + 5, 3, 7, 'h'); row(Y + 5, 10, 12, 'h'); put(3, Y + 6, 'h'); put(12, Y + 6, 'h'); put(3, Y + 7, 'h'); put(12, Y + 7, 'h');
      break;
    case 'pony':
      top(); row(Y + 5, 3, 8, 'h'); put(3, Y + 6, 'h'); put(12, Y + 5, 'h');
      break;
    default: // short
      top(); row(Y + 5, 3, 5, 'h'); row(Y + 5, 9, 12, 'h'); put(3, Y + 6, 'h'); put(12, Y + 6, 'h');
  }

  return outline(g.map((r) => r.join('')));
}

/** Le petit personnage de chacun, en pixel art comme les animaux. */
export function Avatar({ look, size = 100, wave = false }: { look: Look; size?: number; wave?: boolean }) {
  const grid = useMemo(() => buildAvatar(look, wave), [look, wave]);
  const palette = useMemo(() => {
    const cloth = OUTFIT_COLORS[look.outfitColor % OUTFIT_COLORS.length];
    return {
      o: INK,
      e: INK,
      k: SKINS[look.skin % SKINS.length],
      h: HAIR_COLORS[look.hairColor % HAIR_COLORS.length],
      c: cloth,
      C: darken(cloth, 0.18),
      l: look.outfit === 'overalls' ? darken(cloth, 0.3) : '#4a4a72',
      f: '#3a3350',
      r: '#ef8c7c',
      m: '#c65b6b',
      W: CREAM,
    };
  }, [look]);
  // Même proportions que l'ancienne version (largeur × 1,4) : on centre la grille.
  return <PixelSprite grid={grid} palette={palette} size={size * 0.82} />;
}
