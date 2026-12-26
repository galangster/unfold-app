/**
 * Pure premium access policy resolver.
 *
 * Keep this file free of Zustand/native imports so policy ordering can be
 * tested without loading React Native modules. Store-backed wrappers live in
 * `premium-state.ts` and `usePremiumAccessPolicy.ts`.
 */

import { isFirstDaysSeries } from './auto-trial-series';

export type PremiumAccessPolicy = 'granted' | 'denied' | 'unknown';

export interface PremiumAccessPolicyInputs {
  hydrated: boolean;
  revenueCatResolved: boolean;
  debugForceTrialExpired: boolean;
  isDev: boolean;
  isPremium: boolean;
  /** QA tools must be explicitly enabled for any local premium override. */
  qaToolsEnabled?: boolean;
  /** Session-local QA switch for internal TestFlight/UI testing only. */
  qaPremiumOverride?: boolean;
}

export function resolvePremiumAccessPolicy(inputs: PremiumAccessPolicyInputs): PremiumAccessPolicy {
  if (!inputs.hydrated || !inputs.revenueCatResolved) return 'unknown';
  if (inputs.debugForceTrialExpired) return 'denied';
  if (inputs.isDev) return 'granted';
  if (inputs.qaToolsEnabled && inputs.qaPremiumOverride) return 'granted';
  return inputs.isPremium ? 'granted' : 'denied';
}

/**
 * Whether the days of a series are open to this reader. The three free days
 * are, with or without Premium, so nothing about them is ever paused. What
 * comes after a series, such as starting the next one, goes by the reader's
 * own policy.
 */
export function policyForSeriesDays(
  policy: PremiumAccessPolicy,
  series: Parameters<typeof isFirstDaysSeries>[0],
): PremiumAccessPolicy {
  return isFirstDaysSeries(series) ? 'granted' : policy;
}
