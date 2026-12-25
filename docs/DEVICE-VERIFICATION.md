# Device Verification SOP

How to build, run, and verify this app on the iOS Simulator using **FlowDeck**.

Owner clarification, 2026-10-19: agent “device QA” means virtual-device QA.
Use FlowDeck with iPhone and iPad simulators. Never use iPhone Mirroring or
Nick's physical phone. Exercise supported rotation, in-app text sizes and
system accessibility scaling. Record hardware-only features as not covered.

The simulator is the only real visual verification for Unfold. The web target
cannot render the app — Skia, `react-native-webview`, and the native Swift
editor all lack web implementations.
CI covers typecheck, lint, unit tests, and e2e selector integrity; everything
visual or interactive has to happen here.

Before you submit a build for App Review, run the release smoke in
[RELEASE-SMOKE.md](RELEASE-SMOKE.md). Every simulator run also audits the
design of what it visits ([§8](#design-audit-on-every-simulator-run)).

---

## 0. What FlowDeck is (and what it still needs)

FlowDeck wraps Apple's toolchain: `flowdeck build` compiles "using `xcodebuild`
underneath", and its documented prerequisites are macOS 13+ and **Xcode 15+**.
It does not replace Xcode — it replaces *opening* Xcode. You still need Xcode
installed, and `xcode-select` must point at it rather than at the Command Line
Tools.

Per repo convention, never call `xcodebuild`, `xcrun`, or `simctl` directly —
go through FlowDeck.

> The commands below are taken from FlowDeck's documentation. Flags can drift
> between versions; `flowdeck <command> --help` is the ground truth on your
> machine.

## 1. One-time machine setup

```bash
# Xcode itself (App Store), then point the toolchain at it — installing Xcode
# does NOT switch this automatically, and xcodebuild fails until you do:
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
xcodebuild -version                 # must print a version, not an error

# A simulator runtime (recent Xcode ships without one):
xcodebuild -downloadPlatform iOS

# FlowDeck CLI — single binary into ~/.local/bin
curl -sSL https://flowdeck.studio/install.sh | sh
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && exec zsh
flowdeck --version
```

CocoaPods is still needed for the native build: `brew install cocoapods`.

## 2. Configure the project

Discover the scheme and the simulators this machine actually has:

```bash
cd ~/clawd/work/unfold/app/mobile
flowdeck context --json
flowdeck simulator list --available-only
```

**CLI 1.25.1 requires `-w`, `-s`, and `-S` on every build/run invocation.** It
does not fall back to a saved config, whatever the online guides imply — the
usage string the binary prints is authoritative. For this repo:

```
-w ios/Unfold.xcworkspace -s Unfold -S "<simulator from the list above>"
```

`flowdeck -i` opens the interactive TUI (trial activation, project detection) and
is worth running once, but the non-interactive commands below stand alone.

## 3. Build and run

CocoaPods is required and is not part of Xcode — `brew install cocoapods` (or
`sudo gem install cocoapods` on a machine without Homebrew).

```bash
git fetch origin && git checkout <branch> && bun install
cd ios && pod install && cd ..

flowdeck build -w ios/Unfold.xcworkspace -s Unfold -S "iPhone 17 Pro" --json
flowdeck run   -w ios/Unfold.xcworkspace -s Unfold -S "iPhone 17 Pro" --log
```

`run` builds, installs, and launches in one step; `--log` streams this app's
logs. Add `--no-build` to relaunch without recompiling.

Useful around this loop:

```bash
flowdeck simulator boot "iPhone 17 Pro"
flowdeck ui simulator clear-state com.unfoldapp.ios
flowdeck logs com.unfoldapp.ios
flowdeck stop --all
```

> Shell note: zsh does not honour `#` comments in interactive shells by default,
> so pasting an annotated command line makes zsh treat the comment as arguments.
> Keep pasted commands comment-free.

**JS/TS-only changes don't need a rebuild.** Confirm with:

```bash
git diff --name-only origin/main..HEAD | grep -E '^(ios|android|modules)/'
```

No output means Metro alone is enough. **Start Metro in offline mode:**

```bash
EXPO_OFFLINE=1 bun run start --offline
```

The offline flags are not optional. A plain `expo start` calls Expo's GraphQL
API to resolve the project (`owner` + `extra.eas.projectId` in `app.json`), and
when that call fails the dev server's *manifest* endpoint returns HTTP 500
(`UnexpectedServerData: No returned query result`). The dev client then reports
`Failed to connect to http://localhost:8081` even though `/status` answers
normally and the bundle builds fine — so it reads like a networking problem when
it isn't. `expo whoami` failing with the same error is the tell.

Check the endpoint the dev client actually fetches:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -H 'expo-platform: ios' \
  -H 'Accept: multipart/mixed,application/expo+json,application/json' \
  http://localhost:8081/          # must be 200, not 500
```

Then reload the app, or reconnect it explicitly:

```bash
flowdeck ui simulator open-url \
  "unfold://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
```

## 4. Driving the UI

FlowDeck automates the simulator through the accessibility tree, with no
XCUITest target required. **React Native `testID` becomes the accessibility
identifier**, so `--by-id` targets the same selectors our Maestro flows use.

```bash
flowdeck ui simulator screen --json          # screenshot + accessibility tree
flowdeck ui simulator tap --by-id "lamp-light"
flowdeck ui simulator find --by-id "bottom-tab-bible"
flowdeck ui simulator tap --by-id "bottom-tab-bible"
flowdeck ui simulator type "some text"
flowdeck ui simulator swipe down
flowdeck ui simulator assert visible --by-id "settings-screen"
flowdeck ui simulator open-url "unfold://(tabs)/(today)"
```

Targeting modes are mutually exclusive: default is an exact label match, plus
`--by-id` (accessibility identifier), `--by-role` (`button`, `textField`),
`--contains` (substring), or `--point x,y`. Common flags: `-S/--simulator`,
`--json`, `--no-screen` (skip the post-action tree when you don't need it).

For long runs, `flowdeck ui simulator session start` captures screen + tree
roughly every 500ms so you read state from disk instead of paying for a capture
after every action.

Prefer `--by-id` over label matching — copy changes far more often than testIDs.
When you need a new hook, add a `testID` in the component rather than reaching
for a text match.

### Things that will otherwise cost you an hour

- **Taps above roughly `y=150` are swallowed by sticky headers.** A row reported
  at `y=118` sits *under* the Settings header and the tap does nothing — but the
  command still prints `✓ Tapped`, so it looks like the button is broken. Scroll
  the target to mid-screen first. This is exactly what makes Dev Tools →
  **Grant Premium (QA)** appear dead when it is fine.
- **The dev-client floating Tools button overlays the app's top-right corner**
  and eats taps meant for the app, opening the dev menu instead. Turn it off:
  open the menu, then scroll *down* — the sheet extends past the 874pt viewport,
  so the `Tools button` row is off-screen until you do — and toggle it off.
- **`type` injects hardware keystrokes, so the software keyboard never appears.**
  Anything that only exists while the keyboard is up — the note editor's
  undo/redo/Minimize/Done toolbar, "does the keyboard cover Save?" — cannot be
  checked this way. Use Maestro, or drive those by hand.
- **`--by-id` only resolves what the accessibility tree exposes.** Plain
  container `View`s carrying a `testID` (`bible-reader-screen`, `you-screen`) do
  not appear, so `find`/`assert --by-id` fails on them. That is a FlowDeck
  limitation, **not** a dead selector — Maestro reads the native view hierarchy
  and sees them. Never "fix" a Maestro flow because FlowDeck can't find a
  container; you would be breaking a working test.
- **UI commands wait for the app to go idle.** An endless animation, such as
  the companion avatar, the Today rays or the onboarding embers, can hang
  `tap`, `screen` and `batch`. Stop a command that hangs for 60 s. Capture the
  screen with `flowdeck simulator frames`. Ask Nick before you drive that
  screen with another tool.
- **A label `tap` reaches only elements marked as buttons.** The founder
  note's "Continue" and "Open your devotional" ignore it. Tap the centre of the
  element's frame with `--point x,y`.
- **`scroll --until "<label>"` reports Found for an element still off-screen.**
  Use `swipe up`. Then read the screen again.
- **Taps inside a React Native `Modal` need `--duration 0.05`.** The default
  zero-length tap does nothing there.
- **The first `open-url` after a launch is dropped.** Send it two times. When
  iOS asks "Open in “Unfold”?", tap Open. It can need two taps.
- **Tap a multi-line field before you type into it.** `type` can also drop the
  text after a space. Type a short probe first. Check the probe. Then type the
  rest.
- **`flowdeck stop` can need a force kill, and it leaves `flowdeck logs` and
  `run --log` streams running.** Stop those streams by hand. After a stop,
  start a new UI session or use `screen --json`, because the old session's
  captures go stale.
- **The Lock Screen widget editor locks FlowDeck out.** `screen`, `tap` and
  `swipe` wait 45 s for an unlock, then fail. `simulator frames` still
  captures. A long press works as `tap --point x,y --duration 2.2`. To leave
  the editor, press `simulator button lock` two times, then
  `button swipe-home`.
- **`frames` and `record` generate their own file names in `--output`.**
  Rename the files after each capture.

## 5. Letting an agent drive it

FlowDeck ships a skill pack rather than an MCP server:

```bash
flowdeck ai install-skill --agent claude --mode project   # → .claude/skills/flowdeck/
```

Use `--mode global` for `~/.claude/skills/flowdeck/`. **Restart the agent
afterwards** or it won't pick the skills up. Then a Claude Code session running
*on this Mac* can build, run, drive the simulator, and read back the
accessibility tree — the implement-and-prove loop. A cloud session cannot: it
has no simulator and no access to this machine.

## 6. Maestro flows

`.maestro/` holds scripted regression flows covering the same paths. FlowDeck
automation and Maestro overlap deliberately:

- **Maestro** — deterministic regression runs, checked into the repo, good for
  "did this break?" Install it with the vendor script, **not** Homebrew:

  ```bash
  brew install openjdk                              # /usr/bin/java is only Apple's stub
  curl -Ls "https://get.maestro.mobile.dev" | bash  # installs into ~/.maestro
  export PATH="/opt/homebrew/opt/openjdk/bin:$HOME/.maestro/bin:$PATH"
  ```

  `brew install maestro` installs the **wrong** product — that cask is an
  unrelated "AI agent command center". The official tap
  (`mobile-dev-inc/tap/maestro`) is correct but Homebrew may refuse to build it,
  demanding a Command Line Tools version older than the installed Xcode. The
  vendor script sidesteps both. Note `openjdk` is keg-only, so `java` stays off
  your PATH until you export it, and the installer appends itself to `~/.zshrc`
  and `~/.bash_profile`.
- **FlowDeck UI automation** — exploratory and agent-driven, good for "what does
  this actually look like / why did it fail?"

```bash
bun run test:e2e                                 # all flows except tag: reset
maestro test .maestro/verse-note-autosave.yml    # single flow
```

**A dead selector does not fail a flow — it makes the step a silent no-op.**
That is how this suite rotted before: five testIDs that never existed, plus
`optional: true` on nearly every assertion, so it passed while testing nothing.
Two guards now exist:

- `node scripts/verify-maestro-selectors.mjs` cross-checks every `id:` against
  the testIDs actually in `src/`. It runs in CI on Linux, no simulator needed.
- `optional: true` is reserved for genuinely conditional UI. Never put it on the
  assertion that is the point of the test — an assertion that cannot fail is not
  a test.

## 7. Cross-cutting matrix

Run every surface you touched through **dark + light**, **Reduce Motion on +
off**, and at least one **non-gold accent** (Ocean) to catch hardcoded gold.

## 8. Visual verification — required before any UI change is "done"

**A UI change is not verified until a human has looked at it.** Passing
assertions prove an element exists and responds; they do not prove it looks
right. The settings-gear fix is the cautionary tale: an intermediate attempt
made the gear vanish from the screen entirely while every automated check still
reported the same thing it had before.

So for any change that alters what the user sees, send the screenshots and wait
for approval rather than declaring it fixed:

1. Capture the surface **before** the change, and again after.
   ```bash
   flowdeck ui simulator screen --screenshot -S "iPhone 17 Pro"
   ```
2. Put them side by side, label them BEFORE/AFTER, and box the region that
   changed — an unlabelled pair makes the reader hunt for the difference.
3. Send them to the user for sign-off. Call out any **unintended** consequence
   explicitly (a layout shift, a spacing change, anything a designer would care
   about), even when the primary fix is correct.
4. Treat the change as provisional until they approve. Do not fold it into a
   "done" summary before then.

Cover the cross-cutting matrix in §7 for anything visual: dark + light, Reduce
Motion on + off, and a non-gold accent.

### Design audit on every simulator run

Nick's standing rule, 2026-10-08: whenever an agent drives the app on a
simulator, for any reason, it also audits the design of everything it visits.
A long findings list is the expected result. A missed issue is the failure.

1. Audit each screen and transition for information architecture, UI and UX,
   flow, copy and motion. Do this beside the check you came to run.
2. Load `audit-ui` and `apple-hig`. Load `debug-animation` for motion. Add any
   other design skill that fits the screen.
3. Write each finding as: screen · severity (blocker, high, medium, low) ·
   what is wrong · a BEFORE capture · two or three options · your pick.
4. Capture motion as video with `flowdeck ui simulator record`. Use
   `flowdeck simulator frames` for a burst of stills.
5. Before you change anything visual, show Nick a BEFORE capture and an AFTER
   for each option. An AFTER can be a mock, a prototype route or a throwaway
   worktree build. For motion, show BEFORE and AFTER recordings.
6. Change the app only after Nick picks an option. Then show the final BEFORE
   and AFTER side by side, as above.

## 9. Reporting bugs

```
BUG #N
Screen:     <route / screen name>
Steps:      <numbered, from app launch>
Expected:   <what should happen>
Actual:     <what happened>
Severity:   Critical | Major | Minor | Polish
Screenshot: /tmp/<name>.png
```

---

## Appendix A — verifying without a `.env`

`.env` and `.env.production` are gitignored, so a fresh clone has neither. That
is fine:

- **Backend** — `PRIMARY_BACKEND_URL` falls back to `https://api.unfoldapp.co`
  (`src/lib/api-config.ts`), so devotionals and companion streaming reach
  production.
- **Premium** — RevenueCat keys come from env, so purchases won't resolve. But a
  Debug build has `__DEV__ === true`, which enables `isQaToolsEnabled()`
  (`src/lib/qa-tools.ts`). Settings → **Dev Tools → Grant Premium (QA)** flips
  the local override honoured by `src/lib/premium-access-policy.ts`, unlocking
  notes, journal, and premium fonts. Session-only, never persisted.
- **Firebase** — `GoogleService-Info.plist` is committed.

Only real purchase/paywall flows need the actual keys.

## Appendix B — PR #42 checklist (IA / notes / performance / companion)

Zero native files changed, so the Metro path applies. Ordered by risk.
Grant premium first or the note surfaces stay locked.

### Data loss — these were live bugs

1. **Verse-note autosave.** The regression that matters most. As FlowDeck
   commands:

   ```bash
   flowdeck ui simulator tap --by-id "lamp-light"
   flowdeck ui simulator tap --by-id "bottom-tab-bible"
   flowdeck ui simulator assert visible --by-id "bible-reader-screen"
   flowdeck ui simulator tap --by-id "reader-open-navigator"
   flowdeck ui simulator tap --by-id "bible-navigator-find"
   flowdeck ui simulator tap --by-id "bible-navigator-search"
   flowdeck ui simulator type "Genesis 1"
   flowdeck ui simulator tap --by-id "bible-search-goto"
   flowdeck ui simulator tap --by-id "bible-verse-1"
   flowdeck ui simulator tap --by-id "bible-verse-action-note"
   # ...compose, then dismiss by swiping the sheet DOWN:
   flowdeck ui simulator swipe down
   # reopen and assert the text survived — it used to be discarded silently
   ```

   Or just `maestro test .maestro/verse-note-autosave.yml`, which encodes this.
   Also confirm the keyboard never covers the input or Save button.

2. **Journal autosave.** Type a reflection → force-quit from the app switcher →
   reopen. Text must be present.

### Notes

3. **Always-editable editor.** Open an existing note: no keyboard, scrolls
   freely. Tap the body: caret lands where you tapped, toolbar above the
   keyboard. Done dismisses and persists. Back mid-typing → list shows the latest
   text. A new note focuses the title. An empty new note + back creates **no**
   ghost note. Minimize → draft dock → restore keeps content and returns to the
   tab you came from (it used to dump you in the Bible tab).
4. **Notes ↔ Bible bridge.** Notebook search surfaces verse notes; the reader
   shows a badge when Notebook notes are anchored to the open chapter.
   *Known gap:* the reading-font preference applies to the title and WebView
   editor path only — the native iOS editor exposes no font-family prop, so the
   note body font will not change. Expected, not a bug.

### Navigation

5. **Reader header.** Gear icon top-left opens reader settings; the `Aa` button
   is gone; the book/chapter title is still centered.
6. **Settings.** Home avatar → You → gear → Settings. Every section round-trips:
   theme flips live, locked fonts open the premium sheet, the reminder toggle
   schedules/cancels, and midday → check-in schedule → back lands on **Settings**
   (not You). From the reader's settings sheet → "All settings" → back must
   return to the **reader's** tab.
7. **Back behavior + labels.** Reader back pops the stack (repeated back must not
   stack Home on itself). Past readings are "Your library" everywhere.

### Companion

8. **Streaming.** Replies should read as continuous flow, not ~30 discrete pops
   per second. Toggle Reduce Motion → text appears instantly instead.
9. **Stream lifecycle.** Switch conversations mid-stream: the old request aborts
   and its suggestions/errors don't leak onto the new conversation. Airplane-mode
   mid-stream: partial text kept with an error banner, not a blank row. Trigger
   an error on the **first** message of a fresh session — the banner must appear
   (it was previously swallowed).

### Performance

10. **Cold start** should feel faster (splash-blocking fonts cut ~73%). Switching
    reading font may briefly show Source Serif before swapping in — expected, the
    other families now load on demand.
11. **Psalm 119** scrolls without jank; verse selection is responsive.
12. **My Library** Journal/Saved/Bookmarks scroll smoothly, filter chips work,
    empty states render, `?tab=` deep links land on the right tab.


## Large text and compact screens

Every UI change must include native evidence at default and accessibility text sizes.
A source check or Jest result does not prove text fits on a device.

Use an isolated QA checkout, storage namespace, and Metro port with fictional data.
Block remote requests from fixtures. Keep fixture routes and purchase mocks out of release source.

**Exception (Nick, 2026-09-10, D13).**

- What ships:
  - `src/lib/qa-simulated-trial.ts`
  - the "Simulate Trial Purchase (Dev)" row in Dev Tools
  - the paywall QA control

  Together they feed a fake trial CustomerInfo into the real purchase handler with source `purchase`.
- The fixture route `src/app/dev/trial-series.tsx` ships under the same exception. Nick confirmed this on 2026-09-11 (OI-3).
- Gate: all of them sit behind `isQaToolsEnabled()`. A production build profile can never enable them (`src/lib/build-profile.ts`, `resolveQaToolsEnabled`).
- Proof: `qa-simulated-trial.test.ts`, `qa-simulated-trial-imports.test.ts`, and `bun run verify:profiles`.
- One real sandbox purchase on a physical device still runs before release.
- This exception covers nothing else. Any other purchase mock needs a new owner ruling.

Use one simulator and one UI writer at a time. Capture after navigation and animation settle.
Save both the screenshot and accessibility tree. A matching label can still sit outside the viewport.

### Required coverage

| Viewport | Text setting | What to verify |
| --- | --- | --- |
| Compact iPhone, 375 × 667 points | Default and accessibility extra large | Full labels, vertical scrolling, reachable actions, keyboard access |
| iPhone 15 Pro Max, 430 × 932 points | Default and accessibility extra large | The same flows, including theme changes and selected settings |
| Narrow layout, 320 points | Layout helper tests; native device when supported | Selector reflow, long labels, counts, and horizontal overflow |
| Tablet and Android | Their supported native configurations | Complete before claiming verification on those platforms |

The shared text and field components cap system text scaling at 1.8 (`TextCap.app`).
Some reading and preference controls have existing local limits.
Record those limits in the receipt. Do not lower them to conceal a layout failure.
Test changing system text size while the screen stays mounted.

Check these flows before a UI release:

- Welcome, every onboarding layout type, generation status, and commitment choices.
- Paywall introduction, trial reminder, reviews, both plans, purchase errors, restore, legal links, and dismissal.
- Today, series lists, day navigation, reading, reflection, and completion.
- Bible search, chapter grid, reading preferences, highlights, notes, and download failure.
- Companion empty and populated states, all suggestions, quota, composer, and keyboard.
- Journal and Notebook lists, search, folders, swipe actions, note editing, and recovery from deletion.
- Settings, reminder scheduling, check-in, voice review, audio controls, recap, and recovery screens.

Use long names, long notes, multi-digit counts, and the longest option labels.
Scroll to the final action and activate a harmless control. Check its selected or resulting state.
For purchase screens, use fixture prices and existing purchase tests. Do not buy during visual QA.
Record any untested platform, flow, or native-build boundary explicitly.

### Layout rules

- Keep body text and controls responsive to system text size.
- Use minimum heights for text containers. Reserve fixed sizes for icons, media, and export canvases.
- Let rows wrap, stack, or scroll horizontally. Keep the selected tab visible.
- Use measured content heights for overlapping animated cards. Recalculate when text or width changes.
- Bound scroll views to available space. Use `flexGrow` for content that can exceed the viewport.
- Put dismissal gestures on handles. Let vertical content scrolling retain its gesture.
- Use keyboard-aware scrolling or keyboard avoidance for forms. Keep Save and dismissal reachable.
- Pause timed stories when their content requires scrolling.
- Use live window dimensions or container measurements when layout depends on size.

For a simulator owned by the current QA task:

```bash
flowdeck simulator content-size set accessibility-extra-large -S "<QA simulator>" --json
flowdeck ui simulator screen --screenshot --output /absolute/path/large-text.png -S "<QA simulator>" --json
flowdeck simulator content-size set large -S "<QA simulator>" --json
```

Retain the source hash, viewport, content size, theme, build identity, fixture scope, and proof paths.
Run the existing typecheck, lint, and Jest gates after the final changes.
A compatible Debug binary with Metro proves local native layout. It does not prove a release build or physical installation.

## Bible reader native text regression

A complete accessibility label does not prove that scripture is visible.
Fabric can report a 144-point paragraph as 143.999878 points. TextKit then
merges the final line into the preceding line's glyph range and clips it.
The Bible paragraph corrects its measured host height. It resets that
measurement when width, typography, chapter, translation or inline notes change.

Use the full app with an isolated fictional profile and the established local
stub backend. Start Metro offline. Keep the stub and Metro in owned foreground
processes, retain their logs outside the checkout, and stop them after QA.
Use a dedicated named simulator. Do not run a production release smoke for this
regression. The existing public offline Bible database is a suitable fixture.

For machine assertions, temporarily instrument the actual reader before launch:

```sh
node scripts/qa/bible-reader-layout.mjs instrument 'src/app/(tabs)/(bible)/reader.tsx' /tmp/bible-reader-probe.json
node scripts/qa/bible-reader-layout.mjs check /tmp/metro-case.log native 21
node scripts/qa/bible-reader-layout.mjs restore 'src/app/(tabs)/(bible)/reader.tsx' /tmp/bible-reader-probe.json
node --test scripts/__tests__/bible-reader-layout.test.mjs
```

The snapshot must be new and outside the checkout. Restoration refuses to
overwrite later edits. Keep instrumentation out of the production diff. It
records only numeric geometry and verse numbers. Each case needs a fresh log
or a unique fixture tag (`globalThis.__bibleProbeTag`), set before navigation.
Wait for the chapter to load and layout to settle before checking. Require all
21 verses for Revelation 19 and all 176 verses for Psalm 119. An incomplete
probe is a failure. The observer checks line count against the native height
and checks every line's bounds. Its tests include the captured native failure.

Run the full-reader matrix on small and large iPhone simulators and an iPad
simulator. Include default and maximum in-app sizes, maximum system text size,
live font changes, selection/highlight overlays and note markers. Verify iPad
portrait and landscape. Current iPhone configuration is portrait-locked; do
not describe an attempted rotation as landscape coverage. Capture and inspect
pixels at Revelation 19:10–12, including the complete endings and next heading.
Exercise the right-side settings gear, its sheet and dismissal, the search
back action and chapter notes. A standalone text fixture is diagnostic evidence
only; it cannot replace this full-screen pass.
