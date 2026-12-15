import React, { useMemo } from 'react';
import {
  Atlas,
  Canvas,
  FilterMode,
  MipmapMode,
  Rect,
  Circle,
  Path,
  BlurMask,
  Skia,
  useImage,
  type SkRect,
  type SkRSXform,
} from '@shopify/react-native-skia';

/**
 * Le décor du village, en tuiles Kenney « Tiny Town » et « Tiny Farm »
 * (licence CC0, voir assets/refuge/kenney/License.txt).
 *
 * La scène fait 360 × 540 unités : une grille de 12 × 18 tuiles de 30 unités.
 */
export const TILE = 30;
export const COLS = 12;
export const ROWS = 18;

const SRC = 16; // taille d'une tuile dans les planches
const GAP = 1; // espace entre les tuiles dans les planches

type Sheet = 'town' | 'farm';
type Cell = { s: Sheet; t: number; c: number; r: number };

// ─── Tuiles utilisées ───────────────────────────────────────────────
const T = {
  grass: [0, 0, 0, 1, 0, 2],
  path: { tl: 12, t: 13, tr: 14, l: 24, m: 25, r: 26, bl: 36, b: 37, br: 38 },
  // Arbres d'une case (rond, petit sapin) ; les grands arbres font 2 cases (haut + bas).
  tree: 16,
  smallPine: 28,
  autumnTree: 15,
  smallAutumn: 27,
  tallTop: 4,
  tallAutumnTop: 3,
  bush: 5,
  sprout: 17,
  mushrooms: 29,
  fence: { tl: 44, t: 45, tr: 46, l: 56, r: 58, bl: 68, b: 69, br: 70, endL: 80, mid: 81, endR: 82 },
  roofRed: { l: 52, m: 53, r: 54, l2: 64, m2: 65, r2: 66, gable: 67 },
  wallWood: { l: 72, m: 73, r: 75, win: 84, door: 86 },
  sign: 83,
  hive: 94,
  well: [92, 104],
  bag: 107,
};
const F = {
  crate: [11, 23, 35, 47, 59, 71],
  sack: [9, 21, 33, 45, 57, 69],
  soil: { l: 48, m: 49, r: 50, end: 51 },
  crops: [66, 30, 54, 42, 18, 6],
  barrel: 85,
  hay: 96,
  hayRoll: 97,
  troughWater: [110, 111],
  troughFood: [112, 113],
  sunflower: 83,
};

/** Zones de la carte (en tuiles), partagées avec Village.tsx. */
export const MAP = {
  house: { c: 7, r: 2, w: 4, h: 4 },
  market: { c: 1, r: 4, w: 4, h: 2 },
  ourMarket: { c: 1, r: 8, w: 4, h: 2 },
  field: { c: 8, r: 9, w: 3, h: 2 },
  board: { c: 10, r: 13 },
  pen: { c: 0, r: 12, w: 12, h: 6 },
  gate: { c: 5, w: 2 },
};

