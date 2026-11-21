import React, { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';

/** Grille du décor : 90 × 135 « gros pixels » (1 pixel = 4 unités de la scène 360 × 540). */
export const GW = 90;
export const GH = 135;

type Px = [number, number, number, number, string]; // x, y, largeur, hauteur, couleur

const INK = '#26203a';

/**
 * Le décor du village en pixel art, avec la palette de l'ancienne ferme :
 * ciel en bandes, collines, herbe, chemin, maison, deux étals, l'enclos du
 * refuge avec sa niche et sa mare. Version nuit incluse.
 */
export function VillageScene({ width, night }: { width: number; night: boolean }) {
  const rects = useMemo(() => buildScene(night), [night]);
  return (
    <Svg width={width} height={(width * GH) / GW} viewBox={`0 0 ${GW} ${GH}`}>
      {rects.map(([x, y, w, h, c], i) => (
        <Rect key={i} x={x} y={y} width={w + 0.03} height={h + 0.03} fill={c} />
      ))}
    </Svg>
  );
}

function buildScene(night: boolean): Px[] {
  const c = night
    ? {
        sky: ['#141131', '#1c1840', '#29234e'],
        hill1: '#3a4a3a', hill2: '#2f3d30', grass: '#2c3a2c', tuft: '#26332a', pen: '#34463a',
        path: '#6b5a44', wood: '#5b4632', woodDark: '#45351f', pond: '#2a4a63', tree: '#33502f', treeDark: '#2a4428',
        wall: '#8a6f47', roof: '#7a3b3b', roofDark: '#5e2c2c', door: '#4a2323', win: '#f8ce93',
        awn1: '#8e4a52', awn2: '#9d9488', awn3: '#4f4880', cloud: '#2b2752',
        kennel: '#7a5a3a', kennelRoof: '#5b4632', hole: '#241c18',
      }
    : {
        sky: ['#AEE0F3', '#C6E7EA', '#E4F1D9'],
        hill1: '#BFD9AE', hill2: '#A8C3A0', grass: '#93B788', tuft: '#84a97a', pen: '#a6c99a',
        path: '#e6cf9f', wood: '#8A6D4B', woodDark: '#6c5235', pond: '#6FB6D6', tree: '#6FA65E', treeDark: '#5a8c4b',
        wall: '#E0C089', roof: '#C0584E', roofDark: '#9c443c', door: '#7d3830', win: '#8FD0E8',
        awn1: '#ef8c7c', awn2: '#f3ece1', awn3: '#9C93C4', cloud: '#f3ece1',
        kennel: '#D6A15C', kennelRoof: '#8A6D4B', hole: '#3a2a1c',
      };
  const r: Px[] = [];
  const px = (x: number, y: number, w: number, h: number, col: string) => r.push([x, y, w, h, col]);

  // Ciel en trois bandes + astre.
  px(0, 0, GW, 12, c.sky[0]);
  px(0, 12, GW, 12, c.sky[1]);
  px(0, 24, GW, 14, c.sky[2]);
  if (night) {
    [[8, 5], [20, 12], [33, 4], [47, 9], [58, 3], [64, 15], [14, 20], [40, 18], [85, 6]].forEach(([x, y]) => px(x, y, 1, 1, '#F3ECE1'));
    px(74, 5, 5, 7, '#F3ECE1'); px(73, 6, 1, 5, '#F3ECE1'); px(79, 6, 1, 5, '#F3ECE1');
    px(76, 5, 4, 6, c.sky[0]); // croissant
  } else {
    px(74, 6, 6, 6, '#F2A65A'); px(73, 7, 8, 4, '#F2A65A'); px(75, 5, 4, 8, '#F2A65A');
    px(75, 7, 4, 4, '#F8CE93');
  }
  // Nuages.
  const cloud = (x: number, y: number) => { px(x + 2, y, 6, 2, c.cloud); px(x, y + 2, 12, 2, c.cloud); px(x + 1, y + 4, 10, 1, c.cloud); };
  cloud(8, 8); cloud(44, 14);

  // Collines (colonne par colonne, façon escalier).
  for (let x = 0; x < GW; x++) {
    const t1 = 27 + Math.round(4 * Math.sin(x / 8));
    px(x, t1, 1, 38 - t1, c.hill1);
    const t2 = 32 + Math.round(3 * Math.sin(x / 6 + 2));
    px(x, t2, 1, 38 - t2, c.hill2);
  }
  // Herbe.
  px(0, 37, GW, GH - 37, c.grass);
  for (let i = 0; i < 46; i++) {
    const x = (i * 37) % GW;
    const y = 40 + ((i * 53) % 90);
    px(x, y, 1, 1, c.tuft); px(x + 2, y - 1, 1, 1, c.tuft);
  }
  // Petites fleurs.
  [[30, 44], [50, 74], [86, 70], [3, 84], [62, 86], [24, 88]].forEach(([x, y], i) => {
    px(x, y, 1, 1, ['#ef8c7c', '#F3ECE1', '#F2D06B'][i % 3]);
    px(x + 1, y + 1, 1, 1, ['#F3ECE1', '#F2D06B', '#ef8c7c'][i % 3]);
  });

  // Arbre (entre les étals et la maison).
  px(46, 30, 2, 9, c.woodDark);
  px(42, 22, 10, 8, c.tree); px(43, 20, 8, 2, c.tree); px(41, 24, 12, 4, c.tree);
  px(44, 27, 6, 2, c.treeDark); px(42, 23, 2, 2, c.treeDark);

  // Chemins : de la porte de l'enclos à la maison, et vers les étals.
  px(43, 62, 3, 32, c.path);
  px(43, 61, 27, 3, c.path);
  px(68, 58, 3, 5, c.path);
  px(34, 47, 10, 3, c.path); px(43, 47, 3, 15, c.path);
  px(34, 68, 10, 3, c.path);

  // Maison (droite).
  px(56, 40, 30, 20, c.wall);
  px(55, 59, 32, 1, INK);
  for (let i = 0; i < 9; i++) px(53 + i * 2, 39 - i, 36 - i * 4, 1, i % 3 === 0 ? c.roofDark : c.roof);
  px(52, 39, 38, 2, c.roofDark);
  px(80, 27, 3, 7, c.wood); px(79, 26, 5, 1, INK);
  px(67, 49, 6, 11, c.door); px(71, 54, 1, 1, '#F2D06B');
  const win = (x: number) => { px(x, 44, 7, 6, INK); px(x + 1, 45, 5, 4, c.win); px(x + 3, 45, 1, 4, c.wall); px(x + 1, 47, 5, 1, c.wall); };
  win(59); win(76);
  px(69, 42, 2, 2, '#ef8c7c'); // petit cœur au-dessus de la porte
  px(68, 42, 1, 1, '#ef8c7c'); px(71, 42, 1, 1, '#ef8c7c'); px(69, 44, 2, 1, '#ef8c7c');

  // Étals : marché (nourriture des animaux) et notre marché.
  const stall = (y: number, a: string, b: string, goods: string[]) => {
    px(7, y + 2, 1, 12, c.woodDark); px(33, y + 2, 1, 12, c.woodDark);
    for (let i = 0; i < 7; i++) px(5 + i * 4, y, 4, 3, i % 2 ? b : a);
    for (let i = 0; i < 7; i++) px(6 + i * 4, y + 3, 2, 1, i % 2 ? b : a);
    px(5, y - 1, 28, 1, INK);
    px(5, y + 10, 30, 5, c.wood); px(5, y + 15, 30, 1, c.woodDark);
    goods.forEach((g, i) => { px(9 + i * 8, y + 8, 4, 2, g); px(10 + i * 8, y + 7, 2, 1, g); });
  };
  stall(36, c.awn1, c.awn2, ['#F2A65A', '#A8C3A0', '#F2D06B']);
  stall(58, c.awn3, c.awn2, ['#ef8c7c', '#F3ECE1', '#D6A15C']);

  // Enclos du refuge.
  px(5, 95, 80, 36, c.pen);
  for (let x = 5; x <= 84; x += 6) {
    if (x > 38 && x < 50) continue; // portail ouvert
    px(x, 93, 2, 9, c.wood); px(x, 93, 2, 1, c.woodDark);
  }
  px(5, 95, 35, 1, c.wood); px(5, 99, 35, 1, c.wood);
  px(50, 95, 35, 1, c.wood); px(50, 99, 35, 1, c.wood);
  // Niche.
  px(71, 118, 12, 10, c.kennel);
  for (let i = 0; i < 5; i++) px(70 + i, 117 - i, 14 - i * 2, 1, c.kennelRoof);
  px(75, 122, 4, 6, c.hole); px(76, 121, 2, 1, c.hole);
  // Mare.
  px(9, 121, 14, 6, c.pond); px(11, 120, 10, 1, c.pond); px(11, 127, 10, 1, c.pond);
  px(12, 122, 3, 1, '#F3ECE1');
  // Écuelle.
  px(62, 126, 5, 2, '#9C93C4'); px(63, 125, 3, 1, '#F2A65A');

  return r;
}
