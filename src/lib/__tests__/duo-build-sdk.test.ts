import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * iOS sizes an app on an open iPhone Duo by the SDK it was built with. Below
 * iOS 27.1 the app is a narrow column with black around it, and no Info.plist
 * key changes that. EAS picks an iOS 26 image for Expo 57 unless a profile
 * names one, so every profile that reaches the store or TestFlight names it.
 */
type Profile = { extends?: string; distribution?: string; ios?: { distribution?: string; image?: string } };
const root = join(__dirname, '../../..');
const { build } = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8')) as { build: Record<string, Profile> };

function iosSetting(name: string, key: 'distribution' | 'image'): string | undefined {
  const profile = build[name];
  return profile.ios?.[key] ?? (profile.extends ? iosSetting(profile.extends, key) : undefined);
}

const storeProfiles = Object.keys(build).filter((name) => iosSetting(name, 'distribution') === 'store');

it('covers the production and TestFlight profiles', () => {
  expect(storeProfiles).toEqual(expect.arrayContaining(['production', 'production-xcode-27-1', 'qa-testflight', 'qa-replay-testflight']));
});

it.each(storeProfiles)('%s builds with Xcode 27.1 or later', (name) => {
  const [, major, minor] = iosSetting(name, 'image')?.match(/xcode-(\d+)\.(\d+)/) ?? [];
  expect(Number(major) * 100 + Number(minor)).toBeGreaterThanOrEqual(2701);
});
