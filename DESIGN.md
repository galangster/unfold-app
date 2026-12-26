---
schemaVersion: 1
name: Unfold
status: revised-record
ratifiedBy: "Nick, 2026-09-28"
revised: "2026-12-23. Token changes made to raise the design system score. Not ratified again yet."
recordedFrom: "branch design-system-9, 2026-12-23, based on origin/main de245301b527"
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
  sizes: [11, 12, 13, 14, 15, 16, 17, 18, 20, 24, 28, 32, 36, 44, 48, 60, 80, 108]
spacing:
  scale: [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 80, 96, 128, 160, 192]
radii:
  scale: [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 26, 999]
---

# Unfold Design Context

> The files in `src/constants` are authoritative. This file explains them.
> Nick ratified the first version on 2026-09-28. The 2026-12-23 revision adds scale steps,
> deepens four light accents, and records the shared components and the lint rule.
> `src/lib/__tests__/design-doc.test.ts` fails when a table here and the code disagree.

## Overview

Unfold is a React Native app with Expo. Styles use the tokens in `src/constants`.
There is no NativeWind or Tailwind, and `className` is a lint error.
The design context file `.impeccable.md` gives the personality: warm, sacred, and personal.
The interface is a calm editorial devotional companion. It is not a dashboard.

The design principles of `.impeccable.md`:

1. Make Today a daily liturgy, not a dashboard.
2. Lead with scripture, series context, and one clear next action.
3. Use glow, particles, and motion only when they explain state.
4. Never count days in a row. What was read stays read, and a missed day costs nothing.
5. Make the Companion relational and pastoral.
6. Keep copy short, specific, and human.
7. One light leads everywhere: the lamp is the way between places. Preserve it and the release-critical flows.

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
| `textHint` | text at alpha 0.25 | text at alpha 0.4 | Non-text chrome. 2.04 to 1 dark, 2.52 to 1 light |
| `inputBackground` | text at alpha 0.05 | `rgba(96, 72, 28, 0.08)` | Input fill |
| `inputBackgroundFocused` | text at alpha 0.08 | `rgba(96, 72, 28, 0.12)` | Input fill with focus |
| `buttonBackground` | text at alpha 0.08 | `rgba(96, 72, 28, 0.13)` | Button fill |
| `buttonBackgroundPressed` | text at alpha 0.14 | `rgba(96, 72, 28, 0.18)` | Button fill on press |
| `border` | text at alpha 0.08 | text at alpha 0.1 | Border |
| `borderFocused` | text at alpha 0.18 | text at alpha 0.18 | Border with focus |
| `borderStrong` | text at alpha 0.28 | text at alpha 0.25 | Strong border |
| `glassBackground` | text at alpha 0.12 | white at alpha 0.9 | Glass menu fill |
| `glassBorder` | text at alpha 0.18 | text at alpha 0.08 | Glass menu border |
| `fillSubtle` | text at alpha 0.055 | text at alpha 0.045 | Segmented controls, list rows, setting groups |
| `fillSelected` | text at alpha 0.16 | text at alpha 0.1 | Selected option inside a `fillSubtle` group |
| `accent` | `#C8A55C` | `#78602B` | Warm gold, for minimal use. The light value has 5.6 to 1 on cream and 4.5 to 1 on a 15% tint of itself |
| `contrastText` | `#0A0A0A` | `#FAF7F2` | Ink on accent fills. 8.48 to 1 dark, 5.6 to 1 light |
| `success` | `rgba(74, 222, 128, 0.9)` | `rgba(34, 197, 94, 0.9)` | Status |
| `error` | `rgba(248, 113, 113, 0.9)` | `rgba(184, 18, 30, 0.95)` | Status. The light value has 5.9 to 1 on cream and 4.5 to 1 on a 15% tint of itself |

`src/lib/__tests__/accent-contrast.test.ts` measures the text, error and accent ratios.
`Fixed` in the same file holds colors that do not follow the theme: scrims, ink on photos, red letters.

### Accent themes

Source: `src/constants/colors.ts`, the constant `ACCENT_THEMES`.
Each value holds 4.5 to 1 as text on the page, as text on a 15% wash of itself, and as a button fill.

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
| `micro` | 11 | `xl` | 20 |
| `xs` | 12 | `2xl` | 24 |
| `footnote` | 13 | `headline` | 28 |
| `sm` | 14 | `hero` | 32 |
| `subhead` | 15 | `4xl` | 36 |
| `base` | 16 | `display` | 44 |
| `body` | 17 | `5xl` | 48 |
| `lg` | 18 | `6xl` | 60 |
| `7xl` | 80 | `8xl` | 108 |

Line heights in points (`Leading`): even steps from 12 to 40, then 48, 56, 96 and 128. Leave the line height out only for a label that stays on one line.
HTML pages (the reading page, the notes page, the printed book) take their families from `WebFontStack`.
Tracking (`Tracking`): display -0.5, tight -0.3, snug -0.15, none 0, wide 0.2, wider 0.5, label 1.2, ornament 4.

| Preset | Family | Size | Line height | Tracking |
| --- | --- | --- | --- | --- |
| `wordmark` | Display | 48 | none | -0.5 |
| `displayLg` | Display | 32 | 38 | -0.15 |
| `screenTitle` | Display | 28 | 36 | none |
| `sheetTitle` | Display | 20 | 28 | none |
| `displayMd` | Display | 20 | 28 | none |
| `bodyMd` | Inter regular | 16 | 24 | none |
| `bodyRelaxed` | Inter regular | 16 | 26 | 0 |
| `uiHero` | Inter medium | 17 | 22 | 0.2 |
| `uiLg` | Inter semibold | 16 | 22 | none |
| `uiMd` | Inter medium | 14 | 20 | none |
| `uiSm` | Inter regular | 12 | 16 | none |
| `caption` | Inter regular | 11 | 16 | none |
| `sectionHeader` | Inter semibold | 20 | 24 | 0 |
| `cardMeta` | Inter regular | 12 | 18 | 0 |
| `onboardingHeadline` | Display | 28 | 36 | -0.15 |

Every other style is one `Type` preset, named by how it wraps, its face and its size. A screen never puts a face,
a size and a line height together by hand: `unfold/type-presets` rejects it, and `eslint --fix` rewrites it.

| `Type.` | Use |
| --- | --- |
| `line` | Stays on one line: labels, buttons, counts. No line height |
| `block` | Wraps, close together: titles, notes under a control. The first height in the table below |
| `read` | Wraps, with room: anything read rather than glanced at. The last height in the table |

