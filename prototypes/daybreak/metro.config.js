// This folder sits inside the real app's repository. Its own config keeps Metro from picking up the app's.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
