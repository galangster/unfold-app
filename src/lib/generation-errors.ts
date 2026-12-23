import { isDailyAiBudgetMessage } from './ai-budget-error';

export function isTransientGenerationError(message: string): boolean {
  const normalized = message.toLowerCase();

  // Rate limit (429) is NOT transient — retrying just burns more quota.
  if (normalized.includes('rate limit') || normalized.includes('429')) {
    return false;
  }

  return [
    'network',
    'timeout',
    'timed out',
    'temporarily unavailable',
    'unable to connect',
    'fetch',
    'econn',
    'aborted',
    '503',
    '502',
  ].some((token) => normalized.includes(token));
}

export function toFriendlyOnboardingGenerationError(errorMessage: string): string {
  const normalized = errorMessage.toLowerCase();

  if (
    normalized.includes('unable to connect') ||
    normalized.includes('network') ||
    normalized.includes('internet') ||
    normalized.includes('timeout') ||
    normalized.includes('timed out')
  ) {
    return 'No connection. Your answers are saved.';
  }

  if (normalized.includes('content filter')) {
    return 'It’s busy right now. Your answers are saved.';
  }

  // The server's arc call could not produce a complete payload: the parser
  // rejected it (prod 2026-09-04: "Arc generation: JSON parse failed --
  // Expected ',' or ']' after array element" on a 30-day plan) or the model
  // hit max_tokens twice ("Arc generation: output hit max_tokens=…"). Name
  // the shape problem so the reader has a real next step. This branch sits
  // ahead of the truncation branch on purpose: that copy promises to break
  // the work into smaller pieces, and an arc retry re-runs the same input.
  if (
    normalized.includes('arc generation') ||
    normalized.includes('json parse') ||
    normalized.includes('no valid json')
  ) {
    return 'This series didn’t finish. Try fewer days.';
  }

  if (normalized.includes('output_truncated') || normalized.includes('truncated')) {
    return 'This one was too long. Trying again splits it up.';
  }

  return 'This reading didn’t finish. Your answers are saved.';
}

export function toFriendlyRemainingDaysGenerationError(message: string): string {
  // The daily AI budget copy already says what happened and when it frees up.
  if (isDailyAiBudgetMessage(message)) {
    return message;
  }

  if (isTransientGenerationError(message)) {
    return 'The connection dropped. Your answers are saved.';
  }

  if (message.toLowerCase().includes('content filter')) {
    return 'It’s busy right now. Your answers are saved.';
  }

  return 'The rest didn’t finish. The days you have are safe.';
}