The faces are `text`, `medium` and `strong` (Inter) and `title` (the serif), so small text over a few lines is `...Type.block.text.sm`.
Color, alignment and tracking sit beside the preset. A word that is only heavier than the words around it sets `fontFamily` alone.
Type that follows the reader's own text size is computed, not picked from the scale.

Line heights come from `LINE_HEIGHTS`. The first is for labels, buttons and titles, the last for
reading. `type-scale.test.ts` holds every screen to this table.

| Type size | Inter line height | Display line height |
| --- | --- | --- |
| `micro` | 14, 16 | none |
| `xs` | 16, 18 | none |
| `footnote` | 18, 20 | none |
| `sm` | 20, 22 | none |
| `subhead` | 22, 24 | 24 |
| `base` | 22, 24, 26 | 24 |
| `body` | 22, 28 | 24 |
| `lg` | 26, 30 | 24, 28 |
| `xl` | 24, 30 | 28 |
| `2xl` | 32 | 30 |
| `headline` | none | 36 |
| `hero` | 40 | 38 |
| `4xl` | none | 40 |
| `display` | none | 48 |
| `5xl` | none | 56 |
| `7xl` | none | 96 |
| `8xl` | none | 128 |

The rules for type:

- `sectionHeader` uses sentence case. It replaces a label with a rule above a content group.
- Every label, button and title uses sentence case ("Try again", "Select a day"). Names keep their capitals: Unfold Premium, Old Testament, Privacy Policy.
- `cardMeta` sits below the card title.
- `FontSize.micro` (11) is for badges, counts and labels inside a drawing. Anything a reader reads as words is 12 or larger.
- `onboardingHeadline` is the one scale for each onboarding question.
- Text grows with the reader's own text size, up to `TextCap.app`. `AppText`, `WritingField` and `Input` do this by themselves. Where the space is tighter, `maxFontSizeMultiplier` takes another step (`TextCap`): fixed 1, label 1.14, display 1.18, body 1.28, control 1.35, app 1.8. A page that reflows sets 0, which is no limit: the Bible and a saved journal entry do.

## Spacing

Source: `src/constants/spacing.ts`. The base is 8, with half steps.

Scale: 0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 80, 96, 128, 160, 192.
Icons (`IconSize`): xs 12, sm 14, md 16, lg 18, xl 20, 2xl 24, 3xl 28, 4xl 32, 5xl 40, 6xl 48, 7xl 64.
Press feedback (`PressOpacity`): soft 0.85 for cards, default 0.7 for everything else, none 1.

Stacking, widths and reach are named too, so two screens never disagree about them:

- Stacking (`Layer`): base 0, above 1, over 2, lifted 5, bar 10, onBar 11, rail 20, tabs 40, menu 50, float 100, toast 200, cover 1000, shield 10000.
- The widest a thing grows (`Measure`): name 76, pill 160, caption 280, note 320, action 360, panel 420, card 480, dialog 520, dock 528, page 600. Two facing pages and other measures of a whole window are in `lib/adaptive-layout.ts`.
- How far past its edges a small control answers (`Reach`): tight 6, close 8, base 10, far 12.

## Names by job

Screens ask for a value by what it is for. The size scales below and above only feed these.

| For | Use |
|---|---|
| Corners | `Corner.card`, `Corner.button`, `Corner.field`, `Corner.sheet` … (`constants/radius`) |
| A color laid over the page | `alpha(color, Tint.soft)`; `Veil` for how much a surface hides (`constants/tint`) |
| Lines, icon weight, control heights, page margin | `Stroke`, `IconWeight`, `Size`, `Page.gutter` (`constants/spacing`); in the companion chat `CHAT_GUTTER` (`lib/companion-layout`) |
| What sits on top, how wide it grows, how far a tap reaches | `Layer`, `Measure`, `Reach` (`constants/spacing`) |
| A mark or drawing held at one strength | `Tint` for a wash, `Veil` for something quieter (`constants/tint`) |
| Vibration | `Touch.tap()`, `Touch.kept()`, `Touch.lit()` … (`lib/haptics`), see Touch below |
| Coming and going | `Arrive.soft()`, `Leave.quick()` … (`lib/arrive`) |
| Timed moves, screen changes | `Move`, `ScreenChange` (`constants/animations`) |

## Touch

Source: `src/constants/touch.ts` (the numbers), `src/lib/haptics.ts` (the names). Feel them all on an iPhone at `/dev/touch-kit`.

| When | Use |
| --- | --- |
| A button, row or link answers; a choice moves on; something with weight begins | `tap`, `select`, `press` |
| A finger on the land or the water; the one big moment on a screen that has no light of its own | `soft`; `heavy` |
| A step passed while dragging; a hum under a finger that holds something with weight | `notch(share)`; `hold(share)`, always ended by `letGo`. The ways to study get both from `useSteps`, `useHold` and `useHum` |
| Anything small is safe: saved, copied, highlighted, restored. Taken off or deleted | `kept`, `gone` |
| A mark fills with light. Something opens from the finger. The chosen place is there. A day opens wide | `lit`, `opens`, `arrives`, `blooms` |
| The end of a day, in step with `DayFinish` | `sunrise(last)` |
| A series finished, Premium begun or the tour of Today seen to its end, and nothing smaller | `amen` |
| Before the microphone opens, and after it closes | `listens`, `heard` |
| A slow breath to follow | `breathIn`, `breathOut` |
| A long task is done, a limit was met, something failed | `success`, `warning`, `error` |

- Nothing is felt that the reader didn't cause or can't see. Lines that only appear, typing and scrolling are silent.
- One moment, one touch. `Button`, `Chip`, `Card`, `OptionCard`, `SegmentTabs`, `ActionRow` and a dialog's answers play their own; closing a `Sheet` from inside it isn't felt again. Where a `Button`'s action has a better one, pass it `haptic={false}`.
- A `Toggle` vibrates by itself, as every switch on the phone does, also while Vibration is off. Don't add a touch to it.
- A touch longer than a moment stops with its scene: call `still` when it is left. Leaving the app does the same.
- Readers can switch vibration off and an iPad has none, so nothing is told by touch alone.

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
| `pill` | 26 |
| `full` | 999 |

## Depth

Source: `src/constants/shadows.ts`. Each shadow is black and falls straight down.

