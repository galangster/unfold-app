import { lampWords, placeWords, stepAt, tourReading, tourSteps, useTodayTour } from '../today-tour';

const box = { x: 0, y: 0, width: 10, height: 10 };
const all = { reading: box, sky: box, you: box, places: box };
const base = { spots: all, reading: 'waits', hasStar: true, minutes: 15, hasLamp: true, companion: 'Theo' } as const;

describe('what the tour of Today says', () => {
  it('goes from the reading to the lamp, and leaves out what isn’t there', () => {
    expect(tourSteps(base).map((step) => step.spot)).toEqual(['reading', 'sky', 'you', 'places']);
    expect(tourSteps({ ...base, spots: { reading: box, places: box } }).map((step) => step.spot)).toEqual(['reading', 'places']);
  });

  it('says only what is true of the page', () => {
    expect(tourSteps(base)[0].body).toBe('Today’s reading takes about 15 minutes.');
    expect(tourSteps({ ...base, reading: 'read' })[0].title).toBe('Come back here tomorrow');
    expect(tourSteps(base)[1].title).toBe('Every star is a day you read');
    expect(tourSteps({ ...base, hasStar: false })[1].title).toBe('Each day you read lights a star');
    expect(['unread', 'reveal-ready', 'complete-today', 'tomorrow-locked', 'preparing', 'journey-complete', 'premium-paused'].map(tourReading))
      .toEqual(['waits', 'waits', 'read', 'read', 'written', 'other', 'other']);
  });

  it('teaches the lamp by hand, by double tap under a screen reader, and the rail where there is no lamp', () => {
    expect(tourSteps(base)[3].title).toBe('Hold this light and slide');
    expect(tourSteps({ ...base, spoken: true })[3].body).toContain('Double tap Places');
    expect(tourSteps({ ...base, hasLamp: false })[3].body).toBe('Devotional, Bible, Theo, Journal and You are along this side.');
  });

  it('answers the lamp', () => {
    useTodayTour.getState().start('today');
    useTodayTour.getState().set({ on: { spot: 'places', rect: box, words: box, leaving: null, shows: false } });
    const { lampDid } = useTodayTour.getState();
    const said = () => lampWords(useTodayTour.getState().lamp, 'Theo');
    expect(said()).toBeNull();
    lampDid('open');
    expect(said()?.title).toBe('Now slide to a place');
    lampDid({ near: 3 });
    expect(said()).toEqual({ title: 'Ask anything, or just talk', body: 'Let go to open Theo.' });
    lampDid({ near: 5 });
    expect(said()).toEqual({ title: 'Your library and settings', body: 'Let go to open your profile.' });
    // The finger is back by the lamp, where letting go opens nothing.
    lampDid({ near: -1 });
    expect(said()?.title).toBe('Now slide to a place');
    expect(lampWords(useTodayTour.getState().lamp, 'Theo', true)?.body).toBe('Double tap its name to go there.');
    lampDid('close');
    expect(said()?.title).toBe('That’s the way around');
    // The next tour starts from the beginning.
    useTodayTour.getState().stop('today');
    lampDid('open');
    expect(useTodayTour.getState().lamp.open).toBe(false);
    useTodayTour.getState().start('today');
    expect(said()).toBeNull();
    useTodayTour.getState().stop('today');
  });
});

describe('the Today it belongs to', () => {
  const tour = () => useTodayTour.getState();

  it('goes on in the set of tabs in front when the one under it is let go', () => {
    tour().start('under');
    tour().start('front');
    tour().stop('under');
    expect(tour()).toMatchObject({ running: true, owner: 'front' });
    tour().stop('front');
    expect(tour()).toMatchObject({ running: false, owner: null, on: null });
  });

  it('is not started again by what the page still says as it leaves', () => {
    const on = { spot: 'sky' as const, rect: box, words: box, leaving: null, shows: true };
    tour().start('today');
    tour().set({ on });
    expect(tour().on).toEqual(on);
    tour().stop('today');
    tour().set({ on, ending: true, reading: 'read' });
    expect(tour()).toMatchObject({ running: false, ending: false, on: null, reading: 'read' });
  });

  it('finds everything anew each time', () => {
    tour().start('today');
    tour().mark('sky', box);
    tour().start('today');
    expect(tour().spots).toEqual({});
    tour().stop('today');
  });

  it('goes on to what is left when the thing it shows goes from the page', () => {
    const left = tourSteps({ ...base, spots: { reading: box, you: box, places: box } });
    expect(left[stepAt(left, 'sky')].spot).toBe('you');
    const noLamp = tourSteps({ ...base, spots: { reading: box, you: box } });
    expect(noLamp[stepAt(noLamp, 'places')].spot).toBe('you');
    expect(stepAt(left, null)).toBe(0);
  });
});

describe('where its words stand', () => {
  const phone = { tall: 230, window: { width: 393, height: 852 }, insets: { top: 59, bottom: 34 }, lane: { left: 0, width: 393 }, lampTop: 760, textScale: 1 };
  const clear = (a: { y: number; height: number }, b: { y: number; height: number }) => a.y + a.height <= b.y || b.y + b.height <= a.y;

  it('is beside the spot, never on it', () => {
    const reading = { x: 24, y: 520, width: 345, height: 150 };
    expect(clear(placeWords({ ...phone, spot: 'reading', rect: reading }), reading)).toBe(true);
    const you = { x: 331, y: 75, width: 38, height: 38 };
    const words = placeWords({ ...phone, spot: 'you', rect: you });
    expect(clear(words, you)).toBe(true);
    expect(words.x + words.width).toBeLessThanOrEqual(393 - 20);
  });

  it('is over the names the lamp opens, and on the screen', () => {
    const lamp = { x: 140, y: 760, width: 112, height: 64 };
    const words = placeWords({ ...phone, spot: 'places', rect: lamp });
    expect(words.y).toBeGreaterThanOrEqual(59);
    expect(words.y + words.height).toBeLessThan(782 - 268 - 48);
  });

  it('stays on one page of an open folding phone, and off the side rail', () => {
    const lane = { left: 480, width: 460 };
    const open = { ...phone, window: { width: 940, height: 700 }, lane, lampTop: 600 };
    const left = placeWords({ ...open, spot: 'sky', rect: { x: 0, y: 80, width: 460, height: 300 } });
    expect(left.x + left.width).toBeLessThanOrEqual(480);
    const right = placeWords({ ...open, spot: 'you', rect: { x: 880, y: 60, width: 38, height: 38 } });
    expect(right.x).toBeGreaterThanOrEqual(480);
    const rail = { x: 0, y: 200, width: 72, height: 400 };
    expect(placeWords({ ...open, lampTop: null, spot: 'places', rect: rail }).x).toBeGreaterThanOrEqual(72);
  });
});
