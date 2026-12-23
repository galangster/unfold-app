/**
 * Unfold Shadow System
 * Standardized elevation tiers for consistent depth.
 */

import { Platform } from 'react-native';
import { alpha } from '@/components/ui/utils/alpha';
import { DarkColors } from './colors';

export const Shadow = {
  sm: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
    },
    android: { elevation: 2 },
    default: {},
  }),
  md: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 10,
    },
    android: { elevation: 3 },
    default: {},
  }),
  lg: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
    },
    android: { elevation: 6 },
    default: {},
  }),
  /** Panels that slide in from the leading edge. */
  drawer: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 4, height: 0 },
      shadowOpacity: 0.18,
      shadowRadius: 12,
    },
    android: { elevation: 12 },
    default: {},
  }),
  sheet: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.12,
      shadowRadius: 20,
    },
    android: { elevation: 24 },
    default: {},
  }),
} as const;

// ---------------------------------------------------------------------------
// Glow
//
// Coloured light around a hero card or its action. The caller supplies
// `shadowColor` (an accent, or a card ink); these only fix the geometry.
// ---------------------------------------------------------------------------

export const Glow = {
  /** Accent action on a quiet page. */
  action: { shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 4 },
  /** Hero and invitation cards. */
  card: { shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 24, elevation: 4 },
  /** The one lit action on an empty or finishing screen. */
  strong: { shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 8 },
  /** Breathing halo behind the paywall action. */
  halo: { shadowOffset: { width: 0, height: 0 }, shadowOpacity: Platform.OS === 'ios' ? 1 : 0, shadowRadius: 34, elevation: 18 },
  /** A drifting spark. Its radius follows its size. */
  spark: { shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.9 },
  /** Under a book on the shelf, whose cover sets the rest. */
  book: { shadowOpacity: 0.21 },
  none: { shadowOpacity: 0, elevation: 0 },
} as const;

// ---------------------------------------------------------------------------
// Theme-aware elevation
//
// Black shadow stacks vanish against dark surfaces, so raised elements in
// dark mode carry a single low-alpha warm-white ring instead (drawn as a
// border — RN has no spread-only shadow). Light mode keeps the Shadow tier.
// Use for depth (cards, sheets, toasts); deliberate accent GLOWS (e.g. the
// home hero, paywall CTA) are a different tool and stay hand-tuned.
// ---------------------------------------------------------------------------

const ring = (opacity: number) => alpha(DarkColors.text, opacity);

const DARK_RING = { borderWidth: 1, borderColor: ring(0.09) } as const;

const DARK_RING_STRONG = { borderWidth: 1, borderColor: ring(0.14) } as const;
/** A sheet meets the screen's edges, so only its top needs one. */
const DARK_SHEET_EDGE = { borderTopWidth: 1, borderColor: ring(0.14) } as const;

/** The drawer comes from the left, so its right side is the free one. */
const DARK_DRAWER_EDGE = { borderRightWidth: 1, borderColor: ring(0.14) } as const;

/**
 * Depth treatment for a raised surface in the current theme.
 * Spread the result into the element's style.
 */
export function elevated(tier: 'sm' | 'md' | 'lg' | 'sheet' | 'drawer', isDark: boolean) {
  if (!isDark) return Shadow[tier];
  if (tier === 'sheet') return DARK_SHEET_EDGE;
  if (tier === 'drawer') return DARK_DRAWER_EDGE;
  return tier === 'lg' ? DARK_RING_STRONG : DARK_RING;
}