| Tier | Offset y | Opacity | Radius | Android elevation |
| --- | --- | --- | --- | --- |
| `sm` | 2 | 0.06 | 10 | 2 |
| `md` | 2 | 0.08 | 10 | 3 |
| `lg` | 4 | 0.12 | 16 | 6 |
| `sheet` | -4 | 0.12 | 20 | 24 |

Screens never use `Shadow` directly. `elevated(tier, isDark)` gives the shadow in light mode and a thin
light edge in dark mode, where a shadow cannot be seen. The lint rule rejects the rest.

In the dark theme, a surface styled with `elevated` takes a border in place of a shadow.
The border is 1 px of warm white at alpha 0.09. The tiers `lg` and `sheet` use alpha 0.14.
The function `elevated` applies the correct treatment for the theme.
Accent glows are separate from depth: `Glow.action`, `Glow.card`, `Glow.strong` and `Glow.halo`.

### Light

Source: `src/constants/light.ts`. Pieces: `src/components/light`. Most of them together: `/dev/light-kit`.

One light runs through the app. It sits behind a page (`PageLight`), gathers where a finger lands (`TouchLight`) and rises when something is finished (`Kindled`, `RisingSun`).

Today is one scene, not a stack of cards: the day's light waits under a horizon (`DaySky`), and every finished day is a star above it. The stars of a series join into a picture from scripture (`lib/sky-figures.ts`) that is named only on the last day. The finish (`DayFinish`) opens on the same sky, on a phone at the same size, so the sun that rises there becomes the star Today keeps. It comes up over a land (`DayLand`), one of thirty-nine that each grew from a passage (`lib/day-lands.ts`), and a series shows all of them before one comes back. A land is drawn in lines that keep flowing, by one shader (`land-shaders.ts`), with stone on one isometric grid where it has any (`lib/land-stone.ts`). It never hides a star, and nothing names it. Before the reading the day's land is already there, dim, with its sun still under the horizon (`waiting`). Once the day is read, Today keeps it as the sunrise left it. Its lines flow while the sky is on the screen and rest while it is scrolled away. From the day after a series is finished, its picture stands over a land whose lines go on, another each day (`landAfter`), until the next series begins. Under the sky go one title, one quiet line and one button. Every state follows this, from an empty Today to a paused series. On Today and in the reading, words that are still on their way are drawn as `LinesToCome`. Everything else is below the fold.

Under that scene stand the boxes (`TodayBoxes`, chosen in `lib/today-boxes.ts`): what is still open, one thing to try, ways further into the reading, doors, what a reader may need, every place there is, and a verse at the foot. Their order goes with the hour, and what is in them changes with the day, from what the phone already knows, so they work offline. They never count days and never call anything late or missed. Each is a `PictureBox`, night in both themes. Its picture stands still: only the sky, the land in the box to try and the light in the last verse move, and only while they are seen (`useOnScreen`).

Every day read, in a row or not (up to 1,000), opens out from the sun as `DaysOfLight`, which carries "Your story" and the picture shared from it.

A reading is one calm page. On an iPad or an open folding phone held upright it fills the window, with the reflection after it, as on a phone. Held sideways, the reflection stands beside it like an open book. Under Aa the reader picks one page or two and the side the reading is on (`ReadingPagesControl`), once for each way of holding the device, and `resolveReadingPanes` keeps the reading, the page the reveal lands on and the page to stay with a passage or prayer to that choice. Upright, a day without questions is one page whatever was chosen. Words written beside the reading stay in view when it turns to one page, unless a reminder opened it for its act. Whichever side the reading is on, the way back stays at the window's top left.
A devotional's document turns off the text enlarging that iOS does by itself, since it skips inline blocks. On an open iPhone Duo the teaching stands 4 points larger on purpose (`widePageExtra`), and the text size control names that size.

The Journal is a page in lamplight (`src/components/journal`). It opens on one question with a caret waiting on the first rule (`OpenPage`, `RuledPage`), or on the reader's own first lines once they have written. Under it, the last seven days are lights (`WrittenWeek`): a written day is lit and opens, and a day without writing stays dark without a word about it. A card brings back an earlier page or note (`LookBackCard`), the calendar shows a month of the same lights and the pages of the day that is picked (`CalendarMonth`, `PageRow`), and older pages are quiet rows (`EntryRow`). Where `resolveAdaptivePanes` gives two pages, the title and tabs stand above both, the open page is on the first and the older pages on the second. An open note has its list beside it there (`NotesPage`): the folder or the starred notes it was opened from, or every note, with the open one lit, and a note picked from it takes the place of the open one. From the calendar the reader keeps a copy of all of it, as a PDF or a text file (`SaveCopy`, `journal-export`). While someone types, the title and tabs around the page, or a note's date line, fade (`Hush`) and return at the first pause. That is the only place words may fade below the contrast floor, since they still work when touched; under reduced motion they stay as they are. A list of pages leads with the reader's words, and the reading's title is the quiet line. In the notebook, a note goes by its title or its own first line (`noteHeading`), and its quiet line names its folder when the list holds more than one. A reader can lock it all (`JournalGate`): a cover with one button stands over the pages until the phone knows them, and again each time the app is left. While it is shut, the companion can't look in the entries, prayers or notebook either (check-ins and what it remembers from the chats stay open to it, and so do highlights and Bible notes while their look-up is on; words already in the chat still go along), and says so when asked. Sheets hide under it by themselves (`SheetFrame`, `Covered`). Inside a note, the date line also counts the words, and what the words can become is three rows of icons (`EditorFormatting`): letters, paragraphs, lists. One search looks through entries, notes and saved things at once, in place of the tabs, and `LitWords` lights the match inside the words around it.

