import React from 'react';
import { View } from 'react-native';
import { PixelSprite } from './PixelSprite';
import { ANIMAL_GRIDS, animalPalette } from '../../lib/pixelArt';
import type { Species } from '../../lib/refuge';

/**
 * Un animal du refuge, en pixel art (style de l'ancienne ferme).
 * La nuit (`sleepy`), il est un peu assombri.
 */
export function Critter({
  species,
  color = 0,
  size = 80,
  flip = false,
  sleepy = false,
}: {
  species: Species | string;
  color?: number;
  size?: number;
  flip?: boolean;
  sleepy?: boolean;
}) {
  const sp = (species in ANIMAL_GRIDS ? species : 'dog') as Species;
  return (
    <View style={{ width: size, height: size, opacity: sleepy ? 0.8 : 1 }}>
      <PixelSprite grid={ANIMAL_GRIDS[sp]} palette={animalPalette(sp, color)} size={size} flip={flip} />
    </View>
  );
}
