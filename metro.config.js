// Configuration Metro d'Expo, plus les fichiers d'animation « .lottie »
// (dessins animés de la messagerie, dans assets/stickers).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('lottie');

module.exports = config;
