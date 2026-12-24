# Daybreak prototype

One stretch of the new design as real app code: opening the app, Today, the psalm, the reading, the question, the prayer, Amen and back. Sample data only. It has no sign-in, purchases, server or storage. This branch never merges.

- `src/motion.ts`: every time and curve.
- `src/sky/shader.ts` is made from the design page's sky: `node scripts/sync-sky.mjs path/to/sky.js`.
- `src/layout.ts`: phone, closed Duo and open Duo, chosen by window shape and safe areas. The page of words stays mounted through a fold.
- `src/hinge.ts`: the hinge angle moves light only, never layout.
- Hold the greeting on Today to see the first morning. On the web, add `#first`.
- Hold the empty sky under the greeting to see frames a second.
- `#studio` on the web, or hold the empty sky and press "Try versions": three working versions of the button, keeping a verse and writing, each with a grade.
- `DESIGN.md`: the design system. `npm run check` keeps to it.

In a browser: `npx expo start --web`, with `?right=84` at 466 x 678 or 951 x 669 for the Duo, and `setHinge(90)` in the console.
- `modules/swell`: a small native module for vibration that swells with the light. `src/feel.ts` holds every one of them. Only a real iPhone can show it.
- Pull Today down: the sun comes with your hand.
- `src/type.ts`: every typeface, with the numbers that go with it. No screen names a font.
- What the reader writes comes back above the prayer, and the last verse they kept comes back at the finish and on Today.
