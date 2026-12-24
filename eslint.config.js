// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const pluginQuery = require("@tanstack/eslint-plugin-query");
const designTokens = require("./eslint-rules/design-tokens");
const sharedParts = require("./eslint-rules/shared-parts");
const typePresets = require("./eslint-rules/type-presets");

// Hoisted so the src/lib/navigation.ts override below can re-list them: flat
// config REPLACES a rule's config rather than merging it, so an override that
// only named the router selector would silently reopen the fetch ban there.
// src/lib/__tests__/eslint-no-bare-fetch-rule.test.ts pins these.
const FETCH_SELECTORS = [
  {
    selector: "CallExpression[callee.name='fetch']",
    message:
      "Call authenticatedFetch (@/lib/device-credential) for backend requests, or externalFetch (@/lib/external-fetch) for third-party hosts.",
  },
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.property.name='fetch'][callee.object.name=/^(globalThis|global|window|self)$/]",
    message:
      "Call authenticatedFetch (@/lib/device-credential) for backend requests, or externalFetch (@/lib/external-fetch) for third-party hosts.",
  },
];

// router.back() is a no-op on an empty stack, so a screen reached from a push
// notification or an `unfold://` link on a cold start could not be left at all
// (1.1.8 build 279). Every screen goes through useGuardedBack instead.
//
// Four shapes, kept narrow on purpose: matching a bare `.back()` with no object
// constraint would fire on every carousel, animation controller and array
// helper in the dependency tree, and each false positive breeds a suppression
// comment. `goBack` needs no object constraint because src contains no
// `.goBack()` call at all — it is React Navigation's own idiom and there are
// four useNavigation() objects in src, so it is one keystroke from slipping in.
// src/lib/__tests__/eslint-no-router-back-rule.test.ts pins all four.
const ROUTER_BACK_SELECTORS = [
  // router.back(), nav.back(), navigation.back()
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.name=/^(router|nav|navigation)$/][callee.property.name='back'][arguments.length=0]",
  },
  // routerRef.current.back() — src/hooks/useRevenueCatSync.ts already navigates this way.
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.type='MemberExpression'][callee.object.property.name='current'][callee.property.name='back'][arguments.length=0]",
  },
  // useRouter().back()
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.type='CallExpression'][callee.property.name='back'][arguments.length=0]",
  },
  // Any .goBack() — React Navigation's spelling.
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.property.name='goBack'][arguments.length=0]",
  },
].map((entry) => ({
  ...entry,
  message:
    "Popping the stack directly is a silent no-op when there is no history, and pops onto the synthesized root anchor when there is none that is real. Use useGuardedBack from @/hooks/useGuardedBack.",
}));

const unfoldRules = { rules: { "design-tokens": designTokens, "shared-parts": sharedParts, "type-presets": typePresets } };

const DESIGN_TOKEN_EXEMPT = [
  // The tokens themselves.
  "src/constants/**",
  "src/lib/haptics.ts",
  "src/components/ui/utils/alpha.ts",
  "src/**/__tests__/**",
  // Developer-only screens that never ship to readers.
  "src/app/dev/**",
  "src/app/qa-*.tsx",
  "src/components/qa/**",
  "src/components/settings/QaToolsSection.tsx",
  // Widgets run in their own JavaScript context and cannot import.
  // src/lib/__tests__/design-token-mirrors.test.ts pins their colors.
  "src/widgets/**",
  // The one place that times a layout change.
  "src/lib/ease-layout.ts",
  // Moves with the keyboard, on the keyboard's own time and curve.
  "src/hooks/useKeyboardFoldedPanes.ts",
  // Song lengths in seconds, not motion.
  "src/lib/ambient-audio-catalog.ts",
  // Drawn or choreographed art. Its values describe the picture, not the UI.

  "src/components/EmberSystem.tsx",
  "src/components/SparkleBurst.tsx",

  "src/components/book/useBookPageOpening.ts",

  "src/components/companion/CompanionAvatar.tsx",

  "src/components/home/TodayCompletionRive.tsx",

];

/**
 * Where a part of React Native's own is right, and why. Everything else is built
 * from components/ui. src/lib/__tests__/eslint-shared-parts-rule.test.ts pins this list.
 */
