import { readFileSync } from 'fs';
import * as path from 'path';

/**
 * Contract tests for PR4 (UI de-slop), item #28.
 *
 * These assert on source strings (matching the repo's existing
 * library-deeplink-routing.test.ts / you-settings-dynamic-type-contract.test.ts
 * pattern) because the My Library screens pull in Reanimated and
 * gesture-handler and are not cheaply renderable under jest.
 */

const sourceRoot = path.resolve(__dirname, '..', '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(sourceRoot, relativePath), 'utf8');
}

describe('PR4 My Library de-slop (#28)', () => {
  const library = readSource('app/(tabs)/(you)/my-content.tsx');
  const savedList = readSource('components/saved/SavedSegment.tsx');

  it('builds the Saved page from the same pieces as Journal › Saved', () => {
    for (const piece of ['useSavedList(', '<SavedFilters', '<SavedEntryRow', '<SavedEmpty']) {
      expect(library).toContain(piece);
      expect(savedList).toContain(piece);
    }
  });

  it('names "Highlights" once, as a filter', () => {
    expect((savedList.match(/label: 'Highlights'/g) ?? []).length).toBe(1);
    expect(library).not.toContain("label: 'Highlights'");
  });
});
