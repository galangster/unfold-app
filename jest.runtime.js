const Runtime = require('jest-runtime').default;

const LARGE_ASSET = /\.(m4a|mp3|wav|woff2|db|bin)$/;

/**
 * Sounds, fonts and databases become a number, as they do in the app. Jest's
 * own way reads each file as text first, which took a second for the music
 * alone, every time a test loaded it. The number only needs the file's name.
 */
module.exports = class AssetsByName extends Runtime {
  transformFile(filename, options) {
    if (!LARGE_ASSET.test(filename)) return super.transformFile(filename, options);
    let hash = 0;
    for (let i = 0; i < filename.length; i += 1) {
      hash = (hash + filename.charCodeAt(i)) % 100000;
    }
    return `module.exports = ${hash + 1};`;
  }
};
