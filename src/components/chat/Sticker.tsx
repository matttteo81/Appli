import React from 'react';
import { Text, View } from 'react-native';
import LottieView from 'lottie-react-native';
import { stickerFile } from '../../lib/stickers';

/**
 * Un petit dessin animé (fichier .lottie rangé dans l'app).
 * Un code inconnu (envoyé depuis une version plus récente, ou un ancien
 * émoji animé) s'affiche comme un simple émoji.
 */
export function Sticker({ code, size, play = true }: { code: string; size: number; play?: boolean }) {
  const file = stickerFile(code);
  if (file == null) {
    const hex = /^[0-9a-f]{2,6}$/.test(code) ? parseInt(code, 16) : 0x1f381;
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: size * 0.62, lineHeight: size * 0.8 }}>{String.fromCodePoint(hex)}</Text>
      </View>
    );
  }
  return <LottieView source={file as unknown as string} autoPlay={play} loop style={{ width: size, height: size }} />;
}
