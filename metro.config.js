// metro.config.js
// NOTE TO AI: Do note change this file unless you are 110% sure you know what you are doing. It will likely break the app.

const { getDefaultConfig } = require("expo/metro-config");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const path = require("path");
const fs = require("fs");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname, {
  getDefaultConfig,
  injectReleaseForWeb: false,
  enableSourceContextInDevelopment: false,
  // The browser's replay and feedback. The app's own replay is native.
  includeWebReplay: false,
  includeWebFeedback: false,
});
// Sentry's own resolver leaves its server-only parts out of the app.
const resolveWithSentry = config.resolver.resolveRequest;

// Only configure shared folder if it exists (may not exist during Docker build)
const sharedFolder = path.resolve(__dirname, "../shared");
const sharedFolderExists = fs.existsSync(sharedFolder);

// DEBUG: Log metro.config.js version and shared folder status at startup
console.log("[Metro Config] Version: 2025-02-03-v3-fix-dynamic-imports (source: workspace-mobile)");
console.log(`[Metro Config] Shared folder: ${sharedFolder}`);
console.log(`[Metro Config] Shared folder exists: ${sharedFolderExists}`);

if (sharedFolderExists) {
  config.watchFolders = [sharedFolder];
}

// Disable Watchman for file watching.
config.resolver.useWatchman = false;

// Configure asset and source extensions.
const { assetExts, sourceExts } = config.resolver;

config.transformer = {
  ...config.transformer,
  babelTransformerPath: require.resolve("react-native-svg-transformer/expo"),
  // Strip console.* from minified (release) bundles; dev builds are unminified
  // and keep full logging. See expo-rn-performance-2026.md §9 quick wins.
  minifierConfig: {
    ...config.transformer.minifierConfig,
    compress: {
      ...config.transformer.minifierConfig?.compress,
      drop_console: true,
    },
  },
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
};

// Configure resolver with SVG support, shared folder resolution, and web platform mocking
// "wasm" is required by expo-sqlite's web worker (wa-sqlite.wasm); native platforms never import .wasm
const extraAssetExts = ["riv", "wasm", "woff2", "bin"].filter((ext) => !assetExts.includes(ext));

config.resolver = {
  ...config.resolver,
  assetExts: [...assetExts, ...extraAssetExts].filter((ext) => ext !== "svg"),
  sourceExts: [...sourceExts, "svg"],
  useWatchman: false,
  // Only add shared folder resolution if it exists
  // NOTE: unstable_enablePackageExports moved inside conditional - it breaks dynamic imports
  // like `await import("expo-image")` when enabled globally
  ...(sharedFolderExists && {
    unstable_enablePackageExports: true,
    extraNodeModules: {
      ...config.resolver.extraNodeModules,
      "@/shared": sharedFolder,
    },
    nodeModulesPaths: [
      path.resolve(__dirname, "node_modules"),
      path.resolve(__dirname, "../backend/node_modules"),
    ],
  }),
  resolveRequest: (context, moduleName, platform) => {
    // Handle @/shared/* imports explicitly
    // This is needed because:
    // 1. extraNodeModules alone doesn't handle subpath resolution
    // 2. Babel alias would transform to relative path which fails for nested files
    if (sharedFolderExists && moduleName.startsWith("@/shared/")) {
      const subpath = moduleName.slice("@/shared/".length);
      const resolvedPath = path.join(sharedFolder, subpath);
      console.log(`[Metro Resolve] @/shared alias: ${moduleName} -> ${resolvedPath}`);
      return context.resolveRequest(context, resolvedPath, platform);
    }

    // Also handle exact @/shared import (without subpath)
    if (sharedFolderExists && moduleName === "@/shared") {
      console.log(`[Metro Resolve] @/shared exact: ${moduleName} -> ${sharedFolder}`);
      return context.resolveRequest(context, sharedFolder, platform);
    }

    // Handle relative ../shared/* imports (fallback for unmigrated legacy code)
    // These imports are incorrect (resolve to wrong location) but we redirect them
    // to the actual shared folder for backwards compatibility
    // IMPORTANT: Only apply to user code, NOT node_modules (e.g., better-auth has its own internal shared/)
    if (sharedFolderExists && !context.originModulePath?.includes("node_modules")) {
      const relativeSharedMatch = moduleName.match(/^(?:\.\.\/)+shared\/(.+)$/);
      if (relativeSharedMatch) {
        const subpath = relativeSharedMatch[1];
        const resolvedPath = path.join(sharedFolder, subpath);
        console.log(`[Metro Resolve] RELATIVE SHARED: ${moduleName} -> ${resolvedPath}`);
        return context.resolveRequest(context, resolvedPath, platform);
      }
    }

    // Fix better-auth ESM resolution: Metro resolves to .cjs but package only ships .mjs
    // Intercept .cjs paths and redirect to .mjs
    if (moduleName.includes("better-auth") && moduleName.endsWith(".cjs")) {
      const mjsPath = moduleName.replace(/\.cjs$/, ".mjs");
      return context.resolveRequest(context, mjsPath, platform);
    }

    // Fix @better-auth/expo incorrectly importing metro-config (dev-time only)
    // This import shouldn't exist in client code - mock it
    if (moduleName.includes("@expo/metro-config") || moduleName.includes("async-require")) {
      return { type: "empty" };
    }

    // RevenueCat's browser shop, 650 KB. A build for a phone always has the
    // native module; only Expo Go and the web take the other path, so nothing
    // can be bought in Expo Go.
    if (platform !== "web" && moduleName === "@revenuecat/purchases-js-hybrid-mappings") {
      return { type: "empty" };
    }

    // Mock native-only modules on web
    if (platform === "web") {
      const nativeOnlyModules = [
        "react-native-pager-view",
        "reanimated-tab-view",
        "@bottom-tabs/react-navigation",
      ];

      if (nativeOnlyModules.some((mod) => moduleName.includes(mod))) {
        return {
          type: "empty",
        };
      }

      // Modules with no web implementation: resolve to a Proxy stub so the app
      // boots in a browser for dev/testing. Web-only; native resolution untouched.
      // Skia gets a dedicated stub whose Skia.* factory results stay chainable.
      if (moduleName === "@shopify/react-native-skia" || moduleName.startsWith("@shopify/react-native-skia/")) {
        return {
          type: "sourceFile",
          filePath: path.resolve(__dirname, "web/skia-web-stub.js"),
        };
      }

      const nativeStubModules = [
        "expo-media-library",
        "expo-widgets",
        "expo-speech-recognition",
        "@rive-app/react-native",
        "@expo/ui",
      ];

      if (nativeStubModules.some((mod) => moduleName === mod || moduleName.startsWith(`${mod}/`))) {
        return {
          type: "sourceFile",
          filePath: path.resolve(__dirname, "web/native-stub.js"),
        };
      }
    }

    return resolveWithSentry(context, moduleName, platform);
  },
};

module.exports = config;
