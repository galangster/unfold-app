export const SETTINGS_SECTIONS = ['readings', 'companion', 'reminders', 'appearance', 'premium', 'support', 'data'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** What each group is called, over its rows and at the top of its own page. */
export const SETTINGS_TITLES: Record<SettingsSection, string> = {
  readings: 'Your readings',
  companion: 'Companion',
  reminders: 'Reminders',
  appearance: 'Look and sound',
  premium: 'Premium',
  support: 'Support',
  data: 'Your data',
};

export function asSettingsSection(section?: string): SettingsSection | undefined {
  return SETTINGS_SECTIONS.find((name) => name === section);
}
