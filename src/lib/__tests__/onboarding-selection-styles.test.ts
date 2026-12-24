import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.join(__dirname, '../../..');

function readSource(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');
}

describe('onboarding selection styling', () => {
  it('keeps onboarding selected choices bright instead of neutral pressed/dim surfaces', () => {
    const source = readSource('src/app/onboarding.tsx');

    const card = readSource('src/components/ui/OptionCard.tsx');
    expect(source).toContain('<OptionCard');
    expect(card).toContain('<Flood on={selected} color={alpha(colors.accent, Tint.fill)}');
    expect(card).toContain('borderColor: selected ? colors.accent : colors.border');
    expect(source).not.toContain('colors.buttonBackgroundPressed');
    expect(source).not.toContain('colors.borderFocused');
    expect(source).not.toContain('activeOpacity={0.7}');
  });

  // Same rule as WR-21: the cap caption is the only sighted explanation for
  // the locked key-people chips, so it must not sit at hint-level contrast
  // (2.0:1 dark, 2.5:1 light) or at 12pt.
  it('prints the key-people cap caption at readable muted contrast', () => {
    const source = readSource('src/app/onboarding.tsx');
    const captionStart = source.indexOf('{capMessage && (');
    const captionEnd = source.indexOf('{capMessage}', captionStart);
    expect(captionStart).toBeGreaterThan(-1);
    expect(captionEnd).toBeGreaterThan(captionStart);
    const caption = source.slice(captionStart, captionEnd);

    expect(caption).toContain('color: colors.textMuted');
    expect(caption).not.toContain('colors.textHint');
    expect(caption).toContain('fontSize: FontSize.sm');
    expect(caption).not.toContain('FontSize.xs');
  });

  it('keeps onboarding chips on full-bright accent styling when selected', () => {
    const multiSelectSource = readSource('src/components/onboarding/MultiSelectPills.tsx');

    expect(multiSelectSource).toContain('variant="answer"');
    const chipSource = readSource('src/components/ui/Chip.tsx');
    expect(chipSource).toContain('<Flood');
    expect(chipSource).toContain("color={variant === 'filter' ? colors.accent : selectedAccentSurface(colors.accent)}");
    expect(chipSource).toContain('borderColor: selected ? colors.accent : colors.border');
  });

  it('keeps paywall plan selection from dimming and exposes only a QA-gated onboarding bypass', () => {
    const paywallSource = readSource('src/app/paywall.tsx');
    const threeStepPaywallSource = readSource('src/components/onboarding/ThreeStepPaywall.tsx');

    expect(paywallSource).toContain('backgroundColor: selectedPlan === \'yearly\' ? selectedAccentSurface(colors.accent)');
    expect(paywallSource).toContain('backgroundColor: selectedPlan === \'monthly\' ? selectedAccentSurface(colors.accent)');
    expect(threeStepPaywallSource).toContain('backgroundColor: selectedPlan === \'yearly\'');
    expect(threeStepPaywallSource).toContain('? selectedAccentSurface(colors.accent)');
    expect(threeStepPaywallSource).toContain('shouldRenderQaChrome()');
    expect(threeStepPaywallSource).toContain('onSkip();');
  });
});
