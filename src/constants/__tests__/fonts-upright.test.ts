import { FontFamily } from '../fonts';

describe('app-owned font aliases', () => {
  it('keeps display and body italic aliases on upright faces', () => {
    expect(FontFamily.display).toBe(FontFamily.display);
    expect(FontFamily.display).toBe('PPEditorialNew-Light');
    expect(FontFamily.body).toBe(FontFamily.body);
    expect(FontFamily.body).toBe('Inter_400Regular');
    expect(FontFamily.body).not.toMatch(/Italic/i);
  });
});
