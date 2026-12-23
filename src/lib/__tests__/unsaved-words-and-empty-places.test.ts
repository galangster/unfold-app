import { readFileSync } from 'fs';
import { join } from 'path';

const read = (path: string) => readFileSync(join(process.cwd(), 'src', path), 'utf8');

describe('a half-written Bible note', () => {
  const source = read('app/(tabs)/(bible)/reader.tsx');

  it.each(['navigateChapter', 'handleNavigatorSelect'])('is saved before %s moves to another chapter', (name) => {
    const start = source.indexOf(`const ${name} = useCallback`);
    const body = source.slice(start, source.indexOf('}, [', start));
    const keep = body.indexOf('keepUnsavedNote();');
    expect(keep).toBeGreaterThan(-1);
    // The note belongs to the verses still selected, so it is saved first.
    expect(keep).toBeLessThan(body.indexOf('setSelectedVerses(new Set())'));
  });

  it('is saved when the reader leaves the Bible', () => {
    expect(source).toContain('useEffect(() => () => saveNoteOnLeave.current(), []);');
  });

  it('can be as long here as in the note sheet', () => {
    expect(source).toContain('maxLength={1000}');
    expect(read('components/bible/BibleNoteSheet.tsx')).toContain('maxLength={1000}');
  });
});

describe('empty places offer a next step', () => {
  it('starts a note from an empty folder', () => {
    const source = read('app/(tabs)/(journal)/index.tsx');
    const start = source.indexOf('No notes in this folder yet');
    expect(source.slice(start, start + 900)).toMatch(/actionLabel="New note"\s+onAction=\{handleCreateNote\}/);
  });

  it('clears a chat search with no match', () => {
    const source = read('components/companion/CompanionDrawer.tsx');
    const start = source.indexOf('No chats match your search');
    expect(source.slice(start, start + 500)).toContain('label="Clear search"');
  });
});