- `LightPass` crosses something that has an edge of its own, such as a button or a card. Behind words that lie on the page itself use `LightOver`, which has none.
- `Glowing` is how strong it is, by job. Only `behindWords`, `passage` and `tab` may sit behind small words. `text` and `textMuted` keep 4.5 to 1 on them; accent words do not on paper, so keep those off a pool.
- `LightMove` is how it moves, by what happened. Pools move by opacity and transform; the gradient itself is drawn once. Only a drawn mark, such as the sun or a ring, moves its strokes.
- The lamp (`src/components/navigation/Lamp.tsx`) is how people get around; there is no tab bar. Hold it and slide, flick, or tap it and then a name. Its light follows the finger along a road and answers as the finger lands, never on a timer. While someone reads it sinks to the foot of the page and its ring fills with the reading.
- The lamp, its roads and the sign of each place are one drawing (`lamp-shader.ts`): strands under a point wide with light running along them, and every line ends by fading. A new place needs a sign made of the same strands, not a stroked icon. Its names are the display face in `accent`, and only the one the light has reached turns to `text`. While the light stays by a sign, it does one small thing of its own: the sun rises, a page turns, the companion looks up. The sign of You is rings of light round the reader's own picture, which is a view of its own over the drawing. Under Reduce Motion it only brightens.
- The lamp, and whatever else floats over a page, stands where `adaptiveFloatLane` puts it: the middle of an iPad, and the second page of an open folding phone, never its fold. With Study beside a Bible chapter, the bar that leads back stands in the middle of the chapter's half.
- The reader's picture and first name (`ProfileEntryButton`) stand at the top right of every main page and open You, which is also the lamp's sixth place. From the name You has a way back; from the lamp it is a place like the others. The name steps aside for large text and narrow windows; the picture stays.
- On a closed folding phone the lamp's places stand in the strip beside the page (`SideRailTabs`, `PlaceSigns`): the same signs and names, one under another, with no card behind them. The place the reader is in is lit, and its sign does its small thing once as the light arrives. While someone reads they fold into one small light.
- The welcome after an update (`components/whats-new`) uses the app's own parts, not pictures of them: the real lamp leads through six chapters, and each has one thing to touch. One title and one line each; what a finger finds takes the words' place for a while. One scene is drawn at a time, with the dark between them (`useVeil`), or the lamp's own cover where a place is chosen on it.
- The tour of Today (`components/tour/TodayTour.tsx`) is drawn around the lamp, not over it: one light leaves the lamp, runs round one thing at a time and goes home, where the reader takes hold of the real lamp. Its sounds (`LampSound.tour`) land with it, so they change together with `LightMove.guide` and `TOUR_LANDS`. One title and one line for each, no cards and no arrows. Something new worth showing registers itself with `useTourSpot`; four steps is the most.
- The lamp has its own soft sounds (`lamp-sounds.ts`). They follow "Sound effects" and the silent switch, and give way to anything else that uses sound.
- Every land at the end of a day has its own sound (`finish-sounds.ts`), in step with its light. It fades with a tap to the end and as the reader goes on, and never cuts there. Under Reduce Motion nothing moves, so the short cue for a finished day plays instead. A new land needs a sound made for its own moments.
- Light is never the only sign of a state, and it is hidden from VoiceOver.
- Light that never stops moving rests while its screen is not in front, in Low Power Mode and under Reduce Motion (`useLightSeen`). `Spinner` is the exception: it is the only sign of a wait, so it keeps going, and under Reduce Motion it fades without changing size.
- The gold button is a small sunrise (`FirstLight`, its shader in `first-light.ts`, its strengths in `Sunlit`): light comes from below its words in thin rings. It leans to where a finger lands, and one ring goes out as the finger lifts. `Button` draws it for `primary`; a gold button that cannot be a `Button` uses the same part. The words keep 4.5 to 1 on it in every accent.
- `Button lit` makes that light reach further around the one thing to do now. Use it at most once on a screen.
- `HourSky` sets an hour on the sun's path through a day: a sun above the line, a moon below it. Say the hour in words under it and keep a wheel beside it, because a drag moves in quarter hours. Without `onCommit` it only shows the hour that a list next to it sets, as in the first run.
- `PageLight` is the light behind a page of setup without the field: it starts low and faint and climbs with every answer. `LitProgress` carries light at the front of its line, there and in the first run.
- `How Unfold works` says what the app is on a few pages (`Tour`), drawn with the app's own light parts and no art of their own. Its star picture is one that no series draws (`TOUR_FIGURE`).
- The first run is one field (`VerseLights`): every verse of the Bible as one light, set the way a sunflower sets its seeds, so Genesis is the heart and Revelation the rim. It starts as one light, opens, and is never cut: each page only sees it from another place (`first-run-sights.ts`). A light means its verse. A finger on the field reads one out, an answer lights the verse that speaks to it (`answer-verses.ts`), and the first reading's own verse becomes the day. Say where words stand (`words`), and the lights go quiet behind them. Under a price the field stands still. At the end everything gathers into one light low on the page, where Today begins. Before a page without it, the light goes down and is not cut off (`DimsAway`).
- A verse is shared as that same one light (`HeldLight` on `pass-light`). The reader lifts it and the words go into it (`LiftedWords`), the last word first, following the finger both ways. The light rests above the words at the foot, and a passage without room gets smaller, then ends in “…”; what is sent stays whole. It is a link (`light-link.ts`): it opens the verse in the reader, or on the website for someone without the app. The verse and the first name stand after its `#`, so no server learns them: the website sees at most which book was opened. A long passage goes out as a picture.
- The first run has one sound per page, a slow pad as long as the field's move, and a small bloom when a verse lights (`first-run-sound.ts`). They play along with the reader's own music and follow "Sound effects", the silent switch and VoiceOver.
- Words that come up one after another use `LightWords`, in place of typing them out. They stand in their final lines from the first frame, and VoiceOver reads them as one text.
- The wait for the first reading goes slowly nearer to the field. When the reading is here, the light of its own verse becomes the day, over its title and passage (`DevotionalSegue`).
- A new series is made in one land with one light in it (`PathLand`, moved by `usePathLand`, laid out in `lib/path-land`), from the first question to its title. The reader carries the light to a word and the land becomes that word's: water for rest, mountains for courage, rain for grief. The light takes in what they write, walks as far as they want to go, and walks those days there and back while they are written: it says that work goes on, never how far it is. `leavePath` and `takePath` hand the land from the questions to the wait as it stands, so nothing cuts. Every page asks for its own goals (`goalsFor`), and each thing glides there and arrives at rest, however often it is sent elsewhere. Words stand where they are and light comes to them; nothing slides. Both screens are dark in every theme. Under Reduce Motion the land goes dark, changes, and comes back.
- What to read next stands behind doors in real depth (`Doors`, `/doors`): a tower with one on each side, picked by `suggestDoors` from what the phone knows, with the reason said in a line. One door faces the reader at a time and none stands beside it. They turn the tower by hand, and between two doors the words go out. Each door is built from its verse and opens the way the verse has it (`lib/doors/openings`), and behind it is the land its series is made in, so walking through needs no cut. `TowerScene` knows where everything stands, `DoorPainter` draws it, `DoorStage` keeps the clock. Colors come from the theme and times from `TowerMove`. The shapes are baked by `scripts/doors/bake.ts`, never built on a phone. A door on another page is its picture (`DOOR_PICTURES`), not a second stage.
- A scene with a sound under it uses `startSceneSound`: two loops, notes over them, and one set of rules about the silent switch, screen readers and other audio.
- A series that has just been written opens in the same land (`SeriesReady`): the sun comes up, its title stands in the sky, and the light waits at Day 1. Mountains step down for it. It says that the days draw a picture, never which one.
- A series is one drawing wherever it stands for itself (`SeriesPlate`, its lines in `lib/series-plate.ts`): an open book, one line of light rising from its fold for each day read, and the star that day became. Light goes out over the pages and one leaf is turned, the days climb with the first ones first, each star comes out as its line arrives, the stars are joined last, and then small lights keep climbing. Nothing starts or stops with a hard edge, and nothing waits. The Devotional tab, a series' page, the picture a reader shares (`SeriesShareSheet`) and the cover of the printed book (`lib/series-book.ts`) all show this same drawing. Before the last day is read it joins only the stars that are out; then the page names the picture and its passage. There are no drawn book covers anywhere.
- Every study method can be read by hand (`components/methods`, samples at `/dev/methods`): lectio divina is held, a psalm's morning is drawn over its night, a letter unfolds, a thread is pulled straight. Each has one gesture, one line that says what to do, and one drawing or field of moving lines. No page can be failed, and nothing a reader does there is scored.
- The words never depend on the gesture: `Plain page` holds all of them, and VoiceOver and very large text start there. Every quote is checked against the Bible on the phone first (`lib/method-experience`), and if one fails the reading page stays as it is. Words that are retold or imagined say so under them. The server writes this content for some days only; a day without it has no button.
- A method's screen is built from `components/methods/kit`: `useRoom` gives the picture and the words their places on any screen (over each other on a phone, side by side on a tablet on its side, clear of the last buttons from the start), `useSteps` turns one gesture into steps that also work with a tap and with VoiceOver, `Stack` sets words at one size for all of a method's pages, and `Drawing` holds the strands, glows and sparks. What a page may hold, and how long each line may be, is in `lib/method-shapes`, which the server has a copy of.
- The day ends under one sky (`NightSky`): its light goes down behind the page, and the stars turn over that place, each with the thread of its way behind it. The days read stand among them in gold and do not turn. Measure where the words stand (`stand`), and no thread runs behind them.
- The evening is that sky with the day's own things in it (`KeptEvening`, laid out and moved in `lib/evening-sky.ts`): five small lights at its foot, each with a name from the day. A finger lifts one and lets it go, it climbs to its place among the stars, and its few words of prayer come up. The fourth is a prayer of the reader's own from the last 45 days that is still open, if there is one and the journal has no lock: a Psalm answers it, the evening never sends its words to the AI, and lifting it never marks it answered. After the fifth the sky turns, the day's verse stands under it, and goodnight goes to a black page with nothing on it. It is dark in every theme and gets lower, slower and quieter as it goes; nothing in it counts, hurries or congratulates. A tap, a switch and voice control lift a light too. VoiceOver, very large text, a window under 350 points and words that don't fit have the same evening on a page that scrolls. Music that is on under the sky plays for 15 more minutes and ends without a chime, and its player and a minimized note fade at goodnight, where they stand, so nothing moves. Its own sound plays only while its page is in front, though goodnight is heard to its end. No welcome back plays right after goodnight.
- The evening always has words. They are written when it is opened, and the page says so while they are. Without a signal, or after 14 seconds, it takes the ones already written that day, or else five from the Psalms (`lib/evening-words.ts`). They don't change while someone is in it.
- `Your library` is a sky (`LibrarySky`): every series as the picture its days drew, high and low along one river of light that moves with the finger, the one being read first. Under it the same series stand in a plain list with their options. It counts the pictures and never shows or names one that is still to come.
- The church year is a circle (`YearCircle`, the page `/year`): 365 lines of light, one for each day, taller where the days are higher, with today at the top and a light at the end of each great day. A thumb turns it and any day opens. From near it is a horizon with one day on it. It is computed on the phone from the date alone (`lib/church-year`), for the Western Easter or the Orthodox one, and every day has a verse from `year-verses.json`. A reader keeps every season, only Christmas and Easter, or none, and then Today says nothing about it. It names the days and never tells anyone how to keep them, counts nothing and misses nothing.
- Prayers are a wall of lamps (`PrayersPage`, the page `prayers` in the Journal): each prayer is an oil lamp in a niche, and once it is answered the lamp is a window onto a morning, in the same place for as long as the page is open. The wall is one drawing (`PrayerWallLight`, `prayer-wall-shader.ts`); its places come from `lib/prayer-wall.ts`, so the light, the words and the touches never come apart. On the way to a lamp the names go with their niches (`prayer-wall-view.ts`), and they, the rows below and the page's title have left by `GIVES_WAY`, before the prayer's own words come. On an iPad it weighs twenty-four lamps for each point, more than the sixteen a field should keep to, because every row in view is lit; a phone has fifteen. Words that come up under a lamp wait `Lamps.words` for the wall to go by (`Lamps.passes` where that lamp comes up from below them), longer than other entrances may; from one lamp to the next they don't wait. Coming close to one lamp, answering it and writing a new one all happen in that drawing, never on another page. A lamp burns brighter for the rest of the day once it has been prayed for, and a lamp that hasn't is never dimmed, counted or remarked on. Answering has a button of its own: holding the lamp is only for praying. `PrayerMark` is the same lamp, small and still, beside a prayer among other words. On a closed iPhone Duo the wall stands beside the strip with the menu, and its light goes out before it.
- The wall has its own sounds (`prayer-sounds.ts`), which begin with the first lamp that is touched. Its times are `Lamps` in `constants/light.ts`, and a change there is a change to the sound that was made for it.
- There are 243 pictures. The first 15 are for series begun before 26 December 2026 (`GREW`), so a sky that is already being drawn never changes. The others are strokes in `lib/sky-drawings.ts`, each from a verse that names the thing. Another one goes at the end, and only with a new date like `GREW`, because a series finds its picture by the length of the list. A new drawing keeps its outer stars above 60 of 70, where no land reaches them.
- A star can be asked which day it is (`StarTouch`): on Today and on a finished series' page. The sky steps back, one light goes to the star and along the lines that hold it, and the day is said beside it, on the side where those lines are not if both have room. A finger that stays down goes from star to star. A star that is not out says nothing, and until a picture is whole its own lines are never lit. With a screen reader on, the list of days does this instead.
- What a reader has with a verse stands beside it, and says nothing until it is wanted (`lib/verse-story`, `useReaderStory`). In the Bible's margin `MarginThread` is a thin light as tall as the passage of today's reading, and one ember where an older one begins. A chosen verse says the rest in one line in its tray (`StoryLine`), which opens everything there is (`VerseStorySheet`). A verse without a story has no line. A locked journal keeps the reader's words out of all of it.
- The lamp leads on: while a page is in front it can put one short line over the name of the place the light has reached, such as `Ask about this` (`useLeadsFrom` in `lib/lamp-leads`). Going there then takes the page's passage along. Three or four words, only where a place truly leads on from this page, and never more than the one line.
- A passage opens where it stands (`PassageUnfolds`): its words keep their place on the page, the rest of the chapter comes up around them, and closing it goes back the same way. What opens a page of its own leaves a way back (`WayBack`).