const OWN_PARTS = [
  // The shared components are made of them.
  { files: ["src/components/ui/**"], allow: ["Text", "Animated.Text", "TextInput", "TouchableOpacity", "Pressable", "ActivityIndicator", "Switch", "Modal", "BlurView"] },
  // Covers the whole screen, so there is no sheet to frame.
  {
    files: [
      "src/app/(tabs)/(today)/reading.tsx",
      "src/components/CompletionCelebration.tsx",
      "src/components/EveningCelebration.tsx",
      "src/components/HomeOnboardingTooltips.tsx",
      "src/components/SkyFinish.tsx",
      "src/components/ambient/AmbientQuietEnding.tsx",
      "src/components/bookshelf/SeriesBookShareSheet.tsx",
    ],
    allow: ["Modal"],
  },
  // A dialog in the middle of the page.
  { files: ["src/app/(tabs)/(bible)/index.tsx"], allow: ["Modal"] },
  // Sheets with a height or a way of closing that SheetFrame does not have. DESIGN.md says what each one is.
  {
    files: [
      "src/components/CheckInSheet.tsx",
      "src/components/ambient/AmbientSoundControls.tsx",
      "src/components/onboarding/OnboardingVoiceAnswerSheet.tsx",
      "src/components/reading/StudyMethodSheet.tsx",
      "src/components/voice-check-in/VoiceCheckInSheet.tsx",
    ],
    allow: ["Modal"],
  },
  // Holding a message shows what can be done with it. A tap does nothing, so it must not dim.
  { files: ["src/app/(tabs)/(ask)/index.tsx"], allow: ["Pressable"] },
  // The message field: a pill that grows with what is written and shares its row with the buttons.
  { files: ["src/components/companion/CompanionInput.tsx"], allow: ["TextInput"] },
  // Works when the theme can't load, so it cannot use a part that reads the theme.
  { files: ["src/components/RecoveryButton.tsx"], allow: ["Pressable"] },
  // The word itself lights up while the finger is on it.
  { files: ["src/app/feelings.tsx"], allow: ["Pressable"] },
  // The breathing shape is the button, and its size is already moving.
  { files: ["src/components/motion/BreathPrayerGuide.tsx"], allow: ["Pressable"] },
  // One letter or word at a time, so there is no line to break well.
  {
    files: [
      "src/app/how-it-works.tsx",
      "src/components/CheckInSheet.tsx",
      "src/components/ScatterTitle.tsx",
      "src/components/TypewriterText.tsx",
      "src/components/home/DevotionalCard.tsx",
      "src/components/onboarding/ShockStat.tsx",
    ],
    allow: ["Animated.Text"],
  },
  // Frosted pills and cards whose outer view is moved by a gesture, so they cannot be a GlassSurface.
  {
    files: ["src/components/home/ContextSlot.tsx", "src/components/home/DevotionalCard.tsx", "src/components/home/TodayCardStack.tsx"],
    allow: ["BlurView"],
  },
];

/**
 * Screens another branch is changing tonight. They move over after it
 * merges, and this list goes away.
 */
