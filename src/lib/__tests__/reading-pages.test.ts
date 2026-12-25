import { adaptivePaneLane, resolveAdaptiveLayout, resolveAdaptivePanes } from '../adaptive-layout';
import { DEFAULT_READING_PAGES, hasReadingPagesChoice, resolveReadingPanes, windowHold } from '../reading-pages';

const at = (width: number, height: number) => resolveAdaptiveLayout({ width, height, insetTop: 24, insetBottom: 20 });
const PHONE = at(390, 844);
const DUO_UPRIGHT = at(669, 951);
const DUO_SIDEWAYS = at(951, 669);
const IPAD_UPRIGHT = at(834, 1210);
const IPAD_SIDEWAYS = at(1210, 834);

describe('reading pages', () => {
  it('is one page upright and two sideways until the reader chooses', () => {
    for (const layout of [DUO_UPRIGHT, IPAD_UPRIGHT]) expect(resolveReadingPanes(layout, DEFAULT_READING_PAGES)).toBeNull();
    for (const layout of [DUO_SIDEWAYS, IPAD_SIDEWAYS]) {
      expect(resolveReadingPanes(layout, DEFAULT_READING_PAGES)).toEqual(resolveAdaptivePanes(layout));
    }
  });

  it('keeps a choice for each way of holding the device', () => {
    const choice = { upright: 'reading-first', sideways: 'one' } as const;
    expect(resolveReadingPanes(IPAD_UPRIGHT, choice)).toMatchObject({ axis: 'column' });
    expect(resolveReadingPanes(IPAD_SIDEWAYS, choice)).toBeNull();
    expect(windowHold(IPAD_UPRIGHT)).toBe('upright');
    expect(windowHold(IPAD_SIDEWAYS)).toBe('sideways');
  });

  it('gives the reading the far side, and that side’s size', () => {
    const choice = { upright: 'reading-second', sideways: 'reading-second' } as const;
    for (const layout of [DUO_UPRIGHT, DUO_SIDEWAYS, IPAD_UPRIGHT, IPAD_SIDEWAYS]) {
      const usual = resolveAdaptivePanes(layout, { stacked: true })!;
      expect(resolveReadingPanes(layout, choice)).toEqual({ ...usual, first: usual.second, second: usual.first, swapped: true });
    }
  });

  it('stacks nothing over a day without questions', () => {
    const choice = { upright: 'reading-second', sideways: 'reading-second' } as const;
    expect(resolveReadingPanes(DUO_UPRIGHT, choice, { stacked: false })).toBeNull();
    expect(resolveReadingPanes(DUO_SIDEWAYS, choice, { stacked: false })).not.toBeNull();
  });

  it('has nothing to choose on a phone, and never splits it', () => {
    expect(hasReadingPagesChoice(PHONE)).toBe(false);
    expect(resolveReadingPanes(PHONE, { upright: 'reading-first', sideways: 'reading-first' })).toBeNull();
    for (const layout of [DUO_UPRIGHT, DUO_SIDEWAYS, IPAD_UPRIGHT, IPAD_SIDEWAYS]) expect(hasReadingPagesChoice(layout)).toBe(true);
  });

  it('centers what floats over a page on the side that page is on', () => {
    const usual = resolveReadingPanes(DUO_SIDEWAYS, DEFAULT_READING_PAGES);
    const swapped = resolveReadingPanes(DUO_SIDEWAYS, { upright: 'one', sideways: 'reading-second' });
    const reading = adaptivePaneLane(DUO_SIDEWAYS, usual, { maxWidth: 300, pane: 'first' });
    const reflection = adaptivePaneLane(DUO_SIDEWAYS, usual, { maxWidth: 300, pane: 'second' });
    expect(adaptivePaneLane(DUO_SIDEWAYS, swapped, { maxWidth: 300, pane: 'first' })).toEqual(reflection);
    expect(adaptivePaneLane(DUO_SIDEWAYS, swapped, { maxWidth: 300, pane: 'second' })).toEqual(reading);
  });
});
