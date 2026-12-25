import * as fs from 'fs';
import * as path from 'path';

const src = fs.readFileSync(path.join(__dirname, '../../app/onboarding.tsx'), 'utf8');

function blockBetween(startNeedle: string, endNeedle: string): string {
  const start = src.indexOf(startNeedle);
  const end = src.indexOf(endNeedle, start + startNeedle.length);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

function expectRadioCards(block: string, includeExampleHint = false) {
  expect(block).toContain('<OptionCard');
  expect(block).toContain('selected={isSelected}');
  expect(block).toContain('label={opt.label}');
  expect(block).toContain('description={opt.description}');
  if (includeExampleHint) {
    expect(block).toContain('example={opt.example}');
  } else {
    expect(block).not.toContain('example=');
  }
}

describe('VA-2 onboarding preference radio semantics', () => {
  it('exposes Faith, Season of life, Voice, and Depth cards as radios with checked state', () => {
    // One question per page: each block is its own step.
    const faith = blockBetween("if (step.type === 'stylePreferences1')", "if (step.type === 'lifeStage')");
    const life = blockBetween("if (step.type === 'lifeStage')", "if (step.type === 'stylePreferences2')");
    const voice = blockBetween("if (step.type === 'stylePreferences2')", "if (step.type === 'contentDepth')");
    const depth = blockBetween("if (step.type === 'contentDepth')", "if (step.type === 'threeStepPaywall')");

    expectRadioCards(faith);
    expectRadioCards(life);
    expectRadioCards(voice, true);
    expectRadioCards(depth);

    expect(src).toContain('label: "I\'m exploring"');
    expect(src).toContain('label: "I\'m in a reflective season"');
    expect(src).toContain('label: "Take me deeper"');
  });

  it('announces an option card as a radio with its state and description', () => {
    const card = fs.readFileSync(path.join(__dirname, '../../components/ui/OptionCard.tsx'), 'utf8');
    expect(card).toContain('accessibilityRole="radio"');
    expect(card).toContain('accessibilityState={{ checked: selected, disabled }}');
    expect(card).toContain("[label, detail, description].filter(Boolean).join(', ')");
    expect(card).toContain('accessibilityHint={example}');
  });

  it('does not add radio semantics to unrelated multi-select chips', () => {
    const pills = fs.readFileSync(
      path.join(__dirname, '../../components/onboarding/MultiSelectPills.tsx'),
      'utf8',
    );
    expect(pills).not.toContain('accessibilityRole="radio"');
  });
});
