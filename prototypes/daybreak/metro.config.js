// This folder sits inside the real app's repository. Its own config keeps Metro from picking up the app's.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The real app's music and sounds, used from where they are.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../../assets/audio')];
module.exports = config;
