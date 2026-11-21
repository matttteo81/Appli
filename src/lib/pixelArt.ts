/**
 * Pixel art du refuge, dans le style de l'ancienne ferme : grilles 16 × 16,
 * contour foncé, couleurs de l'app. Chaque caractère est un rôle de couleur :
 *
 *   o  contour      b  corps        s  ombre du corps   w  crème
 *   p  rose/rouge   y  orange/bec   k  détail foncé     e  œil
 *   g  vert         .  transparent
 *
 * Les grilles sans contour reçoivent un contour automatique (voir outline()).
 */
import type { Species } from './refuge';

export const INK = '#26203a';
export const CREAM = '#f3ece1';
export const ROSE = '#c65b6b';
export const AMBER = '#f2a65a';

export type Grid = string[];

/** Ajoute un contour foncé autour de tout ce qui est dessiné. */
export function outline(grid: Grid): Grid {
  const h = grid.length;
  const w = grid[0].length;
  const at = (x: number, y: number) => (y >= 0 && y < h && x >= 0 && x < w ? grid[y][x] : '.');
  return grid.map((row, y) =>
    row
      .split('')
      .map((c, x) => {
        if (c !== '.') return c;
        const n = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
        return n.some((v) => v !== '.' && v !== 'o') ? 'o' : '.';
      })
      .join(''),
  );
}

// ----------------------------------------------------------------------
// Animaux. Les 5 premiers sont ceux de l'ancienne ferme, pixel pour pixel.
// ----------------------------------------------------------------------

const RAW: Record<Species, Grid> = {
  dog: [
    '................',
    '..oo........oo..',
    '.obbo......obbo.',
    '.obbbo....obbbo.',
    '.obbbbooooobbbo.',
    '.osbbbbbbbbbbso.',
    '.osbwobbbbowbso.',
    '.osbbbbbbbbbbso.',
    '.osbbbbppbbbbso.',
    '..obbbwppwbbbo..',
    '..obbbwwwwbbbo..',
    '..obbbbbbbbbbo..',
    '...obbbbbbbbo...',
    '...obb.oo.bbo...',
    '...ooo....ooo...',
    '................',
  ],
  cat: [
    '................',
    '...o......o.....',
    '..obo....obo....',
    '..obbo..obbo....',
    '..obbboobbbo....',
    '.obbbbbbbbbbo...',
    '.obwobbbbowbo...',
    '.obbbbbbbbbbo...',
    '.obbbwppwbbbo...',
    '.obbbwbbwbbbo...',
    '.obbbbbbbbbbo...',
    '..obbbbbbbbo....',
    '..obbbbbbbbobo..',
    '..obbbbbbbbobo..',
    '..obb..bbo.oo...',
    '...oo..oo.......',
  ],
  hen: [
    '................',
    '.......pp.......',
    '......pppp......',
    '.....obbbbo.....',
    '....obbbbbbo....',
    '....obbobbbo....',
    '....obbbbbyyo...',
    '...obbbbbbbbo...',
    '..obbbbssbbbbo..',
    '..obbbssssbbbo..',
    '..obbssssssbbo..',
    '...obbbbbbbbo...',
    '....oooooooo....',
    '.....y....y.....',
    '.....y....y.....',
    '................',
  ],
  pig: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..oo......oo....',
    '.obbo....obbo...',
    '.obbbbbbbbbbo...',
    'obbobbbbbbobbo..',
    'obbbbbppbbbbbo..',
    'obbbbpbbpbbbbo..',
    'obbbbbppbbbbbo..',
    'obbbbbbbbbbbbo..',
    '.obbbbbbbbbbo...',
    '..o.o....o.o....',
    '................',
  ],
  rabbit: [
    '................',
    '................',
    '...oo....oo.....',
    '..obo....obo....',
    '..opo....opo....',
    '..opo....opo....',
    '...obbbbbbo.....',
    '...obobbobo.....',
    '...obbbppbbo....',
    '...obbbbbbo.....',
    '..obbbbbbbbo....',
    '..obbbbbbbbo....',
    '..obbbbbbbbowo..',
    '...obbbbbbo.o...',
    '...oo....oo.....',
    '................',
  ],
  // --- Nouveaux pensionnaires, même style ---
  fox: [
    '................',
    '..k.......k.....',
    '..kb.....bk.....',
    '..bbb...bbb.....',
    '..bbbbbbbbb.....',
    '.bbbbbbbbbbb....',
    '.bbwebbbewbb....',
    '.wwbbbbbbbww....',
    '.wwwwwkwwwww....',
    '..wwwwwwwww..bb.',
    '..bbbwwwbbb.bbbb',
    '..bbbwwwbbbbbbbw',
    '..bbbbbbbbb.bbww',
    '..bb.....bb..ww.',
    '................',
    '................',
  ],
  hedgehog: [
    '................',
    '................',
    '................',
    '.....s.s.s......',
    '....sssssss.s...',
    '...sssssssssss..',
    '..sssssssssssss.',
    '.bbbsssssssssss.',
    'bbebbssssssssss.',
    'kbbbbbsssssssss.',
    '.bbbbbbsssssss..',
    '..bbbbbbbbbbbb..',
    '...b.b....b.b...',
    '................',
    '................',
    '................',
  ],
  duck: [
    '................',
    '................',
    '.....bbbb.......',
    '....bbbbbb......',
    '....bbebbbyy....',
    '....bbbbbyyy....',
    '.....bbbb.......',
    '....bbbbbb......',
    '..bbbbbbbbbb....',
    '.bbbbsssbbbbb...',
    '.bbbsssssbbbbb..',
    '..bbbsssbbbbb...',
    '...bbbbbbbbb....',
    '.....y...y......',
    '....yy..yy......',
    '................',
  ],
  sheep: [
    '................',
    '................',
    '....w.w.w.w.....',
    '...wwwwwwwww....',
    '..kwwwwwwwwwk...',
    '..kkbbbbbbbkk...',
    '....bebbebb.....',
    '....bbbbbbb.....',
    '..wwwbbpbbwww...',
    '.wwwwwbbbwwwww..',
    '.wwwwwwwwwwwww..',
    '.wwwwwwwwwwwww..',
    '..wwwwwwwwwww...',
    '...kk.....kk....',
    '...kk.....kk....',
    '................',
  ],
  owl: [
    '................',
    '...b.......b....',
    '...bb.....bb....',
    '...bbbbbbbbb....',
    '..bwwwbbbwwwb...',
    '..bwewbbbwewb...',
    '..bwwwbybwwwb...',
    '..bbbbbybbbbb...',
    '..sbbwwwwwbbs...',
    '..sbwwswwswbs...',
    '..sbwwwwwwwbs...',
    '..sbbwwswwbbs...',
    '...bbbbbbbbb....',
    '....y.....y.....',
    '...yy.....yy....',
    '................',
  ],
  panda: [
    '................',
    '..kk.......kk...',
    '..kkk.....kkk...',
    '...bbbbbbbbb....',
    '..bbbbbbbbbbb...',
    '.bbkkbbbbbkkbb..',
    '.bkwekbbbkewkb..',
    '.bbkkbbbbbkkbb..',
    '.bbbbbbkbbbbbb..',
    '..bbbbbbbbbbb...',
    '.kkbbbbbbbbbkk..',
    'kkkbbbbbbbbbkkk.',
    '.kkbbbbbbbbbkk..',
    '...kkk...kkk....',
    '...kkk...kkk....',
    '................',
  ],
  frog: [
    '................',
    '................',
    '..bbb.....bbb...',
    '.bwwwb...bwwwb..',
    '.bwewbbbbbwewb..',
    '.bbbbbbbbbbbbb..',
    'bbbbbbbbbbbbbbb.',
    'bbpbbbbbbbbbpbb.',
    'bbbkbbbbbbbkbbb.',
    '.bbbkkkkkkkbbb..',
    '..bbbbbbbbbbb...',
    '.bbsswwwwwssbb..',
    'bbbswwwwwwwsbbb.',
    'bb.bbbbbbbbb.bb.',
    '................',
    '................',
  ],
};

