import * as fs from 'fs';
import * as path from 'path';

const sourceRoot = path.join(__dirname, '../..');
const src = fs.readFileSync(path.join(sourceRoot, 'app/paywall.tsx'), 'utf-8');

describe('paywall close button (RT-PAYWALL-1)', () => {
  it('renders the close affordance with CloseButton, a PressScale (gesture-library touchables strand absolute styles off-screen)', () => {
    const at = src.indexOf('accessibilityLabel="Close"');
    expect(at).toBeGreaterThan(-1);
    expect(src.slice(src.lastIndexOf('\n      <', at), at)).toMatch(/^\n {6}<CloseButton\n/);
  });

  it('removed the never-rendered absolute RNGH close button', () => {
    expect(src).not.toContain('accessibilityLabel="Close paywall"');
    expect(src).not.toContain("position: 'absolute',\n          top: insets.top + 8,");
  });

  it('close button routes through handleClose (completion-nav matrix) and blocks mid-purchase', () => {
    const at = src.indexOf('accessibilityLabel="Close"');
    const pressableBlock = src.slice(src.lastIndexOf('<CloseButton', at), src.indexOf('/>', at));
    expect(pressableBlock).toContain('onPress={handleClose}');
    // §3.2/K13: the close control is also blocked while a purchase waits for
    // its entitlement grant, so the guard now reads isPurchasing || pending.
    expect(pressableBlock).toContain('disabled={exitDisabled}');
  });
});

describe('paywall billing disclosure (RT-PAYWALL-2/RT-PAYWALL-8)', () => {
  it('waits for RevenueCat packages instead of rendering stale fallback prices', () => {
    expect(src).toContain('const offeringsReady = Boolean(yearlyPackage && monthlyPackage);');
    expect(src).toContain("yearlyPackage?.product.priceString ?? ''");
    expect(src).toContain("monthlyPackage?.product.priceString ?? ''");
    expect(src).not.toContain("yearlyPackage?.product.priceString ?? '$59.99'");
    expect(src).not.toContain("monthlyPackage?.product.priceString ?? '$9.99'");
  });

  it('passes the real offerings state into the shared renewal-disclosure helper', () => {
    expect(src).toContain('const disclosureText = getPaywallRenewalDisclosure({');
    expect(src).toContain('offeringsReady,');
  });

  it('passes RC-verified per-selected-plan trial eligibility to the disclosure', () => {
    expect(src).toContain('hasFreeTrial: isTrialEligible');
  });

  it('derives the per-month price from the shared trunc-to-cent formatter', () => {
    expect(src).toContain('getPerMonthEquivalent(yearlyRaw, yearlyPrice)');
  });
});

describe('paywall plan selector semantics (RT-PAYWALL-3/4/6)', () => {
  it('exposes both plan chips as radios with checked state', () => {
    expect((src.match(/accessibilityRole="radio"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(src).toContain("accessibilityState={{ selected: selectedPlan === 'yearly', checked: selectedPlan === 'yearly' }}");
    expect(src).toContain("accessibilityState={{ selected: selectedPlan === 'monthly', checked: selectedPlan === 'monthly' }}");
    expect(src).not.toContain('accessibilityRole="tab"');
  });

  it('yearly chip label carries the real annual price only after plans resolve', () => {
    expect(src).toContain('const yearlyPlanAccessibilityLabel = offeringsReady');
    expect(src).toContain('Yearly plan loading');
    expect(src).toContain('Monthly plan loading');
    expect(src).toContain("`Yearly plan, ${yearlyPrice} per year${perMonthFromYearly ? `, equal to ${perMonthFromYearly} per month` : ''}");
  });

  it('disables purchase CTA and exposes retry while prices are unavailable', () => {
    expect(src).toContain('const isSubscribeDisabled = isPurchasing || !offeringsReady || isWaitingForEntitlement');
    expect(src).toContain('Subscription plans unavailable');
    expect(src).toContain('label="Try again"');
    expect(src).toContain('{plansFailed ? null : (');
  });

  it('comparison boolean cells expose Free/Premium inclusion labels', () => {
    expect(src).toContain("row.free ? 'Included in Free' : 'Not included in Free'");
    expect(src).toContain("'Included in Premium'");
  });

  it('SAVE badge uses background ink on solid accent and is hidden from the a11y tree', () => {
    const badge = src.slice(src.indexOf('Save {savingsPercent}%') - 600, src.indexOf('Save {savingsPercent}%'));
    expect(badge).toContain("backgroundColor: selectedPlan === 'yearly' ? colors.accent : colors.buttonBackground,");
    expect(badge).toContain('accessibilityElementsHidden');
    expect(badge).toContain("color: selectedPlan === 'yearly' ? colors.background : colors.textMuted");
    expect(src).not.toContain('`${colors.accent}30`');
  });
});

describe('standalone paywall verified completion (MP-2)', () => {
  it('does not await optional notification work on the verified payment path', () => {
    expect(src).toContain('finishVerifiedPaywallFlow');
    expect(src).not.toMatch(/await syncTrialEndingNotification\(\)/);
  });
});
