# Daybreak's design system

One idea holds it together: **light is the only decoration.** The sun shows where the reader is, a lamp stays where something is done, and a glow answers a finger. Everything else is words and space.

Nothing is typed by hand on a screen. `npm run check` fails on a colour, glow, size, space, corner, time or bare control that isn't from here, and says what to use. It reads the code and not the screen: widths, heights, and numbers worked out in a sum are left to the eye.

## Where values live

| What | File | Use |
|---|---|---|
| Colours, light, shades | `src/theme.ts` | `theme.ink`, `GLOW.lamp`, `lightOf(theme, 0.5)` |
| Typefaces, sizes, line heights | `src/type.ts` | `face('title', SIZE.title.heading, LEADING.verse)` |
| Space, corners, touch heights | `src/space.ts` | `SPACE[4]` is 16, `RADIUS.full`, `TOUCH.button` |
| Times, curves, springs | `src/motion.ts` | `FADE.short`, `OUT`, and a group for each moment |
| Measures for each screen | `src/layout.ts` | `PAGE.phone`, `PAGE.duo`, the sun's path |
| What the hand feels | `src/feel.ts` | `feel.land()` |
| Words on screen | `src/content.ts` | `DAY.amen` |

## Parts

| Part | For | Not for |
|---|---|---|
| `Button gold` | The one next step on a screen | A second choice |
| `Button pill` | A second choice, or the way back | The main step |
| `Button` | A quiet way past, such as Skip | Anything the day depends on |
| `Glass` | A round tool that floats over the page | Going forward |
| `Field` | Writing | A box with a border |
| `Verse` | Scripture that can be kept | The reading's own paragraphs |
| `Words` | Large words that light up, nearest the sun first | Paragraphs |
| `Paper`, `Fade`, `Told` | A page that changes from night to morning, and words that wait for it | Today and the prayer, which have no paper |
| `Spark` | The light that leaves a kept verse for the sun | Any other reward |
| `Page`, `Under`, `Size` | A sheet: the page lifts and shows what lies under it | A panel that slides over the page |
| `Week` | The days of a series, on the sun's path | Counting streaks |

## Rules for light

1. One gold thing on a screen. It is the next step.
2. A lamp means done: a finished day, or a kept verse. Nothing else gets one.
3. A glow is brightest where the finger is or where the sun is, and it fades by itself.
4. Night falls and morning comes only where the reading says so. The reader's own hour sets the sky on Today.
5. Morning comes up the page from the bottom, through plum and rose (`SUNRISE`). Each line's ink turns as the light reaches it, never all at once.
6. The sun ends the day by going into that day's lamp. It has to be seen getting there.
7. With reduced motion everything still changes, in a short fade. Nothing travels.

## Three screens, one page

| Screen | The page | The sky |
|---|---|---|
| Phone | Paper across the whole screen | A band above it, where the sun is |
| Closed Duo | Paper that thins into the sky at its side | A strip beside it. The sun goes down it as the reader reads |
| Open Duo | No paper: the sky itself lights up behind the words (`leaf`) | The whole left page. Below it stands the verse the reader kept, or a line already read |

The words, their order and the reader's place are the same on all three. Only the measures in `PAGE` differ.

## What only a phone shows

A browser forgives these. An iPhone doesn't, so they are handled once, in the part:

- Letters taller than their line are cut off. `face('title')` leaves room above, and `Words` leaves room all around for its light. A style that sets its own `paddingTop` or `marginTop` after `face('title')` takes that room away.
- Frames can be slow. Anything that moves the page by itself ends with one exact step to where it was going.

## Adding something

Look for a part first. If a value is missing, add it to its file with a line that says what it is for, and use it from there. If a control is missing, build it in `src/parts` and add it to the table above.
