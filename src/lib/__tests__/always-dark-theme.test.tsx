import React from 'react';
import { DarkColors, LightColors, ACCENT_THEMES } from '@/constants/colors';
import { AlwaysDarkTheme, FixedTheme, ThemeProvider, useTheme } from '../theme';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn() }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/lib/store', () => ({
  ACCENT_THEMES: jest.requireActual('@/constants/colors').ACCENT_THEMES,
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ user: { themeMode: 'light', accentTheme: 'ocean' } }),
}));

type Seen = ReturnType<typeof useTheme>;

function Probe({ onRender }: { onRender: (theme: Seen) => void }) {
  onRender(useTheme());
  return null;
}

// Onboarding is dark by design and light-mode readers reach it to start a new
// series, so the shared buttons and cards on it must not use light ink.
it('gives dark colors to everything inside for a light-mode reader', () => {
  let outside: Seen | undefined;
  let inside: Seen | undefined;
  act(() => {
    renderer.create(
      <ThemeProvider>
        <Probe onRender={(theme) => { outside = theme; }} />
        <AlwaysDarkTheme>
          <Probe onRender={(theme) => { inside = theme; }} />
        </AlwaysDarkTheme>
      </ThemeProvider>,
    );
  });

  expect(outside?.isDark).toBe(false);
  expect(inside?.isDark).toBe(true);
  expect(inside?.colors.text).toBe(DarkColors.text);
  expect(inside?.colors.background).toBe(DarkColors.background);
  expect(inside?.colors.accent).toBe(ACCENT_THEMES.find((theme) => theme.id === 'ocean')?.dark);
});

// The morning half of a psalm is light even while the page around it is dark.
it('gives light colors to everything inside a light part of a dark page', () => {
  let inside: Seen | undefined;
  act(() => {
    renderer.create(
      <ThemeProvider>
        <FixedTheme scheme="dark">
          <FixedTheme scheme="light">
            <Probe onRender={(theme) => { inside = theme; }} />
          </FixedTheme>
        </FixedTheme>
      </ThemeProvider>,
    );
  });

  expect(inside?.isDark).toBe(false);
  expect(inside?.colors.text).toBe(LightColors.text);
  expect(inside?.colors.accent).toBe(ACCENT_THEMES.find((theme) => theme.id === 'ocean')?.light);
});