/** Petit générateur stable (même décor à chaque affichage). */
function rnd(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Le petit lac (en tuiles), au-dessus de la carte quand l'écran est haut. */
function lakeBox(top: number) {
  return { c0: 3, c1: 8, r0: -Math.min(top - 1, 3), r1: -1 };
}
function inLake(c: number, r: number, top: number) {
  if (top < 4) return false;
  const L = lakeBox(top);
  return c >= L.c0 && c <= L.c1 && r >= L.r0 && r <= L.r1;
}

/** Dessine une grille de pixel art (Avatar, etc.) en chemins Skia, une couleur par chemin. */
export function gridPaths(grid: string[], palette: Record<string, string>, x0: number, y0: number, px: number) {
  const byColor = new Map<string, ReturnType<typeof Skia.Path.Make>>();
  grid.forEach((line, y) => {
    let x = 0;
    while (x < line.length) {
      const ch = line[x];
      const col = palette[ch];
      if (ch === '.' || !col) { x++; continue; }
      let len = 1;
      while (x + len < line.length && line[x + len] === ch) len++;
      let p = byColor.get(col);
      if (!p) { p = Skia.Path.Make(); byColor.set(col, p); }
      p.addRect(Skia.XYWHRect(x0 + x * px, y0 + y * px, len * px + 0.4, px + 0.4));
      x += len;
    }
  });
  return [...byColor.entries()].map(([color, path]) => ({ color, path }));
}

/** Le lac en pixels (même taille de pixel que les tuiles) : rive, eau, reflets. */
function lakePaths(top: number, k: number) {
  const L = lakeBox(top);
  const px = (TILE * k) / SRC;
  const W = (L.c1 - L.c0 + 1) * SRC;
  const H = (L.r1 - L.r0 + 1) * SRC;
  const a = W / 2 - 3;
  const b = H / 2 - 3;
  const rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let line = '';
    const dy = y - H / 2 + 0.5;
    for (let x = 0; x < W; x++) {
      const dx = x - W / 2 + 0.5;
      // Bord un peu irrégulier pour un aspect naturel.
      const wob = Math.sin(x * 0.35) * 1.2 + Math.cos(y * 0.5) * 0.8;
      const e = (dx * dx) / ((a + wob) * (a + wob)) + (dy * dy) / (b * b);
      const deep = (dx * dx) / (a * a * 0.36) + (dy * dy) / (b * b * 0.3);
      let ch = '.';
      if (e <= 1.42) ch = 'o';
      if (e <= 1.28) ch = 's';
      if (e <= 1) ch = 'w';
      if (deep <= 1) ch = 'd';
      line += ch;
    }
    rows.push(line);
  }
  // Petits reflets.
  const glint = (x: number, y: number, n: number) => {
    if (!rows[y]) return;
    const r = rows[y].split('');
    for (let i = 0; i < n; i++) if (r[x + i] === 'w' || r[x + i] === 'd') r[x + i] = 'g';
    rows[y] = r.join('');
  };
  glint(Math.round(W * 0.28), Math.round(H * 0.35), 5);
  glint(Math.round(W * 0.6), Math.round(H * 0.55), 4);
  glint(Math.round(W * 0.42), Math.round(H * 0.72), 3);
  return gridPaths(
    rows,
    { o: '#3b2f3f', s: '#E2C28B', w: '#62B6DA', d: '#4E9FCB', g: '#C9EEF8' },
    L.c0 * TILE * k,
    (L.r0 + top) * TILE * k,
    px,
  );
}

