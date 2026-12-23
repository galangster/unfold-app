---
schemaVersion: 1
name: Unfold
status: revised-record
ratifiedBy: "Nick, 2026-09-28"
revised: "2026-12-23. Token changes made to raise the design system score. Not ratified again yet."
recordedFrom: "branch design-system-9, 2026-12-23, based on origin/main de245301b527"
sources:
  "src/constants/colors.ts": "1aedeae6ec85"
  "src/constants/fonts.ts": "6b81be47cd25"
  "src/constants/typography.ts": "ae77173eb80e"
  "src/constants/spacing.ts": "1f6609a3d314"
  "src/constants/radius.ts": "97bb19d136df"
  "src/constants/shadows.ts": "1a880a643c74"
  "src/constants/animations.ts": "ef134ca137ff"
  "eslint-rules/design-tokens.js": "3faeed12c76d"
  ".impeccable.md": "f3820e111040"
colors:
  dark:
    background: "#0A0A0A"
    backgroundElevated: "#141210"
    text: "#F5F0EB"
    accent: "#C8A55C"
    contrastText: "#0A0A0A"
  light:
    background: "#FAF7F2"
    backgroundElevated: "#FFFFFF"
    text: "#1C1710"
    accent: "#78602B"
    contrastText: "#FAF7F2"
typography:
  display: "PP Editorial New Light"
  body: "Inter"
  sizes: [11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 24, 28, 30, 32, 36, 44, 48, 50, 60]
spacing:
  scale: [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 80, 96, 128, 160, 192]
radii:
  scale: [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 999]
---

# Unfold Design Context

> The files in `src/constants` are authoritative. This file explains them.
> Nick ratified the first version on 2026-09-28. The 2026-12-23 revision adds scale steps,
> deepens four light accents, and records the shared components and the lint rule.
> Each source value above is the Git blob ID of the file at the recorded commit.

## Overview

Unfold is a React Native app with Expo. Styles use the tokens in `src/constants`.
NativeWind stays in the build, but `tailwind.config.js` carries no theme and `className` is a lint error.
The design context file `.impeccable.md` gives the personality: warm, sacred, and personal.
The interface is a calm editorial devotional companion. It is not a dashboard.

The design principles of `.impeccable.md`:

1. Make Today a daily liturgy, not a dashboard.
2. Lead with scripture, series context, and one clear next action.
3. Use glow, particles, and motion only when they explain state.
4. Treat streaks as rhythm. Keep them secondary to the devotional content.
5. Make the Companion relational and pastoral.
6. Keep copy short, specific, and human.
7. Preserve the bottom navigation and the release-critical flows.

## Color

Source: `src/constants/colors.ts`. The file names itself the single source of truth for colors.

| Token | Dark | Light | Role in the source |
| --- | --- | --- | --- |
| `background` | `#0A0A0A` | `#FAF7F2` | Primary background |
| `backgroundPure` | `#000000` | `#FFFFFF` | Pure background |
| `backgroundElevated` | `#141210` | `#FFFFFF` | Elevated surface |
| `text` | `#F5F0EB` | `#1C1710` | Body copy. 17.49 to 1 dark, 16.66 to 1 light |
| `textMuted` | text at alpha 0.6 | text at alpha 0.68 | Readable meta at 12 to 15 px. 6.56 to 1 dark, 5.94 to 1 light |
| `textSubtle` | text at alpha 0.4 | text at alpha 0.55 | Icons only. Never words. 3.46 to 1 dark, 3.88 to 1 light |
| `textHint` | text at alpha 0.25 | text at alpha 0.40 | Non-text chrome. 2.04 to 1 dark, 2.52 to 1 light |
| `inputBackground` | text at alpha 0.05 | text at alpha 0.06 | Input fill |
| `inputBackgroundFocused` | text at alpha 0.08 | text at alpha 0.09 | Input fill with focus |
| `buttonBackground` | text at alpha 0.08 | text at alpha 0.10 | Button fill |
| `buttonBackgroundPressed` | text at alpha 0.14 | text at alpha 0.14 | Button fill on press |
| `border` | text at alpha 0.08 | text at alpha 0.10 | Border |
| `borderFocused` | text at alpha 0.18 | text at alpha 0.18 | Border with focus |
| `borderStrong` | text at alpha 0.28 | text at alpha 0.25 | Strong border |
| `glassBackground` | text at alpha 0.12 | white at alpha 0.9 | Glass menu fill |
| `glassBorder` | text at alpha 0.18 | text at alpha 0.08 | Glass menu border |
| `fillSubtle` | text at alpha 0.055 | text at alpha 0.045 | Segmented controls, list rows, setting groups |
| `fillSelected` | text at alpha 0.16 | text at alpha 0.10 | Selected option inside a `fillSubtle` group |
| `accent` | `#C8A55C` | `#78602B` | Warm gold, for minimal use. The light value has 5.6 to 1 on cream and 4.5 to 1 on a 15% tint of itself |
| `contrastText` | `#0A0A0A` | `#FAF7F2` | Ink on accent fills. 8.48 to 1 dark, 5.6 to 1 light |
| `success` | `rgba(74, 222, 128, 0.9)` | `rgba(34, 197, 94, 0.9)` | Status |
| `error` | `rgba(248, 113, 113, 0.9)` | `rgba(204, 25, 38, 0.9)` | Status. The light value has 4.70 to 1 on cream |

