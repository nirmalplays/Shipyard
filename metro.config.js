// Treat .svg files as image assets (the design pack's drawn avatars), rendered with expo-image.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts = [...config.resolver.assetExts, 'svg'];

module.exports = config;
