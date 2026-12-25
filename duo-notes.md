# iPhone Duo redesign notes
Journey: Today → day menu → devotional reading → reflection; series book; evening wind-down; Ask
Stack: Expo 57, React Native 0.86, JS tab bar and headers; iOS 16.4 target; EAS default image for Expo 57 uses the iOS 26 SDK, so eas.json names the Xcode 27.1 image
Stage: 5  Next: build with the Xcode 27.1 RC image, then run the Stage 5 checks in the Device Hub iPhone Duo simulator

## Findings
- Build: an iOS 26 SDK build shows Unfold as a narrow column on the open Duo; the 27.1 SDK fills both displays, and no Info.plist key changes that — Done: every store profile names the Xcode 27.1 image, and the IPA check fails an older SDK (2026-12-23) [T461]
- Bars: the tab bar and every header are JavaScript views, so none can go vertical — Decision: keep them now; native tabs and stack headers are engineer work [T462]
- Front-screen side strip: held only the clock and status, while the header and tab bar took 150pt from a 678pt window — Done: Unfold draws its own rail there (2026-12-23)
- Layout source: live window size and safe areas, no idiom, orientation or UIScreen checks — Ready [T461, HIG]
- Resizability: views that read the window once at module scope now read it live — Done [T461]
- Outer display: the journal button, note dock, audio pill and ambient controls now clear both side insets — Done [HIG, T461]
- Inner display: facing pages replace one column stretched across 951pt — Done [HIG, T466]
- Fold: Today, You, the series book, the wind-down, Ask and the reader meet on the midline gutter — Done [HIG, T463]
- Tab bar, JS sheets and reader toasts still center across the midline — Decision: flat-state layout until the fold reaches JavaScript [T463]
- Arrangements, reserved regions, hinge: iOS 27.1 native APIs with no React Native bridge — Decision: 40pt gutter on the window midline [T463]
- N/A: camera, multiwindow (single scene), games

## Decisions
- Open display: facing pages in the reader, open-book series spread, two pages for Today, You and the wind-down, docked Ask history that can hide: chosen (agent, 2026-09-30) — extends the facing-page direction accepted 2026-09-14
- Tall regular window (Duo upright, iPad portrait): reading above, reflection below; the reading steps aside while typing: chosen (agent, 2026-09-30). No longer the default since 2026-12-25, see below
- Today pages: equal, not 1.35:1: chosen (Nick, 2026-09-30, Fable audit) — keeps the devotional card off the fold
- Stay with this prayer and Stay with this passage: every width: chosen (Nick, 2026-09-30, Fable audit) — closing the device must not remove them
- Reflection desk on iPad portrait too: chosen (Nick, 2026-09-30, Fable audit) — size classes cannot tell an upright Duo from an iPad
- Every reading pairs on an open display; a day without questions gets a quiet facing page: chosen (Nick, 2026-09-30) — the header stays off the fold
- Held upright, a reading is one calm page on a Duo and an iPad; sideways it stays two; under Aa the reader picks one page or two and the reading's side, for each hold: asked for by Nick, 2026-12-25. This replaces the stacked default of the two lines on tall windows above
- Hinge: no hinge action completes a day or finishes a prayer; a wind-down dimmer stays an opt-in idea for a native hinge bridge (Nick, 2026-09-30)
- Front-screen rail: tabs with names in the side strip, folding into one Menu button while reading, with the reading tools above it (coordinator, 2026-12-23, under Nick's overnight go-ahead)
- The rail is Unfold's own view, not Apple's native bar: native tabs would change the tab bar on every device and drop the companion's name, the first-run tour and the hidden You tab. Reopen with Expo SDK 58
- The rail folds by route (`foldsSideRail`): reading, Bible chapter, journal, note and wind-down. Pages without their own layout cap at `PAGE_FRAME` on the open display (2026-12-23)
- Rail geometry (`src/lib/side-rail.ts`) comes from captures of a real Duo: 466 x 678pt, right inset 84, status content down to about y=157
- Outer landscape and tent stance: not now (agent, 2026-09-30) — needs landscape on every iPhone

## Done / verified
- apple-hig 2026-09-27 and /duo installed; /duo ran — verified
- Typecheck, lint, Jest 522 suites and 4,665 tests — run: pass
- iPad mini simulator (iOS 27.0) as the open-display stand-in, landscape and portrait, fictional fixtures, backend blocked — run: Today, book, reader, writing desk, Stay, Ask, wind-down
- iPhone 17 simulator — run: Today, book and reader unchanged
- Device Hub iPhone Duo simulator, fold, Split View, PiP, Reduce Transparency, RTL — not run: needs Xcode 27.1
- Physical iPhone Duo — not run
- Known limit: a failed reflection save shows as saved after a fold remounts the journal, as a day change already does — engineer follow-up
- Follow-ups: failed save kept through a fold; shared history search; reading pinned beside Ask; journal writing desk; toasts and sheets follow the fold once it reaches JavaScript