### Moving lines

Lines that never stop flowing, over the land of a finished day (`DayLand`) and in the six ways a new one opens (`RevealScene`, which draws whatever `reveal-touch.ts` says a finger has done; the title and the page come up inside it from pictures of the real views). For the next screen that wants them, such as a way to study, `LightField` draws a shader over an area, `useFlow` is its clock, and `light-lines.ts` has the hand they share (`LINE_KIT`, `FIELD_KIT`, `lineEffect`).

The four welcomes after days away (`components/welcome`) are drawn the same way: the sky, the road, the wick and the field. `welcome-touch.ts` says what a hand has done, `useWelcomeScene` runs it, and each scene ends on Today's own horizon with every star in its place, so the page never has to cut. `lib/welcome-back.ts` picks one by how long it was, and none comes back until all four have been seen. The longer someone was away, the more there is to see. Words here say what is still there. They never say "missed", never count the days away and never mention a streak that ended.

A state that is changed in place has to be changed inside `state.modify(…)`. React Compiler drops a value that a worklet only touches, and then nothing that draws it hears of the change.

How they move:

- Everything stands in its place from the first frame, and light comes into it (`reached`). Nothing slides in from a side, grows out of the ground, bursts, falls or springs past its end. The one exception is what a passage itself tells: a seed that grows, a cloud that gets larger, a stone rolled from a door. It happens once, over two seconds or more, and starts and ends at rest.
- A thing that has a body is not only its outline. Leaves, fruit, stone, cloth and clouds have a side to the sun and a side in shade, and cover what stands behind them. `leaf`, `blade` and `round_` in `lands/land-kit.ts` do this the same way everywhere.
- Whatever does travel, such as the sun, leaves and arrives at rest (`calmly`). It goes straight there, once, over two seconds or more.
- Two things that take each other's place cross over slowly. Neither is ever gone between two frames.
- A tap that skips brings the end up in place. It never plays the scene faster.
- A finger is answered at once, and what it moved comes back to rest by itself, without ringing on. `useRipples` listens and `TOUCH_KIT` draws it: one soft ring of light, going out. It never takes a tap that finishes, saves, skips or scrolls, and under Reduce Motion the light only comes up under the finger and goes.
- Under Reduce Motion the lines hold still where they look best (`Flow.still`) and the light is already there.

