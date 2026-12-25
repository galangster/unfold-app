export const PURCHASE_CONFIRMATION_TITLE = 'Premium is on.';

export const PURCHASE_CONFIRMATION_SETUP_TEXT = "Premium is on. Your first series is written from what you've already\u00A0told\u00A0us.";

export const PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT = "Premium is on. Your first series starts from what you've already shared.";

export const PURCHASE_CONFIRMATION_FIRST_DAYS_TEXT = 'Day two opens in the morning, and every series after these three days is\u00A0yours.';

const HIGHLIGHT_WORD = 'Unfold' as const;

const DETAIL = {
  auto_trial: PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT,
  first_days: PURCHASE_CONFIRMATION_FIRST_DAYS_TEXT,
  setup: PURCHASE_CONFIRMATION_SETUP_TEXT,
} as const;

export function getPurchaseConfirmationCopy(mode: keyof typeof DETAIL): {
  title: string;
  detail: string;
  highlightWord: 'Unfold';
} {
  return {
    title: PURCHASE_CONFIRMATION_TITLE,
    detail: DETAIL[mode],
    highlightWord: HIGHLIGHT_WORD,
  };
}
