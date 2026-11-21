import React, { useMemo } from 'react';
import Svg, { G, Rect } from 'react-native-svg';
import type { Grid } from '../../lib/pixelArt';

/**
 * Dessine une grille de pixel art (un caractère = un pixel) en carrés nets.
 * Les pixels voisins de même couleur sont regroupés en une seule bande pour
 * rester léger à afficher.
 */
export function PixelSprite({
  grid,
  palette,
  size,
  flip = false,
}: {
  grid: Grid;
  palette: Record<string, string>;
  /** Largeur affichée (la hauteur suit les proportions de la grille). */
  size: number;
  flip?: boolean;
}) {
  const w = grid[0]?.length ?? 16;
  const h = grid.length;
  const rects = useMemo(() => {
    const out: { x: number; y: number; len: number; fill: string }[] = [];
    grid.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const c = row[x];
        if (c === '.' || !palette[c]) {
          x++;
          continue;
        }
        let len = 1;
        while (x + len < row.length && row[x + len] === c) len++;
        out.push({ x, y, len, fill: palette[c] });
        x += len;
      }
    });
    return out;
  }, [grid, palette]);

  return (
    <Svg width={size} height={(size * h) / w} viewBox={`0 0 ${w} ${h}`}>
      <G transform={flip ? `translate(${w},0) scale(-1,1)` : undefined}>
        {rects.map((r, i) => (
          // +0.02 : évite les fines lignes entre deux bandes sur certains écrans.
          <Rect key={i} x={r.x} y={r.y} width={r.len + 0.08} height={1.08} fill={r.fill} />
        ))}
      </G>
    </Svg>
  );
}
