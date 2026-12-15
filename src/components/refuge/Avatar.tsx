import React, { useMemo } from 'react';
import { PixelSprite } from './PixelSprite';
import { INK, CREAM, outline, type Grid } from '../../lib/pixelArt';
import { HAIR_COLORS, OUTFIT_COLORS, SKINS, type Look } from '../../lib/refuge';

const W = 16;
const H = 34;

function darken(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amt))));
  return `#${((c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
}
function lighten(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * amt)));
  return `#${((c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
}

/** Accessoires réservés aux personnages du village (le marchand…). */
export type Extras = { beard?: boolean; glasses?: boolean; hat?: boolean; apron?: boolean };

/**
 * Construit le personnage pixel par pixel (16 × 34), avec des proportions
 * plus réalistes (tête ≈ 1/3) et des ombres. Couches : cheveux de derrière →
 * corps → tête → visage → cheveux de devant, puis contour automatique.
 * Rôles : k peau, K peau ombrée, h cheveux, H cheveux ombrés, j reflet,
 * c tenue, C tenue ombrée, d tenue claire, l pantalon, L pantalon ombré,
 * f chaussures, F reflet chaussures, e yeux, W blanc, r joues, m bouche,
 * g lunettes, a tablier, t chapeau, T bord du chapeau.
 */
