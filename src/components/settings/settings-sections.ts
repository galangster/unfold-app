export const SETTINGS_SECTIONS = ['reminders', 'appearance', 'readings', 'companion', 'premium', 'support', 'data'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** What each group is called, over its rows and at the top of its own page. */
export const SETTINGS_TITLES: Record<SettingsSection, string> = {
  reminders: 'Reminders',
  appearance: 'Look and sound',
  readings: 'Your readings',
  companion: 'Companion',
  premium: 'Premium',
  support: 'Help and feedback',
  data: 'Privacy and your data',
};

export function asSettingsSection(section?: string): SettingsSection | undefined {
  return SETTINGS_SECTIONS.find((name) => name === section);
}