`src/lib/__tests__/accent-contrast.test.ts` measures the text, error and accent ratios.
`Fixed` in the same file holds colors that do not follow the theme: scrims, ink on photos, red letters.

### Accent themes

Source: `src/constants/colors.ts`, the constant `ACCENT_THEMES`.
Each value holds 4.5 to 1 as text on the page, as text on a 10% wash of itself, and as a button fill.

| Theme | Dark | Light |
| --- | --- | --- |
| Gold | `#C8A55C` | `#78602B` |
| Ocean | `#5B9BD5` | `#366794` |
| Rose | `#D4828F` | `#934E5D` |
| Forest | `#6DAF7B` | `#3C6E48` |
| Lavender | `#9B8EC4` | `#675A9A` |
| Ember | `#D4895C` | `#8B5635` |
| Slate | `#7796C5` | `#395D93` |

## Typography

Sources: `src/constants/fonts.ts` and `src/constants/typography.ts`.

| Role | Family |
| --- | --- |
| Display and headings | PP Editorial New Light |
| Body and interface | Inter: regular, medium, semibold, bold |
| Reading | Source Serif, Garamond, Lora, Crimson, Merriweather, or Inter. The reader selects one |

The source gives two rules in its comments:

- The display italic uses the regular face. Nick prefers no serif italics.
- The interface uses upright text. Journal marks can use a true italic.

| `FontSize` | Value | `FontSize` | Value |
| --- | --- | --- | --- |
| `micro` | 11 | `title` | 21 |
| `xs` | 12 | `2xl` | 24 |
| `footnote` | 13 | `headline` | 28 |
| `sm` | 14 | `3xl` | 30 |
| `subhead` | 15 | `hero` | 32 |
| `base` | 16 | `4xl` | 36 |
| `body` | 17 | `display` | 44 |
| `lg` | 18 | `5xl` | 48 |
| `xl` | 20 | `wordmark` | 50 |
| | | `6xl` | 60 |

Line heights in points (`Leading`): even steps from 12 to 40, then 48 and 56.
Line height ratios (`LineHeight`), for sizes that change at runtime: tight 1.2, normal 1.5, relaxed 1.7.
Tracking (`Tracking`): display -0.5, tight -0.3, snug -0.15, none 0, wide 0.2, wider 0.5, label 1.2, ornament 4.

| Preset | Family | Size | Line height | Tracking |
| --- | --- | --- | --- | --- |
| `displayLg` | Display | 32 | 38 | -0.15 |
| `displayMd` | Display | 21 | 25 | none |
| `displaySm` | Display | 18 | 22 | none |
| `bodyLg` | Inter regular | 18 | 27 | none |
| `bodyMd` | Inter regular | 16 | 24 | none |
| `bodySm` | Inter regular | 14 | 21 | none |
| `bodyRelaxed` | Inter regular | 16 | 26 | 0 |
| `uiLg` | Inter semibold | 16 | 19 | none |
| `uiMd` | Inter medium | 14 | 17 | none |
| `uiSm` | Inter regular | 12 | 14 | none |
| `caption` | Inter regular | 11 | 17 | none |
| `sectionHeader` | Inter semibold | 20 | 24 | 0 |
| `cardMeta` | Inter regular | 12 | 18 | 0 |
| `onboardingHeadline` | Display | 28 | 37 | -0.15 |

The source gives three rules in its comments:

- `sectionHeader` uses sentence case. It replaces a label with a rule above a content group.
- Every label, button and title uses sentence case ("Try again", "Select a day"). Names keep their capitals: Streak Society, Unfold Premium, Old Testament, Privacy Policy.
- `cardMeta` sits below the card title.
- `FontSize.micro` (11) is for badges, counts and labels inside a drawing. Anything a reader reads as words is 12 or larger.
- `onboardingHeadline` is the one scale for each onboarding question.

## Spacing

Source: `src/constants/spacing.ts`. The base is 8, with half steps.

Scale: 0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 80, 96, 128, 160, 192.
Icons (`IconSize`): xs 12, sm 14, md 16, lg 18, xl 20, 2xl 24, 3xl 28, 4xl 32, 5xl 40, 6xl 48, 7xl 64.
Press feedback (`PressOpacity`): soft 0.85 for cards, default 0.7 for everything else, none 1.

## Radius

Source: `src/constants/radius.ts`.

| Token | Value |
| --- | --- |
| `none` | 0 |
| `bar` | 2 |
| `xs` | 4 |
| `tag` | 6 |
| `sm` | 8 |
| `chip` | 10 |
| `md` | 12 |
| `card` | 14 |
| `lg` | 16 |
| `xl` | 20 |
| `2xl` | 24 |
| `full` | 999 |