export function buildAvatar(look: Look, wave = false, extras: Extras = {}): Grid {
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill('.'));
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
  };
  const row = (y: number, x1: number, x2: number, c: string) => {
    for (let x = x1; x <= x2; x++) put(x, y, c);
  };
  const Y = 2; // marge en haut (chignon, épis, contour)
  const fem = look.body === 'f';

  // ── Cheveux de derrière ──
  const backSides = (y1: number, y2: number, wave = false) => {
    for (let y = y1; y <= y2; y++) {
      const o = wave && (y % 4 === 1 || y % 4 === 2) ? 1 : 0;
      row(Y + y, 2 - o, 3, y > y2 - 2 ? 'H' : 'h');
      row(Y + y, 12, 13 + o, 'H');
    }
  };
  if (look.hair === 'long') backSides(4, 17);
  if (look.hair === 'wavy') backSides(4, 18, true);
  if (look.hair === 'bob') backSides(4, 10);
  if (look.hair === 'pony') for (let y = 3; y <= 15; y++) row(Y + y, 13, y > 6 && y < 13 ? 14 : 13, y % 3 ? 'h' : 'H');
  if (look.hair === 'braids') {
    for (let y = 4; y <= 17; y++) {
      const c = y % 2 ? 'H' : 'h';
      put(3, Y + y, c); put(12, Y + y, c);
      if (y >= 9) { put(2, Y + y, y % 2 ? 'h' : 'H'); put(13, Y + y, y % 2 ? 'h' : 'H'); }
    }
    row(Y + 18, 2, 3, 'm'); row(Y + 18, 12, 13, 'm');
  }

  // ── Corps ──
  const dress = look.outfit === 'dress';
  const overalls = look.outfit === 'overalls';
  const hoodie = look.outfit === 'hoodie';
  row(Y + 11, 7, 8, 'K'); // cou
  if (hoodie) row(Y + 11, 5, 10, 'C'); // capuche derrière la nuque
  // Buste : épaules arrondies, ombre à droite, lumière à gauche.
  row(Y + 12, 5, 10, 'c');
  for (let y = 13; y <= 19; y++) { row(Y + y, 4, 11, 'c'); put(4, Y + y, 'd'); put(11, Y + y, 'C'); }
  if (look.outfit === 'tee') { put(7, Y + 12, 'k'); put(8, Y + 12, 'k'); }
  if (hoodie) { put(7, Y + 13, 'W'); put(8, Y + 13, 'W'); put(7, Y + 14, 'W'); put(8, Y + 14, 'W'); row(Y + 17, 6, 9, 'C'); }
  if (overalls) {
    row(Y + 12, 5, 10, 'd');
    for (let y = 13; y <= 15; y++) { row(Y + y, 4, 11, 'd'); put(11, Y + y, 'C'); }
    put(5, Y + 12, 'l'); put(10, Y + 12, 'l'); put(5, Y + 13, 'l'); put(10, Y + 13, 'l');
    for (let y = 14; y <= 19; y++) { row(Y + y, 5, 10, 'l'); put(10, Y + y, 'L'); }
    put(5, Y + 15, 'F'); put(10, Y + 15, 'F');
  }
  if (dress) {
    put(7, Y + 12, 'k'); put(8, Y + 12, 'k');
    row(Y + 18, 4, 11, 'C'); // ceinture
  }
  // Bras (2 px) : manche puis avant-bras, main.
  const sleeveEnd = hoodie ? 19 : 14;
  const arm = (x: number, flip: boolean) => {
    for (let y = 13; y <= 19; y++) {
      const c = y <= sleeveEnd ? (flip ? 'C' : 'c') : flip ? 'K' : 'k';
      put(x, Y + y, c); put(x + 1, Y + y, y <= sleeveEnd ? 'C' : 'K');
    }
    row(Y + 20, x, x + 1, 'k');
  };
  arm(2, false);
  if (wave) {
    for (let y = 7; y <= 13; y++) { put(12, Y + y, y >= 12 ? 'c' : hoodie ? 'c' : 'k'); put(13, Y + y, y >= 12 ? 'C' : hoodie ? 'C' : 'K'); }
    row(Y + 6, 12, 13, 'k');
  } else {
    arm(12, true);
  }

  // ── Jambes ──
  if (dress) {
    for (let y = 19; y <= 23; y++) {
      const o = y >= 21 ? 1 : 0;
      row(Y + y, 4 - o, 11 + o, 'c'); put(11 + o, Y + y, 'C'); put(4 - o, Y + y, 'd');
    }
    row(Y + 23, 3, 12, 'C');
    for (let y = 24; y <= 28; y++) { row(Y + y, 5, 6, 'k'); put(6, Y + y, 'K'); row(Y + y, 9, 10, 'k'); put(10, Y + y, 'K'); }
  } else {
    row(Y + 20, 4, 11, 'l'); put(11, Y + 20, 'L');
    for (let y = 21; y <= 28; y++) {
      row(Y + y, 4, 6, 'l'); put(7, Y + y, 'L');
      row(Y + y, 8, 10, 'l'); put(11, Y + y, 'L');
    }
  }
  if (extras.apron) for (let y = 15; y <= 24; y++) row(Y + y, 5, 10, y === 15 ? 'a' : 'a');
  // Chaussures.
  row(Y + 29, 3, 7, 'f'); row(Y + 29, 8, 12, 'f');
  put(4, Y + 29, 'F'); put(9, Y + 29, 'F');

  // ── Tête (8 de large) ──
  row(Y + 1, 5, 10, 'k');
  for (let y = 2; y <= 8; y++) row(Y + y, 4, 11, 'k');
  row(Y + 9, 5, 10, 'k');
  row(Y + 10, 6, 9, 'K'); // menton dans l'ombre
  for (let y = 3; y <= 8; y++) put(11, Y + y, 'K');
  // Oreilles.
  put(3, Y + 5, 'k'); put(3, Y + 6, 'K'); put(12, Y + 5, 'K'); put(12, Y + 6, 'K');

  // ── Visage ──
  const ey = Y + 5;
  switch (look.eyes) {
    case 'happy':
      put(5, ey, 'e'); put(6, ey - 1, 'e'); put(9, ey - 1, 'e'); put(10, ey, 'e');
      break;
    case 'round':
      put(5, ey - 1, 'W'); put(6, ey - 1, 'e'); put(5, ey, 'e'); put(6, ey, 'e');
      put(9, ey - 1, 'e'); put(10, ey - 1, 'W'); put(9, ey, 'e'); put(10, ey, 'e');
      break;
    case 'lash':
      put(5, ey, 'W'); put(6, ey, 'e'); put(9, ey, 'e'); put(10, ey, 'W');
      put(4, ey - 1, 'e'); put(5, ey - 1, 'e'); put(10, ey - 1, 'e'); put(11, ey - 1, 'e');
      break;
    default:
      put(5, ey, 'W'); put(6, ey, 'e'); put(9, ey, 'e'); put(10, ey, 'W');
  }
  if (look.eyes !== 'happy' && look.eyes !== 'lash') {
    // Sourcils : fins pour elle, plus marqués pour lui.
    if (fem) { put(5, ey - 2, 'H'); put(6, ey - 2, 'H'); put(9, ey - 2, 'H'); put(10, ey - 2, 'H'); }
    else { row(ey - 2, 4, 6, 'H'); row(ey - 2, 9, 11, 'H'); }
  }
  put(8, Y + 6, 'K'); // nez
  if (fem) { put(5, Y + 7, 'r'); put(10, Y + 7, 'r'); }
  row(Y + 8, 7, 8, 'm');
  if (extras.glasses) { put(4, ey, 'g'); put(7, ey, 'g'); put(8, ey, 'g'); put(11, ey, 'g'); put(5, ey + 1, 'g'); put(6, ey + 1, 'g'); put(9, ey + 1, 'g'); put(10, ey + 1, 'g'); }
  if (extras.beard) { row(Y + 7, 4, 11, 'h'); row(Y + 8, 4, 6, 'h'); row(Y + 8, 9, 11, 'h'); row(Y + 9, 5, 10, 'h'); row(Y + 10, 6, 9, 'H'); put(7, Y + 8, 'm'); put(8, Y + 8, 'm'); }

  // ── Cheveux de devant ──
  const top = () => {
    row(Y + 0, 5, 10, 'h');
    row(Y + 1, 4, 11, 'h');
    row(Y + 2, 3, 12, 'h');
    put(11, Y + 1, 'H'); put(12, Y + 2, 'H');
    put(6, Y + 0, 'j'); put(5, Y + 1, 'j'); put(6, Y + 1, 'j');
  };
  const sides = (to: number) => { for (let y = 3; y <= to; y++) { put(3, Y + y, 'h'); put(12, Y + y, 'H'); } };
  switch (look.hair) {
    case 'buzz':
      row(Y + 0, 5, 10, 'H'); row(Y + 1, 4, 11, 'H'); put(3, Y + 2, 'H'); put(12, Y + 2, 'H');
      break;
    case 'spiky':
      top(); put(4, Y - 1, 'h'); put(7, Y - 1, 'h'); put(10, Y - 1, 'H'); put(6, Y - 2, 'h'); put(9, Y - 2, 'h');
      row(Y + 3, 4, 5, 'h'); put(7, Y + 3, 'h'); row(Y + 3, 10, 11, 'H'); sides(4);
      break;
    case 'curly':
      top(); row(Y - 1, 5, 10, 'h'); row(Y + 3, 4, 11, 'h'); sides(7);
      for (let y = 3; y <= 7; y++) { put(2, Y + y, 'h'); put(13, Y + y, 'H'); }
      put(5, Y + 3, 'H'); put(8, Y + 3, 'H'); put(10, Y + 3, 'H'); put(5, Y - 1, 'j');
      break;
    case 'bun':
      top(); row(Y - 2, 6, 9, 'h'); row(Y - 1, 6, 9, 'H'); put(7, Y - 2, 'j');
      row(Y + 3, 4, 6, 'h'); row(Y + 3, 9, 11, 'H'); sides(5);
      break;
    case 'quiff':
      top(); row(Y - 1, 5, 11, 'h'); row(Y - 2, 7, 10, 'h'); put(8, Y - 2, 'j'); put(12, Y - 1, 'H');
      put(4, Y + 3, 'h'); put(11, Y + 3, 'H'); sides(4);
      break;
    case 'side':
      top(); row(Y + 3, 4, 8, 'h'); row(Y + 4, 4, 5, 'h'); put(11, Y + 3, 'H'); sides(4);
      break;
    case 'wavy':
    case 'braids':
    case 'long':
      top(); row(Y + 3, 4, 6, 'h'); row(Y + 3, 9, 11, 'H'); sides(8);
      put(7, Y + 1, 'k');
      break;
    case 'bob':
      top(); row(Y + 3, 4, 11, 'h'); put(11, Y + 3, 'H'); sides(8);
      break;
    case 'pony':
      top(); row(Y + 3, 4, 8, 'h'); put(11, Y + 3, 'H'); sides(4);
      break;
    default: // short
      top(); row(Y + 3, 4, 5, 'h'); row(Y + 3, 9, 11, 'H'); sides(4);
  }
  if (extras.hat) {
    row(Y - 2, 5, 10, 't'); row(Y - 1, 4, 11, 't'); row(Y + 0, 4, 11, 't'); row(Y + 1, 4, 11, 'C');
    row(Y + 2, 1, 14, 'T');
  }

  return outline(g.map((r) => r.join('')));
}