function buildCells(top: number, bottom: number): { ground: Cell[]; props: Cell[] } {
  const ground: Cell[] = [];
  const props: Cell[] = [];
  const put = (s: Sheet, t: number, c: number, r: number) => props.push({ s, t, c, r });

  // Chemins : un ensemble de cases, puis le bon bord selon les voisines.
  const path = new Set<string>();
  const addPath = (c0: number, r0: number, w: number, h: number) => {
    for (let c = c0; c < c0 + w; c++) for (let r = r0; r < r0 + h; r++) path.add(`${c},${r}`);
  };
  addPath(1, 6, 10, 2); // grande allée devant la maison et le marché
  addPath(MAP.gate.c, 8, MAP.gate.w, 5); // descente vers le portail du refuge
  addPath(8, 5, 2, 1); // perron de la maison
  const isPath = (c: number, r: number) => path.has(`${c},${r}`);

  for (let r = -top; r < ROWS + bottom; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isPath(c, r)) {
        const n = isPath(c, r - 1), s = isPath(c, r + 1), w = isPath(c - 1, r), e = isPath(c + 1, r);
        const p = T.path;
        const t =
          !n && !w ? p.tl : !n && !e ? p.tr : !s && !w ? p.bl : !s && !e ? p.br
          : !n ? p.t : !s ? p.b : !w ? p.l : !e ? p.r : p.m;
        ground.push({ s: 'town', t, c, r });
      } else {
        ground.push({ s: 'town', t: T.grass[Math.floor(rnd(c * 31 + (r + 40) * 7) * T.grass.length)], c, r });
      }
    }
  }

  // Au-dessus de la carte (écrans hauts) : une rangée de grands arbres tout
  // en haut, puis un petit lac entouré de roseaux.
  for (let r = -top; r < 0; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = r + top; // 0 = tout en haut de l'écran
      const pick = rnd(c * 13 + d * 17);
      if (d === 0) put('town', c % 2 ? T.tallTop : T.tallAutumnTop, c, r);
      else if (d === 1) put('town', c % 2 ? T.tree : T.autumnTree, c, r);
      else if (inLake(c, r, top)) continue;
      else if ((c <= 1 || c >= 10) && pick < 0.7) put('town', pick < 0.35 ? T.tree : T.smallPine, c, r);
      else if (pick < 0.08) put('town', T.bush, c, r);
    }
  }
  if (top >= 4) {
    const L = lakeBox(top);
    [[L.c0 - 1, L.r1], [L.c1 + 1, L.r0 + 1], [L.c0, L.r1 + 1], [L.c1, L.r1 + 1]].forEach(([c, r]) => {
      if (r < 0) put('town', T.sprout, c, r);
    });
  }
  // Sous l'enclos (écrans hauts) : prairie fleurie.
  for (let r = ROWS; r < ROWS + bottom; r++) {
    for (let c = 0; c < COLS; c++) {
      const pick = rnd(c * 29 + r * 11);
      if (pick < 0.12) put('town', T.tree, c, r);
      else if (pick < 0.2) put('town', T.smallPine, c, r);
      else if (pick < 0.26) put('town', T.bush, c, r);
      else if (pick < 0.3) put('farm', F.sunflower, c, r);
    }
  }

  // Lisière du village : quelques grands arbres (2 cases) sur les côtés.
  [[0, 0], [11, 0], [5, 0]].forEach(([c, r]) => { put('town', T.tallTop, c, r); put('town', T.tree, c, r + 1); });
  [[1, 0], [10, 1], [3, 0]].forEach(([c, r]) => put('town', T.smallPine, c, r));
  put('town', T.autumnTree, 9, 0);
  [[0, 2], [11, 3], [11, 2]].forEach(([c, r], i) => put('town', i === 1 ? T.smallAutumn : T.smallPine, c, r));
  put('town', T.bush, 3, 2);
  put('town', T.mushrooms, 6, 2);
  put('town', T.sprout, 4, 1);

  // Notre maison (toit rouge, murs en bois).
  const H = MAP.house;
  const R = T.roofRed;
  put('town', R.l, H.c, H.r); put('town', R.m, H.c + 1, H.r); put('town', R.m, H.c + 2, H.r); put('town', R.r, H.c + 3, H.r);
  put('town', R.l2, H.c, H.r + 1); put('town', R.gable, H.c + 1, H.r + 1); put('town', R.m2, H.c + 2, H.r + 1); put('town', R.r2, H.c + 3, H.r + 1);
  const W = T.wallWood;
  put('town', W.l, H.c, H.r + 2); put('town', W.win, H.c + 1, H.r + 2); put('town', W.m, H.c + 2, H.r + 2); put('town', W.r, H.c + 3, H.r + 2);
  put('town', W.l, H.c, H.r + 3); put('town', W.door, H.c + 1, H.r + 3); put('town', W.win, H.c + 2, H.r + 3); put('town', W.r, H.c + 3, H.r + 3);
  put('farm', F.sunflower, H.c - 1, H.r + 3);

  // Le marché : sacs et cagettes de légumes, avec son panneau.
  const M = MAP.market;
  put('town', T.sign, M.c - 1 < 0 ? M.c : M.c - 1, M.r + 1);
  for (let i = 0; i < M.w; i++) {
    put('farm', F.sack[i], M.c + i, M.r);
    put('farm', F.crate[i], M.c + i, M.r + 1);
  }

  // Notre marché : ruches, tonneau, foin et panier.
  const O = MAP.ourMarket;
  put('town', T.hive, O.c, O.r); put('town', T.hive, O.c + 1, O.r);
  put('farm', F.barrel, O.c + 2, O.r); put('farm', F.hayRoll, O.c + 3, O.r);
  put('farm', F.crate[4], O.c, O.r + 1); put('farm', F.crate[5], O.c + 1, O.r + 1);
  put('town', T.bag, O.c + 2, O.r + 1); put('farm', F.sack[4], O.c + 3, O.r + 1);

  // Le potager, à côté de l'allée.
  const P = MAP.field;
  for (let r = P.r; r < P.r + P.h; r++) {
    for (let i = 0; i < P.w; i++) {
      put('farm', i === 0 ? F.soil.l : i === P.w - 1 ? F.soil.end : F.soil.m, P.c + i, r);
      put('farm', F.crops[(i + r) % F.crops.length], P.c + i, r);
    }
  }
  put('town', T.well[0], 11, 9); put('town', T.well[1], 11, 10);

  // L'enclos du refuge : clôture avec un portail ouvert en haut.
  const E = MAP.pen;
  const fe = T.fence;
  for (let c = E.c; c < E.c + E.w; c++) {
    const top = E.r, bot = E.r + E.h - 1;
    if (c === E.c) { put('town', fe.tl, c, top); put('town', fe.bl, c, bot); continue; }
    if (c === E.c + E.w - 1) { put('town', fe.tr, c, top); put('town', fe.br, c, bot); continue; }
    put('town', fe.t, c, bot);
    if (c >= MAP.gate.c && c < MAP.gate.c + MAP.gate.w) continue; // portail
    put('town', c === MAP.gate.c - 1 ? fe.endR : c === MAP.gate.c + MAP.gate.w ? fe.endL : fe.t, c, top);
  }
  for (let r = E.r + 1; r < E.r + E.h - 1; r++) {
    put('town', fe.l, E.c, r);
    put('town', fe.r, E.c + E.w - 1, r);
  }
  put('farm', F.troughWater[0], 1, 16); put('farm', F.troughWater[1], 2, 16);
  put('farm', F.troughFood[0], 9, 16); put('farm', F.troughFood[1], 10, 16);
  put('farm', F.hay, 7, 16);
  // Le panneau d'affichage, en haut à droite de l'enclos.
  put('town', T.sign, MAP.board.c, MAP.board.r);
  put('town', T.bush, 1, 13);

  return { ground, props };
}