## Depth

Source: `src/constants/shadows.ts`. Each shadow is black. Only `drawer` has an x offset (4).

| Tier | Offset y | Opacity | Radius | Android elevation |
| --- | --- | --- | --- | --- |
| `sm` | 2 | 0.06 | 10 | 2 |
| `md` | 2 | 0.08 | 10 | 3 |
| `lg` | 4 | 0.12 | 16 | 6 |
| `sheet` | -4 | 0.12 | 20 | 24 |
| `drawer` | 0 | 0.18 | 12 | 12 |

In the dark theme, a surface styled with `elevated` takes a border in place of a shadow.
The border is 1 px of warm white at alpha 0.09. The tiers `lg` and `sheet` use alpha 0.14.
The function `elevated` applies the correct treatment for the theme.
Accent glows are separate from depth: `Glow.action`, `Glow.card`, `Glow.strong` and `Glow.halo`.

## Motion

Source: `src/constants/animations.ts`.

| Token | Values (ms) | Use |
| --- | --- | --- |
| `Duration` | instant 100, fast 150, normal 250, slow 340 | Product UI |
| `Narrative` | settle 420, reveal 600, linger 800, sweep 1200, hold 1800, epilogue 2500 | Onboarding, reveals, celebrations |
| `Loop` | pulse 600, breath 1200, drift 1800, float 2800, tide 4000 | One half-cycle of a repeating loop |
| `beat(n)` | n x 200 | Entrance choreography |
| `Delay` | xs 40, sm 80, md 120 | Short cascades |

| Curve | Use |
| --- | --- |
| `Ease.out` | Anything that enters, leaves or answers a touch |
| `Ease.sheet` | Bottom sheets sliding in |
| `Ease.loop` | Repeating motion: pulses, shimmers, waveforms |
| `Ease.drift` | Particles, sparks and rings that coast to a stop |

There is no ease-in. It starts slowly, which is the moment the reader is watching.
A pressed control shrinks to `PRESS_SCALE` (0.97) on touch down.
Content does not wait on an entrance: outside onboarding and celebrations, delays stay within `Delay`.
The outside bar for design and motion is a separate 15-row standard, held with the project's notes.

`Spring` and `SpringConfig` do not overshoot. `Spring.release` returns a dragged surface to rest.
Each caller must snap or skip the motion when the reader asks for reduced motion.

## Shared components

Source: `src/components/ui`.

| Component | Use |
| --- | --- |
| `Button` | Every filled action. Sizes `hero`, `lg`, `md`, `sm`; `shape="pill"` for bars and voice controls |
| `Button variant="soft"` | The quiet main action on a page that is mostly words, such as Today: accent at 0.10 with a thin accent border, a pill by default. In a row, give it `flexBasis: '100%'`; `fullWidth` only stretches it inside a column |
| `Button variant="ghost"` | A second way forward, in the accent. Add `quiet` for a way out, such as Skip or Not now: it turns gray, so it never competes with the main action |
| `ScreenHeader` | Back button and serif title on every screen opened from another one |
| `Chip` | Filters, suggestions, references. `count` shows a trailing number |
| `OptionCard` | One choice in a single-select list |
| `Input` | Boxed text fields and search bars. Free writing surfaces stay plain |
| `Sheet` | A bottom sheet with standard layout |
| `useSheetMotion`, `useSheetDrag` | Slide, drag and reduced motion for a sheet with its own layout. `verticalOnly` for a drag region beside buttons |
| `sheet-motion.ts` | The distances, speeds and curves of every bottom sheet, and `shouldDismissSheet`: a flick down or a long drag closes, a flick up keeps it open |
| `swipe-motion.ts` | How a card that swipes away, or a row that slides over its actions, settles. A flick decides by its direction, then the distance |
| `getSettingsCardStyle` | The card behind grouped rows on You and Settings (`src/components/settings`). Its icons are neutral; the accent stays for actions |
| `PressScale` | A touchable that gives under the finger. `Button`, `Chip` and `OptionCard` use it |
| `VoiceSheetParts` | Header, microphone, recording, playback and error parts of the voice sheets (`src/components/voice`) |

`Input` takes `invalid` for a field that failed.
Onboarding is dark in both themes. `AlwaysDarkTheme` in `src/lib/theme.tsx` gives the shared components inside it dark colors.

## Enforcement

- `unfold/design-tokens` in `eslint-rules` rejects typed-in colors, fonts, sizes, spacing, radii, shadows, durations and easing curves.
  It also rejects `className`. `eslint.config.js` lists the exempt files with a reason for each.
- `accent-contrast.test.ts` holds every accent and text color to 4.5 to 1.
- `design-token-mirrors.test.ts` holds the widget and notes editor copies to `colors.ts`.

## Not defined

- No warning color.
- No ordered shade ramp for a color. The text tiers are alpha steps of one base color.
- No token for a maximum width.
