import fs from 'fs';
import path from 'path';

/**
 * Without a role, VoiceOver reads a first-run answer as plain text: a reader
 * can't tell that it is a choice, or which one they picked.
 */
const FILES = [
  'src/app/onboarding.tsx',
  'src/components/onboarding/CommitmentStep.tsx',
  'src/components/onboarding/MultiSelectPills.tsx',
];

/** The opening tags of every touchable control, with their props. */
function openingTags(source: string): { line: number; tag: string }[] {
  const tags: { line: number; tag: string }[] = [];
  const start = /<(?:TouchableOpacity|PressScale|PressFade|Pressable)\b/g;
  for (let match = start.exec(source); match; match = start.exec(source)) {
    let depth = 0;
    let end = match.index;
    for (; end < source.length; end += 1) {
      const char = source[end];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    tags.push({ line: source.slice(0, match.index).split('\n').length, tag: source.slice(match.index, end) });
  }
  return tags;
}

it.each(FILES)('gives every control in %s a role', (file) => {
  const source = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
  // The step picker at the end of the file is a development tool.
  const shipped = source.split('devStepPickerVisible &&')[0];
  const missing = openingTags(shipped)
    .filter(({ tag }) => !tag.includes('accessibilityRole') && !tag.includes('setDevStepPickerVisible'))
    .map(({ line }) => line);
  expect(missing).toEqual([]);
});
