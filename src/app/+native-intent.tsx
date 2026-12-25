/**
 * expo-router native intent hook (P3-4 item 2).
 *
 * expo-router calls `redirectSystemPath` for every externally arriving URL on
 * native — the cold-start initial URL (`initial: true`) and warm `Linking`
 * events (`initial: false`) — before it resolves a route. Anything that is
 * not on the explicit allowlist in src/lib/deep-link-allowlist.ts, or whose
 * params fail their schema, is rewritten to the root anchor; accepted URLs
 * pass through untouched, except links to pages that have moved.
 *
 * This hook is NATIVE ONLY: expo-router never consults it on web, where the
 * per-route guards (src/app/reveal.tsx, src/app/(tabs)/(bible)/reader.tsx)
 * are the only protection.
 */
import { DEEP_LINK_FALLBACK_PATH, resolveExternalDeepLink } from '@/lib/deep-link-allowlist';
import { readLightLink } from '@/lib/light-link';
import { logger } from '@/lib/logger';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { isTrialSeriesFixtureState } from '@/lib/trial-series-fixtures';
import { savedFilterFromLink, savedHref } from '@/lib/saved-link';
import { isRevealGradientVariant } from '@/lib/reveal-gradient-palette';

const DEV_PREVIEW_ROUTES: {
  pathname: string;
  params: Record<string, (value: string) => boolean>;
  required?: readonly string[];
}[] = [
  {
    pathname: '/reveal-gradients',
    params: {
      variant: isRevealGradientVariant,
      theme: (value) => ['dark', 'light'].includes(value),
      accent: (value) => ['gold', 'lavender', 'forest', 'ocean', 'rose', 'ember', 'slate'].includes(value),
      motion: (value) => ['on', 'off'].includes(value),
      chrome: (value) => ['0', '1'].includes(value),
      scene: (value) => ['series', 'daily'].includes(value),
    },
  },
  {
    pathname: '/onboarding-voice-answer',
    params: {
      state: (value) => ['idle', 'recording', 'review', 'transcribing', 'transcript', 'error'].includes(value),
      existing: (value) => ['typed', 'overLimit'].includes(value),
    },
  },
  {
    pathname: '/trial-series',
    required: ['state'],
    params: {
      state: isTrialSeriesFixtureState,
      theme: (value) => value === 'dark' || value === 'light',
    },
  },
];

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  try {
    if (__DEV__ && isQaToolsEnabled()) {
      for (const route of DEV_PREVIEW_ROUTES) {
        if (!path.startsWith(`unfold://dev${route.pathname}`)) continue;
        const preview = new URL(path);
        const keys = [...preview.searchParams.keys()];
        const validPreview = preview.hostname === 'dev'
          && preview.pathname === route.pathname
          && (route.required ?? []).every((key) => preview.searchParams.has(key))
          && new Set(keys).size === keys.length
          && [...preview.searchParams].every(([key, value]) => route.params[key]?.(value) === true);
        if (validPreview) return path;
      }
    }
    // A verse that someone sent (`associatedDomains`). Its name goes to the page as plain text, and never to the log.
    const passed = readLightLink(path);
    if (passed) {
      const { bookId, chapter, verses, from = '' } = passed;
      return `/reader?${new URLSearchParams({ bookId: String(bookId), chapter: String(chapter), verse: String(verses[0]), passed: verses.join(), passedBy: from, at: String(Date.now()) })}`;
    }
    const decision = resolveExternalDeepLink(path);
    if (decision.allowed) {
      if (decision.route !== '/my-content') return path;
      const params = Object.fromEntries(new URLSearchParams(path.split('?')[1]?.split('#')[0]));
      const { pathname, params: saved } = savedHref(savedFilterFromLink(params));
      return `${pathname}?${new URLSearchParams(saved)}`;
    }

    // Log route + reason only — never the raw URL, whose params may carry text.
    const detail = [
      decision.reason,
      decision.route ? `route=${decision.route}` : null,
      decision.param ? `param=${decision.param}` : null,
      `initial=${initial}`,
    ]
      .filter(Boolean)
      .join(' ');
    logger.warn(`[DeepLink] Rejected external URL (${detail}) → ${DEEP_LINK_FALLBACK_PATH}`);
    return DEEP_LINK_FALLBACK_PATH;
  } catch (error) {
    logger.warn('[DeepLink] Failed to validate external URL; redirecting to the root anchor', error);
    return DEEP_LINK_FALLBACK_PATH;
  }
}
