/**
 * Screens that are dark in every theme. The status bar needs light text there,
 * or a reader on the light theme loses the clock and battery against the ground.
 */
const ALWAYS_DARK_PATHS = new Set(['/onboarding', '/how-it-works', '/whats-new', '/share-card', '/pass-light', '/unfolded', '/new-series', '/doors', '/generating']);

export function isAlwaysDarkPath(pathname: string): boolean {
  return ALWAYS_DARK_PATHS.has(pathname);
}
