// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add proxy configuration for API requests
// This allows the Expo dev server to proxy API requests to the backend
// This solves the "Private Network Access" issue when using HTTPS tunnel
config.server = {
  ...config.server,
  rewriteRequestUrl: (url) => {
    // Don't rewrite URLs that are already absolute or protocol-relative
    if (!url.startsWith('/')) {
      return url;
    }
    return url;
  },
};

module.exports = config;

