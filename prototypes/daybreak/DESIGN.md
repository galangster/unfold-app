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
| `Paper`, `Fade`, `Told`, `Sun` | A page that changes from night to morning, words that wait for it, and the sun that comes up it | Today and the prayer, which have no paper |
| `Spark` | The light that leaves a kept verse for the sun | Any other reward |
| `Page`, `Under`, `Size` | A sheet: the page lifts and shows what lies under it | A panel that slides over the page |
| `Week` | The days of a series, on the sun's path | Counting streaks |

## Rules for light

1. One gold button on a screen. It is the next step.
2. A lamp means done: a finished day, or a kept verse. Nothing else gets one. A day to come is a rim with no light in it.
3. A glow is brightest where the finger is or where the sun is, and it fades by itself.
4. Night falls and morning comes only where the reading says so. The reader's own hour sets the sky on Today and through the psalm. After the story's morning the day moves on to that hour again as the question comes, so the prayer is prayed under the reader's own sky, with a little of the morning still in it. In the dark theme nearly all of the morning stays until Amen, or night would seem to come straight back.
5. With reduced motion everything still changes, in a short fade. Nothing travels.

## The sun is one character

The reader sees one sun all day. Where two are drawn, the page's and the sky's, or the sky's and the lamp's, the one becomes the other in the same place, at the same size.

1. It starts the day white, at today's place in the week.
2. When the reader keeps a verse, a spark leaves the verse and the sun turns gold as it lands. Let the verse go, and the sun is white again. This is the app's signature moment, so nothing competes with it. On the open Duo the kept words also come to the left page, quietly.
3. It stays gold through the reading, the question and the prayer.
4. At Amen it goes into today's lamp at its own size, and the lamp draws in around it.
5. Today's lamp stays the largest light in the week, with some of the sun still about it.
6. Then a little of its light goes on along the path, and warms tomorrow's rim. The day ends looking forward, and the way back comes with it.

## The sunrise

Night turns to morning once, in the middle of the reading, on all three screens and in both themes.

- One soft edge comes up the whole page, through plum and rose (`SUNRISE`), and the sun comes with it: just behind it on a phone, just ahead of it on the Duo (`NIGHT.ride`). On the open Duo the night's paper goes back into the stars first (`NIGHT.lifts`), so the sky's own dawn crosses both pages as one.
- The words already read never leave. They turn from the night's ink to the morning's, line by line, as the light reaches them (`TURNS`). On the open Duo they lie on the sky itself, so they turn sooner, before the middle of the light's edge reaches them. A verse's place in the book is in the same ink as the verse until the morning, so no line is harder to read than another as it turns.
- On a phone the sun climbs in an arc, up the clear margin beside the words, and comes to rest at the right of the sky above them. As it rises it is seen all the way and never meets a word. Lines that had gone under the paper's top stay gone, however thin the paper is for a moment.
- The promise comes only when the light is up. It is the first thing to read in the new day.
- With a screen reader every word stays within reach throughout. With reduced motion they change their ink all at once.

## The hours

The sky has four: dawn, noon, dusk and the deep of the night (21:00 to 4:00), which is moonlit and not gold. From 19:00 the ink is light because the sky is dark, unless the reader has picked a theme.
- The morning in the reading is the story's own, at any hour (`morn`). As the question comes, it gives way to the reader's hour in the light theme, all but a little. In the dark theme nearly all of it stays (`NIGHT.keeps`) until Amen, and its light comes up the page from below (`WARMTH`).

## The week has one place

Its path stands at the same height on Today and on the finish (`PATH.top`), so the lamp that was lit is still there when the reader comes back. Only when a tall title or a long verse needs the room does the whole path move up, all of it together.

Once the day is finished, Today looks ahead: its title is smaller (`SIZE.title.finished`), tomorrow's title stands under it (`DAY.tomorrow`), and the button is the quiet one, to read again.

## Three screens, one page

| Screen | The page | The sky |
|---|---|---|
| Phone | Paper across the whole screen | A band above it, where the sun is |
| Closed Duo | Paper that thins into the sky at its side | A strip beside it. The sun goes down it as the reader reads |
| Open Duo | No paper: the sky itself lights up behind the words (`leaf`) | The whole left page. Below it stands the verse the reader kept, or a line already read |

The words, their order and the reader's place are the same on all three. Only the measures in `PAGE` differ.

On the open Duo the right page holds what to read or do, and is empty only while the line of the night is told. The left page holds the sky, and at most one thing to read: the psalm's title as it opens, the line of the night as it is told, then words the reader has kept or read.

A question is asked before its answer has a place: the words arrive, then the field and its button (`ASK`).

## What only a phone shows

A browser forgives these. An iPhone doesn't, so they are handled once, in the part:

- Letters taller than their line are cut off. `face('title')` leaves room above, and `Words` leaves room all around for its light. A style that sets its own `paddingTop` or `marginTop` after `face('title')` takes that room away.
- Frames can be slow. Anything that moves the page by itself ends with one exact step to where it was going.

## Adding something

Look for a part first. If a value is missing, add it to its file with a line that says what it is for, and use it from there. If a control is missing, build it in `src/parts` and add it to the table above.