A scene that opens once and then only moves takes both its clocks from `useOpening`, so one of them runs at a time and nothing is drawn more than sixty times a second.

Where they fit: an ending, a wait, a way to study, a page with one thing on it. Where stillness is better: Scripture and a reading being read, a page someone is writing on, a list, settings, prices, and anything over a picture that already moves. One field to a screen.

The thread through the chats (`ChatThread`) keeps that rule: light comes down it once as the page opens, and then it holds still. Each chat is a light on it, the open one has a ring, and a new chat is the small sun they all hang from. It lies in the scrolled page in pieces, so here one field is the few small canvases near the page. They are drawn again only while the light comes in, a finger presses, or rows glide to new places. `lib/chat-thread.ts` places the lights and the rows.

The days of a series are the one list that moves (`DayRoad`): the road is what the list says, how far a reader has come and what is ahead, and nobody reads it for long. It keeps to the left of the words and never runs behind them. It lies in the scrolled page itself, cut into pieces, so it can't lag behind the titles, and only the pieces near the screen are drawn. `lib/day-road.ts` places the lights, the road and the words.

The music player (`MusicLine`) is where a song is shown and moved through: seven strings with the shape of the song itself, measured from its file (`lib/ambient-loudness`), close where it is quiet and open where it is loud. What has been heard is lit, the light at its front lifts them as loud as the music is there, and a finger takes the light along. Another song's strings are not put in place of these: these turn into them. It has a clock of its own, because it moves only while music plays. A field that lies on a sheet and not on the page is told so with `ground`.

What they cost: a field is one pass over its area, at most sixty times a second. Leave the pixels a shape has nothing for at once, keep loops under sixteen, and never build a path anew for each frame. A field stops when its screen is not in front, in Low Power Mode, and after `Flow.lasts`.

Guided meditation (`src/app/meditate.tsx`) is the one page of many small fields: ten skies for how someone feels, and nine doors out of the Bible for everything else. They share two canvases and one clock, together cover less than a page, are drawn every other frame, and rest after `Flow.lasts`. What is touched spreads over the whole page from the finger, a door is walked through, and the page then has one scene. The sky clears as the meditation goes on, the lines thin out behind words, and the controls go out when nobody touches them. It goes on for as long as the session plays, and breathes with the words that lead a breath, which the hand feels turn. `scenes/` holds the drawings. Three of them loop more often than sixteen times, and leave a turn at once where it has nothing to draw. A variable in them is never called `gl`, a name OpenGL keeps for itself. `SceneMove` has the pace. A window wider than tall has the scene on one side and the words on the other. A taller one keeps one lane down its middle.

A reading that is heard (`src/app/listen.tsx`) can be followed in four ways, and `WAYS` in `lib/listening/choices.ts` lists them. Sky of sentences opens first: each sentence is a star, and a finger on one hears it again. Lit words is the page itself, where each word comes up into the light as it is said and the page goes along. In Voice and land the hills are as high as the voice is loud, and the sun comes up with the reading. Bedside flame grows small and goes out with the last word. One field is drawn at a time, and `moment.ts` tells all of them where the voice is, eased, so nothing jumps when a reader goes to another sentence. The lamp in the middle carries the voice: its ring fills, a touch stops it, and away from this page the lamp of the app fills in its place (`lampHeard`) with `ListeningBar` over it. Words that are still to come keep their contrast of 4.5 to 1. The field goes on for as long as the voice does. Under Reduce Motion and in Low Power Mode nothing in it moves, and it is drawn again about ten times a second as the light comes along. The hills loop up to 26 times, and leave a turn at once where they have nothing to draw. The page opens only in test builds until a voice is chosen (`isListeningOpen`).

