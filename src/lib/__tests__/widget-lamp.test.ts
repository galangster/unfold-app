import { lampProps } from '@/lib/widget-lamp';

const shared = { dayTitle: 'Mercy keeps its hours', dayNumber: 3, scriptureReference: 'Lamentations 3:22', seriesReadToday: false, isSeriesDone: false };
const reader = { devotional: null, position: null, canOpen: true };
const lamp = (over: Partial<typeof shared> = {}, context: Partial<Parameters<typeof lampProps>[1]> = {}) => lampProps({ ...shared, ...over }, { ...reader, ...context });

describe('lampProps', () => {
  it('has the light at Today only while its reading is still to come', () => {
    expect(lamp()).toMatchObject({ isReadingOpen: true, note: 'Today’s reading', title: 'Mercy keeps its hours' });
    expect(lamp({ seriesReadToday: true })).toMatchObject({ isReadingOpen: false, note: 'Read today' });
    expect(lamp({ isSeriesDone: true })).toMatchObject({ isReadingOpen: false, note: 'Today' });
    expect(lamp({ dayNumber: 0 })).toMatchObject({ isReadingOpen: false, note: 'Today' });
    const devotional = { days: [{ dayNumber: 3, isRead: true }] } as never;
    expect(lamp({}, { devotional })).toMatchObject({ isReadingOpen: false });
  });

  it('calls a day that is not on the phone yet only Today', () => {
    expect(lamp({ scriptureReference: '' })).toMatchObject({ isReadingOpen: true, note: 'Today' });
  });

  it('names where the reader stopped as a citation does, and links to that verse', () => {
    expect(lamp({}, { position: { bookId: 19, chapter: 23, verse: 4 } }).leftOff).toEqual({
      chapter: 'Psalm 23',
      verse: 'Psalm 23:4',
      url: 'unfold://(tabs)/(bible)/reader?bookId=19&chapter=23&verse=4',
    });
    expect(lamp({}, { position: { bookId: 45, chapter: 8 } }).leftOff?.verse).toBe('Romans 8:1');
  });

  it('leaves the key out without a place, since iOS stores no null', () => {
    expect(lamp()).not.toHaveProperty('leftOff');
    expect(lamp({}, { position: { bookId: 99, chapter: 1 } })).not.toHaveProperty('leftOff');
  });
});
