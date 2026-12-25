import { assemble, BREATH, breathesWith, breathTurnAt, cueAt, fullness, inPieces, partAt, type Choices } from '../assemble';
import { MEDITATIONS, SHARED } from '../library';
import { GUIDANCE, lengthsOf, minutesOf, PRACTICES, type Meditation } from '../model';

const PSALM = 'The LORD is my shepherd; I shall not want. He makes me lie down in green pastures; He leads me beside quiet waters. He restores my soul; He guides me in the paths of righteousness for the sake of His name.';
const choices: Choices = { length: 'standard', guidance: 'full', voice: 'phoebe' };
const shepherd = MEDITATIONS.find(({ id }) => id === 'shepherd')!;

describe('a session put together', () => {
  const all = MEDITATIONS.flatMap((one) => lengthsOf(one.practice).flatMap((length) => GUIDANCE.map((guidance) => ({ one, length, guidance }))));

  it.each(all)('$one.id, $length, $guidance: fills its minutes in order', ({ one, length, guidance }) => {
    const { parts, cues, seconds } = assemble(one, { length, guidance, voice: 'silas' }, SHARED, PSALM);
    expect(parts.map(({ kind }) => kind)).toEqual(PRACTICES[one.practice].flow);
    parts.forEach((part, i) => expect(part.from).toBeCloseTo(i ? parts[i - 1]!.to : 0));
    expect(parts[parts.length - 1]!.to).toBeCloseTo(seconds);
    // Within a breath of what it says it is, unless the words alone need more.
    expect(seconds).toBeGreaterThan(minutesOf(one.practice, length) * 60 - 15);
    expect(seconds).toBeLessThan(minutesOf(one.practice, length) * 60 * 1.25 + 15);
    cues.forEach((cue, i) => {
      expect(cue.until).toBeGreaterThan(cue.at);
      if (i) expect(cue.at).toBeGreaterThanOrEqual(cues[i - 1]!.until - 1e-6);
    });
    expect(cues[cues.length - 1]!.until).toBeLessThan(seconds);
  });

  it('ends breathing when a breath ends', () => {
    for (const { kind, from, to } of assemble(shepherd, choices, SHARED, PSALM).parts) {
      if (kind === 'breath') expect(((to - from) / (BREATH.in + BREATH.out)) % 1).toBeCloseTo(0);
    }
  });

  it('says less when asked to, and still reads the passage', () => {
    const count = (guidance: Choices['guidance']) => assemble(shepherd, { ...choices, guidance }, SHARED, PSALM).cues;
    expect(count('some').length).toBeLessThan(count('full').length);
    expect(count('quiet').length).toBeLessThan(count('some').length);
    expect(count('quiet').some(({ passage }) => passage)).toBe(true);
  });

  it('keeps a recording at its own length and stretches the silence', () => {
    const clips = { phoebe: { source: 7, seconds: 9 }, silas: { source: 8, seconds: 11 } };
    const one: Meditation = { ...shepherd, says: { arrive: [[{ id: 'a', text: 'Welcome.', clips }]] } };
    for (const length of ['short', 'long'] as const) {
      const [cue] = assemble(one, { ...choices, length, voice: 'silas' }, SHARED).cues;
      expect(cue).toMatchObject({ clip: 8, text: 'Welcome.' });
      expect(cue!.until - cue!.at).toBeCloseTo(11);
    }
  });

  it('starts a recorded passage once, however many pieces are shown', () => {
    const clips = { phoebe: { source: 7, seconds: 30 } };
    const one: Meditation = { ...shepherd, says: { dwell: [[{ id: 'p', text: '', passage: 'whole', clips }]] } };
    const read = assemble(one, choices, SHARED, PSALM).cues.filter(({ id }) => id === 'p');
    expect(read.length).toBeGreaterThan(1);
    expect(read.map(({ clip }) => clip)).toEqual([7, ...read.slice(1).map(() => undefined)]);
    expect(read[read.length - 1]!.until - read[0]!.at).toBeCloseTo(30);
  });

  it('names the passage when the phone has no Bible yet', () => {
    expect(assemble(shepherd, choices, SHARED).cues.filter(({ passage }) => passage).map(({ text }) => text)).toEqual(['Psalm 23', 'Psalm 23', 'Psalm 23']);
  });

  it('gives a part that comes twice its second lines', () => {
    const { cues } = assemble(MEDITATIONS.find(({ id }) => id === 'too-much')!, { ...choices, length: 'short' }, SHARED, PSALM);
    expect(cues.map(({ id }) => id)).toEqual(expect.arrayContaining(['too-much-breath-1', 'too-much-prayer-1']));
  });

  it('knows the part and the line at any moment', () => {
    const session = assemble(shepherd, choices, SHARED, PSALM);
    expect(partAt(session, 0)).toBe(0);
    expect(cueAt(session, 0)).toBe(-1);
    session.parts.forEach(({ from }, i) => expect(partAt(session, from + 0.01)).toBe(i));
    expect(partAt(session, 1e9)).toBe(session.parts.length - 1);
  });
});

describe('a passage in pieces', () => {
  it.each([
    PSALM,
    'And He got up and rebuked the wind and the sea. “Silence!” He commanded. “Be still!” And the wind died down, and it was perfectly calm.',
    '“Go”, he said, “and do not look back”; so they went',
    '. . . and it was so.',
  ])('loses no word of %s', (text) => {
    const pieces = inPieces(text);
    expect(pieces.join(' ').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
    expect(pieces.every((piece) => piece.length > 0)).toBe(true);
  });

  it('is short enough to hold', () => {
    for (const piece of inPieces(PSALM)) expect(piece.split(' ').length).toBeLessThanOrEqual(22);
  });
});

it('breathes in, then out more slowly', () => {
  expect([0, BREATH.in, BREATH.in + BREATH.out].map(fullness)).toEqual([0, 1, 0]);
  expect(fullness(BREATH.in / 2)).toBeCloseTo(0.5);
  expect(fullness(-1)).toBeGreaterThan(0);
});

test('the light is moved by the shortest way to breathe with the words', () => {
  for (const [at, other, moved] of [[0, 0, 0], [3, 21, 0], [118.5, 4, -3], [7, 2, 12]] as const) {
    const next = breathesWith(at, other, moved);
    expect(fullness(at + next)).toBeCloseTo(fullness(other));
    expect(Math.abs(next - moved)).toBeLessThanOrEqual((BREATH.in + BREATH.out) / 2);
  }
});

test('each turn of a led breath is counted, and nothing outside of it', () => {
  const session = assemble(MEDITATIONS.find(({ practice }) => practice === 'now')!, { ...choices, length: 'short' }, SHARED, PSALM);
  const part = session.parts.find(({ kind }) => kind === 'breath')!;
  const first = session.cues.find(({ at }) => at >= part.from)!.at;
  expect([-0.5, 0.1, BREATH.in + 0.1, BREATH.in + BREATH.out + 0.1].map((after) => breathTurnAt(session, first + after))).toEqual([-1, 0, 1, 2]);
  const after = session.parts[session.parts.indexOf(part) + 1]!;
  expect(after.kind === 'breath' ? -1 : breathTurnAt(session, after.from + 0.1)).toBe(-1);
});