A beginning (`Unfolding`): strands stand folded over one light and open to both sides, like the pages of a book. It is for the end of the first reading and for nothing a reader sees every day. Its light stands on the page's one button, or on its sun, and `words` is where the words are, so no strand runs behind them. A page with a price on it has the still light of `PageLight` and no field.

The breath guide (`BreathRing`) is a ring of nine strands to breathe with. They lie together when a breath is out, and part and fill with light as it comes in. The light is drawn in from around them and goes out again the same way. The words in the middle change at the turn of a breath, while they are out of sight, and a soft touch marks each turn for eyes that are shut. It goes on for as long as someone breathes with it, in Low Power Mode too, because they are following it.

## Motion

Source: `src/constants/animations.ts`.

| Token | Values (ms) | Use |
| --- | --- | --- |
| `Duration` | instant 100, fast 150, normal 250, slow 340 | Product UI |
| `Narrative` | settle 420, reveal 600, linger 800, sweep 1200, hold 1800, epilogue 2500, trace 6000 | Onboarding, reveals, celebrations |
| `Hold` | pause 2600, notice 2500, undo 5000 | How long something stays before it leaves by itself |
| `Loop` | pulse 600, breath 1200, drift 1800, float 2800, tide 4000, orbit 3000 | One half-cycle of a repeating loop |
| `beat(n)` | n x 200 | Entrance choreography |
| `Delay` | xs 40, sm 80, md 120 | Short cascades, and the gap between list items |
| `stagger(i, step)` | i x step, up to 6 items | List items that enter one after another |

| Curve | Use |
| --- | --- |
| `Ease.out` | Anything that enters, leaves or answers a touch |
| `Ease.sheet` | Bottom sheets sliding in |
| `easeAway(start)` | Bottom sheets going down: gently after a tap, at the finger's speed after a flick |
| `Ease.loop` | Repeating motion: pulses, shimmers, waveforms |
| `Ease.drift` | Particles, sparks and rings that coast to a stop |

Every timed animation names its curve; the library's own is never used. `easeLayout()` is the one exception: the system draws those layout changes, on its ease-out.
Nothing with words in it is faded to say it can't be used: the words turn `textMuted`. `DISABLED_OPACITY` is for swatches and icons.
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
| `Button` | Filled actions. Sizes `hero`, `lg`, `md`, `sm`; `shape="pill"` for bars and voice controls. Until it can be used it is gray with readable words, never faded. Four stay their own: the paywall's lit action, `RecoveryButton` (it works when the theme can't load), the answer that could not be saved in `CheckInSheet` (its width holds while the label changes) and round icon buttons |
| `Button variant="soft"` | The quiet main action on a page that is mostly words, such as Today: accent at 0.10 with a thin accent border, a pill by default. In a row, give it `flexBasis: '100%'`; `fullWidth` only stretches it inside a column |
| `Button variant="ghost"` | A second way forward, in the accent. Add `quiet` for a way out or back, such as Skip, Not now or reading a day again: it turns gray, so it never competes with the main action |
| `Button variant="destructive"` | Filled to confirm a deletion. `destructiveStyle="outline"` for Delete beside other actions |
| `ScreenHeader` | Back button on a screen opened from another one (left out on a page whose facing page has it), with a serif title, or its own content such as a search field, or neither when the page carries its title |
| `Chip` | Filters, suggestions, references, and `variant="answer"` for the welcome questions. `size="touch"` is 44 points tall. `count` shows a trailing number |
| `SegmentTabs` | The parts of one page, such as Journal and Notebook. A line slides under the selected one. |
| `SegmentButton` | One of a few settings side by side, such as line height or translation |
| `PictureBox` | A way into something, as a picture of the night with a title and a line at its foot: the boxes on Today. Dark in both themes. `along` draws how far something is as a thread of light, never a number. The pictures are in `assets/today`, drawn from the lands |
| `OptionCard` | One choice in a list where one is picked: the first questions, writing style, the companion's manner |
| `EmptyState` | Every empty list, failed load and missing page: icon, title, message, at most one filled button. `compact` in sheets. `MissingContent` centers it on a page |
| `Input` | Boxed text fields and search bars |
| `WritingField` | Writing that is the page: the journal, a note, an answer, a message. No box of its own; it owns the ink, placeholder, caret and keyboard |
| `Toggle` | A setting that is on or off |
| `Slider` | A value set by dragging, such as volume, brightness or the place in a song |
| `Spinner` | Something short is on its way: `EmberDots`, small and in the accent |
| `TapAway` | The space around a sheet or menu, which closes it |
| `Sheet` | A bottom sheet with standard layout. The default |
| `ActionSheet` | What can be done with one thing, such as a series in the library: a title and `ActionRow`s. A choice runs once the sheet is gone, so what it opens is not lost. `useChoiceAfterClose` gives that to a sheet with its own layout |
| `ActionRow` | One choice in a sheet: an icon, a title and a word on what it does. `actionRowStyles` for a sheet that sets its rows in its own list |
| `SheetFrame` | The parts every bottom sheet shares: backdrop, tap away, keyboard, width, edges, shadow and the way out for VoiceOver. Use it with `useSheetMotion` when a sheet needs its own header or body height. The slide begins only once the modal is on screen (`onShow`) and the sheet has its height, so nobody sees it start halfway; a sheet with its own `Modal` passes both on. Four draw their own: `CheckInSheet` (a fixed height), the two voice sheets (they wait for a recording to stop) and the Music sheet (it also opens inside another sheet) |
| `useSheetMotion`, `useSheetDrag` | Slide, drag and reduced motion for a sheet that uses `SheetFrame`. `verticalOnly` for a drag region beside buttons |
| `sheet-motion.ts` | The distances, speeds and curves of every bottom sheet, and `shouldDismissSheet`: a flick down or a long drag closes, a flick up keeps it open |
| `swipe-motion.ts` | How a card that swipes away, or a row that slides over its actions, settles. A flick decides by its direction, then the distance |
| `getSettingsCardStyle` | The card behind grouped rows on You and Settings (`src/components/settings`). Its icons are neutral; the accent stays for actions, for the bare icons of the short `inline` list on You, and for the row whose page is open beside it |
| `SettingsRow` | One row of that card: an icon, what it opens, and what is chosen now. `busy` while it works, `destructive` for what takes something away for good, `chosen` while its page is the one open beside it, `inline` to keep it to one line with the choice at its end |
| `SettingsGroupPage` | One group of settings as a page. Where `resolveAdaptivePanes` gives two pages, You and Settings keep the list (`SettingsDoors` with `beside`) on the first and this on the second, and `useOpenSettingsGroup` keeps the open group in the route |
| `FacingPanes` | Two pages that meet on the middle of the window, where a folding phone bends. Pages that open, close or trade sides are never started over |
| `PictureChoice` | A setting drawn as what it gives, with its name under it, side by side in `PictureChoices`: the themes and a reading's pages |
| `MarginsControl` | Narrow, Medium or Wide space beside the words. The Bible and devotionals share it and each keep their own choice (`lib/reading-margins`) |
| `ReadingPagesControl` | One page or two, and which side the reading is on, each drawn as a small window. It shows only where there is room for two |
| `SettingsToggleRow` | The same row with a switch at its end, for something that is on or off |
| `PressScale` | A touchable that gives under the finger, for buttons, icons and cards. `Button`, `Chip` and `OptionCard` use it. So do the names on the lamp's roads |
| `PressFade` | A touchable that only fades, for full-width rows, `SegmentTabs` and the number grids: a wide row that shrinks pulls away from its edges |
| `GesturePressFade` | `PressFade` on You, in Settings and on the Premium pages, where the gesture library has to own the press or it is lost |
| `OptionRow` | One choice in a list inside a card or sheet, such as a timer length: accent words and a check. `OptionCard` is for a question that fills the page |
| `FloatingSurface` | The one surface for everything that floats over a page: raised background, thin border, soft shadow and a line of light along its top edge. `shape` is `bar`, `menu` or `dialog`. `Toast`, `FloatingBar`, `Menu` and the dialog use it, and so do the music player and the lamp's menu on iPad |
| `Toast` | A short word on what just happened. With an `action`, such as Undo, a line shows the time left; a screen reader hears it. `raised` puts it above another one that is still up |
| `TopFade` | The soft edge under the clock on a page that scrolls beneath it. A drawing at the top of a page would otherwise be cut in a straight line. At rest there is none of it |
| `FloatingBar` | Something that stays until it is closed, such as the way back to a verse. The music player keeps its own insides on the same surface |
| `Tip` | A pointer at one thing on the page. The tour of Today has its own light instead. Card and pointer are one drawn outline, so it takes the surface's colors and shadow and not the part itself |
| `LitWords` | The words of a search result with what was typed lit, inside a `Text` that sets the type |
| `Menu` | A short list of `items` beside the button that opened it |
| `showDialog` | Asks or tells in the middle of the page. It takes the arguments of React Native's `Alert.alert`, and `DialogHost` draws it: the way forward first, the way out last. From `src/lib/dialog.ts` |
| `CloseButton` | Every X that closes something. `on` is `page`, `sheet` or `card`. The X in a voice recording bar throws a recording away, so it stays with the record controls |
| `useFloatingPlace` | Where a floating part sits: above the lamp, a note set aside and the player, clear of the edges (`src/hooks`). Something new that stays at the foot of the page says so with `useStandsAtFoot`. All of them together: `/dev/floating-kit` |
| `VoiceSheetParts` | Header, microphone, recording, playback and error parts of the voice sheets (`src/components/voice`) |

