import { isAlwaysDarkPath } from '../always-dark-paths';

describe('isAlwaysDarkPath', () => {
  it.each(['/onboarding', '/how-it-works', '/whats-new', '/share-card', '/pass-light', '/unfolded', '/new-series', '/doors', '/generating'])('is dark at %s', (path) => {
    expect(isAlwaysDarkPath(path)).toBe(true);
  });

  it.each(['/', '/paywall', '/feelings', '/settings'])('follows the theme at %s', (path) => {
    expect(isAlwaysDarkPath(path)).toBe(false);
  });
});
