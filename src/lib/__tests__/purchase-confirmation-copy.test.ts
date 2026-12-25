import {
  PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT,
  PURCHASE_CONFIRMATION_SETUP_TEXT,
  getPurchaseConfirmationCopy,
} from '../purchase-confirmation-copy';

const TODAY_SETUP_TEXT =
  "Premium is on. Your first series is written from what you've already\u00A0told\u00A0us.";

const AUTO_TRIAL_FORBIDDEN = /shape|question|answer|tell us|\$|day trial/i;

describe('G9 purchase confirmation copy', () => {
  it('keeps the setup constant equal to today\'s onboarding string', () => {
    expect(PURCHASE_CONFIRMATION_SETUP_TEXT).toBe(TODAY_SETUP_TEXT);
    expect(getPurchaseConfirmationCopy('setup')).toEqual({
      title: 'Premium is on.',
      detail: TODAY_SETUP_TEXT,
      highlightWord: 'Unfold',
    });
  });

  it('uses an auto-trial constant that fails the S3 regex', () => {
    expect(PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT).not.toMatch(AUTO_TRIAL_FORBIDDEN);
    expect(getPurchaseConfirmationCopy('auto_trial')).toEqual({
      title: 'Premium is on.',
      detail: PURCHASE_CONFIRMATION_AUTO_TRIAL_TEXT,
      highlightWord: 'Unfold',
    });
  });

  it('promises the three free days a reader already has, and every series after them', () => {
    expect(getPurchaseConfirmationCopy('first_days')).toEqual({
      title: 'Premium is on.',
      detail: 'Day two opens in the morning, and every series after these three days is\u00A0yours.',
      highlightWord: 'Unfold',
    });
  });
});
