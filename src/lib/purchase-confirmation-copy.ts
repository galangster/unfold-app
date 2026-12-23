export const PURCHASE_CONFIRMATION_TITLE = 'Welcome to Unfold Premium.';

export const PURCHASE_CONFIRMATION_SETUP_TEXT = "Premium is on. Now let's shape a devotional journey around where you are right now.";

export const PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT = "Premium is on. Your first series starts from what you've already shared.";

const HIGHLIGHT_WORD = 'Unfold' as const;

export function getPurchaseConfirmationCopy(mode: 'auto_trial' | 'setup'): {
  title: string;
  detail: string;
  highlightWord: 'Unfold';
} {
  return {
    title: PURCHASE_CONFIRMATION_TITLE,
    detail: mode === 'auto_trial'
      ? PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT
      : PURCHASE_CONFIRMATION_SETUP_TEXT,
    highlightWord: HIGHLIGHT_WORD,
  };
}
