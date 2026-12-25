import * as fs from 'fs';
import * as path from 'path';
import { remainingCharsLabel } from '@/lib/validation';

describe('onboarding remainingCharsLabel (long-text input counter)', () => {
  it('stays silent while well under the 10% threshold', () => {
    expect(remainingCharsLabel(0, 2000)).toBeNull();
    expect(remainingCharsLabel(1000, 2000)).toBeNull();
    expect(remainingCharsLabel(1799, 2000)).toBeNull();
  });

  it('shows the counter once remaining budget drops to 10% of the cap', () => {
    expect(remainingCharsLabel(1800, 2000)).toBe('200 left');
    expect(remainingCharsLabel(1950, 2000)).toBe('50 left');
  });

  it('reaches zero exactly at the cap', () => {
    expect(remainingCharsLabel(2000, 2000)).toBe('0 left');
  });

  it('clamps to zero rather than going negative if length ever exceeds max', () => {
    expect(remainingCharsLabel(2500, 2000)).toBe('0 left');
  });

  it('is silent for a non-positive max', () => {
    expect(remainingCharsLabel(5, 0)).toBeNull();
  });

  it('is wired into both long-text TextInput blocks in onboarding.tsx', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../app/onboarding.tsx'), 'utf-8');
    const occurrences = src.match(/remainingCharsLabel\(/g) ?? [];
    // aboutMe/discovery multiline, and diagnosticRound
    expect(occurrences.length).toBe(2);
  });
});