export const ANIMAL_GRIDS: Record<Species, Grid> = Object.fromEntries(
  Object.entries(RAW).map(([k, g]) => [k, outline(g)]),
) as Record<Species, Grid>;

/** Variantes de couleur [corps, ombre] — reprises de l'ancienne ferme. */
export const ANIMAL_COLORS: Record<Species, [string, string][]> = {
  dog: [['#c98b45', '#9c6a30'], ['#8a5f34', '#5f3f22'], ['#9a93b8', '#6f688f'], ['#e0c089', '#b89658'], ['#efd9c2', '#c9b299']],
  cat: [['#8079a6', '#5f5885'], ['#f2a65a', '#c97f3a'], ['#f3ece1', '#d8cdb4'], ['#3a3350', '#26203a'], ['#b98a52', '#8e6838']],
  hen: [['#f3ece1', '#d8cdb4'], ['#c98b45', '#9c6a30'], ['#3a3350', '#55507a'], ['#e0c089', '#b89658'], ['#9a93b8', '#6f688f']],
  pig: [['#ef8c7c', '#d0705f'], ['#f2a7a0', '#d88a83'], ['#e79a86', '#c97e6b'], ['#f0b7a0', '#d59a83']],
  rabbit: [['#f3ece1', '#d8cdb4'], ['#9a93b8', '#6f688f'], ['#b98a52', '#8e6838'], ['#e0c089', '#b89658'], ['#3a3350', '#55507a']],
  fox: [['#e8834a', '#b8622f'], ['#c65b3a', '#9a4227'], ['#d8cdb4', '#b5a98f'], ['#9a93b8', '#6f688f']],
  hedgehog: [['#e0c089', '#7a5a3a'], ['#efd9c2', '#8e6838'], ['#d8cdb4', '#5f5885'], ['#f0b7a0', '#9c6a30']],
  duck: [['#f8ce93', '#e0a960'], ['#f3ece1', '#d8cdb4'], ['#b98a52', '#8e6838'], ['#a8c3a0', '#7f9e78']],
  sheep: [['#3a3350', '#26203a'], ['#efd9c2', '#c9b299'], ['#8a5f34', '#5f3f22'], ['#f2a7a0', '#d88a83']],
  owl: [['#b98a52', '#8e6838'], ['#9a93b8', '#6f688f'], ['#c98b45', '#9c6a30'], ['#efd9c2', '#c9b299']],
  panda: [['#f3ece1', '#d8cdb4'], ['#e8834a', '#b8622f'], ['#efd9c2', '#c9b299'], ['#f3ece1', '#9a93b8']],
  frog: [['#8fc477', '#6a9f55'], ['#6fbfae', '#4f9b8b'], ['#e8c64e', '#b8962e'], ['#ef8c7c', '#c65b6b']],
};

export function animalPalette(species: Species, color = 0): Record<string, string> {
  const variants = ANIMAL_COLORS[species] ?? ANIMAL_COLORS.dog;
  const [b, s] = variants[Math.abs(color) % variants.length];
  return {
    o: INK,
    e: INK,
    k: species === 'panda' || species === 'sheep' ? '#3a3350' : species === 'fox' ? '#3a3350' : INK,
    b,
    s,
    w: CREAM,
    p: ROSE,
    y: AMBER,
    g: '#8fc477',
  };
}