const DESIGN_SYSTEM_PENDING = [
  "src/app/share-card.tsx",
  "src/lib/share-card-*",
  "src/app/life-update.tsx",
  "src/components/LifeContextInput.tsx",
  "src/components/settings/AppearanceSection.tsx",
  "src/components/reader/ReaderAppearanceControls.tsx",
  "src/components/bible/ReadingSettingsSheet.tsx",
  "src/app/(tabs)/(you)/gifts.tsx",
  "src/app/paywall.tsx",
  "src/components/onboarding/ThreeStepPaywall.tsx",
  "src/components/PremiumFeatureSheet.tsx",
  "src/components/ExclusiveOfferSheet.tsx",
  "src/components/PremiumNudgeCard.tsx",
  "src/app/index.tsx",
  "src/components/onboarding/ReturningReader*",
  "src/components/ui/{Button,Chip,OptionCard,OptionRow,SegmentTabs,Input,EmptyState,SheetFrame,SheetHandle}.tsx",
  "src/app/(tabs)/_layout.tsx",
];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      "**/dist/**",
      "**/backend/generated/**",
      "**/backend/prisma/**",
      "backend/generated/**",
      "backend/prisma/**",
      "backend/node_modules/**",
      "backend/src/generated/**",
      "**/node_modules/**",
      "node_modules/**",
      "**/.expo/**",
      ".expo/**",
      "**/.expo-shared/**",
      ".expo-shared/**",
      "**/patches/**",
      "patches/**",
      "bun.lock",
      "eslint.config.js",
      "nativewind-env.d.ts",
      "rootStore.example.ts",
    ],
    settings: {
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: "./tsconfig.json",
        },
      },
    },
    rules: {
      // Formatting nits the sorter doesn't fix
      "comma-spacing": ["warn", { before: false, after: true }],
      // React recommended rules (only those not already covered by expo config)
      "react/jsx-no-undef": "error",
      "react/jsx-uses-react": "off", // React 17+ JSX transform
      "react/react-in-jsx-scope": "off",

      // Enforce stable React Hooks rules. Expo 56's hook plugin also ships
      // React Compiler diagnostics, but this app is not compiler-ready yet and
      // those rules produce a large historical backlog unrelated to this SDK bump.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "react-hooks/config": "off",
      "react-hooks/error-boundaries": "off",
      "react-hooks/gating": "off",
      "react-hooks/globals": "off",
      "react-hooks/immutability": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/set-state-in-render": "off",
      "react-hooks/static-components": "off",
      "react-hooks/unsupported-syntax": "off",
      "react-hooks/use-memo": "off",

      "react/no-unescaped-entities": "off",

      // Raw console calls bypass the __DEV__ gate in src/lib/logger.ts and
      // spam dev output (37 of them ran on every hydration). Go through
      // `logger` (dev-only) or `reportError` (production-worthy failures).
      "no-console": "error",

      // Backend requests go through `authenticatedFetch` (src/lib/device-credential.ts)
      // so a device-credential 401 heals once. Third-party hosts go through
      // `externalFetch` (src/lib/external-fetch.ts). A global fetch() call
      // anywhere else skips both. The allowlist below is those two transports,
      // tests, manual mocks, and Node tooling;
      // src/lib/__tests__/eslint-no-bare-fetch-rule.test.ts pins both halves.
      "no-restricted-syntax": ["error", ...FETCH_SELECTORS, ...ROUTER_BACK_SELECTORS],
    },
  },
  {
    // The only places a raw console call is allowed. Every entry needs a
    // reason; src/lib/__tests__/eslint-no-console-rule.test.ts pins the list.
    files: [
      // The __DEV__ gate itself.
      "src/lib/logger.ts",
      // Vendored, generated rangy bundle — never hand-edited.
      "src/components/reading/rangy-bundle.ts",
      // Node-side tooling: CLI scripts and the Metro build config. Both are
      // linted by `bun run lint` and print to the terminal on purpose.
      "scripts/**",
      "metro.config.js",
    ],
    rules: {
      "no-console": "off",
    },
  },
  {
    // The only places a global fetch() call is allowed. Every entry needs a
    // reason; src/lib/__tests__/eslint-no-bare-fetch-rule.test.ts pins the list.
    files: [
      // The backend transport, and the registration call it must not recurse into.
      "src/lib/device-credential.ts",
      // The third-party transport (bible-api.com).
      "src/lib/external-fetch.ts",
      // Tests and manual mocks stub the global fetch directly.
      "src/**/__tests__/**",
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "src/lib/__mocks__/**",
      // Node-side tooling talks to App Store Connect and the backend directly.
      "scripts/**",
    ],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  {
    // The guard itself — the only file allowed to call router.back(). The fetch
    // selectors are re-listed because flat config replaces rule config.
    files: ["src/lib/navigation.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...FETCH_SELECTORS],
    },
  },
  {
    // Style values come from the design tokens. src/lib/__tests__/eslint-design-tokens-rule.test.ts
    // pins the exemptions below, so adding a file here is a decision and not a shortcut.
    files: ["src/**/*.{ts,tsx}"],
    ignores: DESIGN_TOKEN_EXEMPT,
    plugins: { unfold: unfoldRules },
    rules: { "unfold/design-tokens": "error", "unfold/type-presets": "error", "unfold/shared-parts": "error" },
  },
  // Flat config replaces a rule's options, so a file listed twice gets both allowances here.
  ...[...new Set(OWN_PARTS.flatMap(({ files }) => files))].map((file) => ({
    files: [file],
    ignores: DESIGN_TOKEN_EXEMPT,
    plugins: { unfold: unfoldRules },
    rules: { "unfold/shared-parts": ["error", { allow: OWN_PARTS.filter(({ files }) => files.includes(file)).flatMap(({ allow }) => allow) }] },
  })),
  {
    files: DESIGN_SYSTEM_PENDING,
    ignores: DESIGN_TOKEN_EXEMPT,
    rules: {
      "unfold/type-presets": "off",
      "unfold/shared-parts": "off",
      "unfold/design-tokens": ["error", { skip: ["hair", "layer", "measure", "reach", "strength", "cap"] }],
    },
  },
  {
    // `fontSize` here is the reader's saved text setting, not a style.
    files: ["src/lib/store.ts", "src/lib/store-migrations.ts"],
    rules: { "unfold/type-presets": "off" },
  },
  ...pluginQuery.configs["flat/recommended"],
]);