function srcRect(t: number): SkRect {
  return Skia.XYWHRect((t % 12) * (SRC + GAP), Math.floor(t / 12) * (SRC + GAP), SRC, SRC);
}

const NEAREST = { filter: FilterMode.Nearest, mipmap: MipmapMode.None } as const;

/**
 * Le village vu de dessus, façon jeu de ferme : herbe, allées, maison,
 * étals du marché, potager et l'enclos du refuge. La nuit, tout s'assombrit
 * et les fenêtres s'allument.
 */
export function VillageScene({
  width,
  night,
  top = 0,
  bottom = 0,
  vendor,
}: {
  width: number;
  night: boolean;
  /** Le marchand derrière son stand (grille + couleurs), absent les jours de fermeture. */
  vendor?: { grid: string[]; palette: Record<string, string> } | null;
  /** Rangées de forêt ajoutées au-dessus (écrans hauts). */
  top?: number;
  /** Rangées de prairie ajoutées en dessous. */
  bottom?: number;
}) {
  const k = width / (COLS * TILE);
  const height = (ROWS + top + bottom) * TILE * k;
  const town = useImage(require('../../../assets/refuge/kenney/tiny-town.png'));
  const farm = useImage(require('../../../assets/refuge/kenney/tiny-farm.png'));

  const layers = useMemo(() => {
    const { ground, props } = buildCells(top, bottom);
    // Léger chevauchement pour éviter toute ligne entre deux tuiles.
    const scale = (TILE * k) / SRC + 0.01;
    const split = (cells: Cell[], s: Sheet) => {
      const sprites: SkRect[] = [];
      const transforms: SkRSXform[] = [];
      cells.filter((x) => x.s === s).forEach((x) => {
        sprites.push(srcRect(x.t));
        transforms.push(Skia.RSXform(scale, 0, x.c * TILE * k, (x.r + top) * TILE * k));
      });
      return { sprites, transforms };
    };
    return {
      ground: split(ground, 'town'),
      townProps: split(props, 'town'),
      farmProps: split(props, 'farm'),
    };
  }, [k, top, bottom]);

  const lake = useMemo(() => (top >= 4 ? lakePaths(top, k) : []), [top, k]);
  const vendorPaths = useMemo(() => {
    if (!vendor) return [];
    const px = (TILE * k) / SRC;
    const M = MAP.market;
    // Debout derrière les sacs : on ne voit que le haut du corps.
    const x0 = (M.c + M.w / 2) * TILE * k - (vendor.grid[0].length * px) / 2;
    const y0 = (M.r + top) * TILE * k - 12 * px;
    return gridPaths(vendor.grid, vendor.palette, x0, y0, px);
  }, [vendor, k, top]);

  const H = MAP.house;
  const windows = [
    { x: (H.c + 1.5) * TILE * k, y: (H.r + top + 2.5) * TILE * k },
    { x: (H.c + 2.5) * TILE * k, y: (H.r + top + 3.5) * TILE * k },
  ];

  return (
    <Canvas style={{ width, height, backgroundColor: '#7cc86a' }}>
      {town ? <Atlas image={town} sampling={NEAREST} {...layers.ground} /> : null}
      {lake.map((p, i) => <Path key={`l${i}`} path={p.path} color={p.color} />)}
      {town ? <Atlas image={town} sampling={NEAREST} {...layers.townProps} /> : null}
      {vendorPaths.map((p, i) => <Path key={`v${i}`} path={p.path} color={p.color} />)}
      {farm ? <Atlas image={farm} sampling={NEAREST} {...layers.farmProps} /> : null}
      {night ? (
        <>
          <Rect x={0} y={0} width={width} height={height} color="rgba(16, 20, 58, 0.5)" />
          {windows.map((w, i) => (
            <Circle key={i} cx={w.x} cy={w.y} r={TILE * k * 0.6} color="rgba(255, 196, 110, 0.45)">
              <BlurMask blur={10} style="normal" />
            </Circle>
          ))}
        </>
      ) : null}
    </Canvas>
  );
}