`Input` takes `invalid` for a field that failed.
Under a trackpad or mouse, what can be pressed lights up in its own shape, and the lamp warms. `PressScale`, `PressFade`, `GesturePressFade`, `OptionRow` and `SegmentTabs` do it by themselves; a new touchable part takes `pointerStyle` (`utils/pointer.ts`). A `PressFade` that fills a page or the space around a sheet takes `surface`, so nothing lights.
Onboarding is dark in both themes. `AlwaysDarkTheme` in `src/lib/theme.tsx` gives the shared components inside it dark colors, and `FixedTheme` gives them either theme.

## Enforcement

- `unfold/design-tokens` in `eslint-rules` rejects typed-in colors, fonts, sizes, spacing, radii, shadows, durations, delays, easing curves, icon sizes, press fades, stacking order, widest widths, tap reach, row heights, limits on text size, hairlines and fixed opacities. A color counts anywhere: under any key, in a gradient, or in CSS text.
  It also rejects `className`. `eslint.config.js` lists the exempt files with a reason for each.
- `unfold/type-presets` rejects a face, size or line height set outside a preset. `eslint --fix` rewrites it, except where a style picks its size as it runs, names no face, or has a comment or a spread in the middle.
- `unfold/shared-parts` rejects React Native's own text, fields, touchables, switch, modal and blur outside `components/ui`, and its spinner everywhere. `eslint.config.js` lists the files that need one, with a reason for each. It also keeps the icon libraries to `components/icons.ts` and the slider library to `Slider`, and it rejects the phone's own alert, a lone X to press, and a toast's layer or corner outside `components/ui`.
- `design-exceptions.test.ts` holds every comment that turns one of these rules off and every setting of them, and every skipped file, in `eslint.config.js`. A new one fails until the list changes in the same pull request, where a reviewer sees it.
- `bun run check:design` runs all of this. It runs before a push (`.githooks/pre-push`). GitHub runs the same rules beside the tests, and its `verify` check, which main requires, passes only when all of them did. `.githooks/pre-commit` lints what each commit holds under `src`. `bun install` turns the hooks on and leaves a computer's own hooks alone.
- `accent-contrast.test.ts` holds every accent and text color to 4.5 to 1, in the app and in the widgets, and rejects words that are faded below it.
- `design-doc.test.ts` holds the tables in this file to the code.
- After changing a color, run `bun run sync:tokens`. The widgets, the notes editor, the launch screen and this file cannot import `colors.ts`, so it writes their copies. `design-token-mirrors.test.ts` fails while one is behind. Words in a widget are `text`, `textMuted` or the accent, as in the app.

## Not defined

- No warning color.
- No ordered shade ramp for a color. The text tiers are alpha steps of one base color.
- No token for the width or height of a picture or a drawing. Those are facts about that one thing.
