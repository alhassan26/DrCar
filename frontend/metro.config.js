const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Enable Hermes for better performance
config.transformer.hermesCommand = 'hermesc';

// Optimize bundle splitting and tree shaking
config.transformer.minifierConfig = {
  mangle: {
    keep_fnames: true,
  },
};

// Optimize resolver for faster builds
config.resolver.alias = {
  '@components': './components',
  '@utils': './utils',
  '@constants': './constants',
};

// Optimize asset resolution
config.resolver.assetExts.push(
  // Video formats
  'mov',
  'mp4',
  'avi',
  // Font formats  
  'ttf',
  'otf',
  'woff',
  'woff2'
);

// Add support for additional platforms if needed
config.resolver.platforms = ['ios', 'android', 'native', 'web'];

// Optimize caching
config.cacheVersion = '1.0';

// Enable source maps for production debugging
config.serializer.createModuleIdFactory = function () {
  const fileToIdMap = new Map();
  let nextId = 0;
  return (path) => {
    if (!fileToIdMap.has(path)) {
      fileToIdMap.set(path, nextId++);
    }
    return fileToIdMap.get(path);
  };
};

module.exports = config;