/** Une seule tuile Kenney, nette, à la taille voulue (icônes du marché, etc.). */
export function KTile({ sheet, tile, size }: { sheet: Sheet; tile: number; size: number }) {
  const img = useImage(
    sheet === 'town'
      ? require('../../../assets/refuge/kenney/tiny-town.png')
      : require('../../../assets/refuge/kenney/tiny-farm.png'),
  );
  const sprites = useMemo(() => [srcRect(tile)], [tile]);
  const transforms = useMemo(() => [Skia.RSXform(size / SRC, 0, 0, 0)], [size]);
  return (
    <Canvas style={{ width: size, height: size }}>
      {img ? <Atlas image={img} sampling={NEAREST} sprites={sprites} transforms={transforms} /> : null}
    </Canvas>
  );
}

export type TileCell = { s: 'town' | 'farm'; t: number; c: number; r: number };

/** Une grille de tuiles Kenney libre (vue du refuge en grand, etc.). */
export function TileCanvas({
  width,
  height,
  tile,
  ground,
  props,
}: {
  width: number;
  height: number;
  /** Taille d'une tuile à l'écran. */
  tile: number;
  ground: TileCell[];
  props: TileCell[];
}) {
  const town = useImage(require('../../../assets/refuge/kenney/tiny-town.png'));
  const farm = useImage(require('../../../assets/refuge/kenney/tiny-farm.png'));
  const layers = useMemo(() => {
    const scale = tile / SRC + 0.01;
    const split = (cells: TileCell[], s: 'town' | 'farm') => {
      const sprites: SkRect[] = [];
      const transforms: SkRSXform[] = [];
      cells.filter((x) => x.s === s).forEach((x) => {
        sprites.push(srcRect(x.t));
        transforms.push(Skia.RSXform(scale, 0, x.c * tile, x.r * tile));
      });
      return { sprites, transforms };
    };
    return { ground: split(ground, 'town'), town: split(props, 'town'), farm: split(props, 'farm') };
  }, [ground, props, tile]);
  return (
    <Canvas style={{ width, height, backgroundColor: '#7cc86a' }}>
      {town ? <Atlas image={town} sampling={NEAREST} {...layers.ground} /> : null}
      {town ? <Atlas image={town} sampling={NEAREST} {...layers.town} /> : null}
      {farm ? <Atlas image={farm} sampling={NEAREST} {...layers.farm} /> : null}
    </Canvas>
  );
}

/** Tuiles utiles ailleurs (vue du refuge). */
export const TILES = {
  grass: T.grass,
  fence: T.fence,
  bush: T.bush,
  sunflower: F.sunflower,
  troughWater: F.troughWater,
  troughFood: F.troughFood,
  hay: F.hay,
  sign: T.sign,
  smallPine: T.smallPine,
  tree: T.tree,
};