/** Le petit personnage de chacun, en pixel art comme les animaux. */
export function Avatar({
  look,
  size = 100,
  wave = false,
  extras,
}: {
  look: Look;
  size?: number;
  wave?: boolean;
  extras?: Extras;
}) {
  const grid = useMemo(() => buildAvatar(look, wave, extras), [look, wave, extras]);
  const palette = useMemo(() => avatarPalette(look), [look]);
  // Même hauteur que l'ancienne version : la silhouette est simplement plus fine.
  return <PixelSprite grid={grid} palette={palette} size={size * 0.65} />;
}

/** Couleurs du personnage (rôles de buildAvatar). */
export function avatarPalette(look: Look): Record<string, string> {
  const cloth = OUTFIT_COLORS[look.outfitColor % OUTFIT_COLORS.length];
  const skin = SKINS[look.skin % SKINS.length];
  const hair = HAIR_COLORS[look.hairColor % HAIR_COLORS.length];
  const pants = look.outfit === 'overalls' ? darken(cloth === '#FFFFFF' ? '#7FB0E0' : cloth, 0.3) : '#4a5078';
  return {
    o: INK,
    e: INK,
    k: skin,
    K: darken(skin, 0.13),
    h: hair,
    H: darken(hair, 0.25),
    j: lighten(hair, 0.3),
    c: cloth,
    C: darken(cloth, 0.18),
    d: lighten(cloth, 0.18),
    l: pants,
    L: darken(pants, 0.25),
    f: '#5a3d2b',
    F: '#7c5640',
    r: '#f0a090',
    m: look.body === 'f' ? '#c8506a' : '#a8606a',
    W: CREAM,
    g: '#3a3350',
    a: '#E9DCC4',
    t: '#C9A15A',
    T: '#A57F3E',
  };
}
