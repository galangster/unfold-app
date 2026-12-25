# Release smoke

Run a release smoke before you submit any build for App Review. It replaces
the manual TestFlight check. Nick approved this process on 2026-10-08.

A release smoke has two halves. The script builds the release commit for the
iOS Simulator and records the release-proof evidence. An agent then drives the
app with FlowDeck and audits every screen it visits. The IPA check covers the
signed build, which a simulator cannot run.

| The smoke proves | The IPA check proves |
|---|---|
| The release commit builds in Release with the production environment, launches and matches the simulator-artifact check | The signed IPA has the JS bundle, the bundle ID, the version, the build number and the profile stamp |
| Onboarding through a real first devotional, reading, tabs and profile | App Store signing, the production push entitlement, and the widget with its bundle ID and App Group |
| The QA routes stay closed, and the paywall shows the right prices | Sentry holds the source map and the dSYM for this build |

Lock Screen widget editing, push delivery and purchases need a physical device.
Report them as not covered.

Step 3 runs the `verify:release` gate that `QUALITY.md` requires for a release.
That gate reads the evidence record from the capture in
[`scripts/RELEASE-PROOF.md`](../scripts/RELEASE-PROOF.md). By design it always
ends on "FAIL incomplete", because it reports the IPA, signing, upload and
device gates as open. Its `simulator-artifact MATCH` line passes only that
simulator check. It is not a complete release pass. Step 7 covers the IPA
and signing checks. Step 8 also binds the reviewed native source to the build.

## Rules

- **Smoke simulator.** Use only the simulator named `Unfold Release Smoke`.
  Erase it only at the start of a new release, in step 2. Ask Nick
  before you use another simulator or a physical device.
- **QA Smoke reader.** Create one production reader per release, named
  "QA Smoke", only after Nick explicitly approves the production smoke.
  Never copy, print, log, or record its Support ID or its writing. On a rerun
  for the same release, keep that reader. Ask Nick before you create a second one.
- **Production writes.** Each launch registers the device with production.
  Onboarding creates the reader and its first devotional. Obtain explicit
  approval for those writes and generation spend before launch. Candidate
  preparation and local test approval do not grant that permission. Make no
  other production writes.
- **Paywall and prompts.** Leave the paywall with "I'll decide later", then
  tap "Not now" when it asks about a reminder. Answer
  notification prompts with "Don't Allow". Close any Apple ID prompt.
- **Code.** Keep the smoke worktree detached. Keep its app code as committed.
  The script refuses a linked `node_modules`, because a linked tree moves pod
  versions. Sentry stays on. Native and JS Sentry report simulator runs in the
  environment `simulator`, apart from production.
- **Candidate.** The script keeps a candidate worktree named
  `<smoke worktree>-candidate`. `verify:release` reads it again, so keep both
  worktrees until the release ships.
- **Design.** Propose changes. Nick decides. [DEVICE-VERIFICATION.md
  §8](DEVICE-VERIFICATION.md#design-audit-on-every-simulator-run) holds the
  audit rule.

## Steps

1. **Worktree.** Create a detached worktree at the release commit in the
   workspace's `.worktrees/` folder. Name it `release-smoke-<version>-<yyyymmdd>`.
   Use `git worktree add --detach <path> <release commit>`.
   Done when `git rev-parse HEAD` there prints the release commit.
2. **Fresh simulator.** For a new release, erase the smoke simulator.
   Clearing app data is not enough: the Keychain survives it, so the last
   release's QA Smoke reader comes back. Find the UDID of the device named
   exactly `Unfold Release Smoke` in `flowdeck simulator list`. Do not use
   the `retained` copy. Run `flowdeck simulator shutdown <udid>`, then
   `flowdeck simulator erase <udid>`.
   Skip this step on a rerun for the same release, so its QA Smoke reader stays.
   Done when the erase succeeds. If it says the device cannot be located
   on disk, its data volume is not mounted. Mount `Mac-Offload` with
   `diskutil mount Mac-Offload` and run the step again.
3. **Build and capture.** In the worktree, run `node scripts/release-smoke.mjs`
   in the background. Keep its log. A run takes about 10 minutes.
   Done when it prints `[release-smoke] PASS`. The PASS line holds the
   simulator UDID, the record path and the bundle hash.
   A `FAIL` line names the check that stopped it. Fix that cause. Restore the
   worktree with `git checkout -- .`. Then run the script again.
4. **Phase A, before onboarding.** The capture leaves the app open on the
   smoke simulator. Run checks A1 to A5.
   Done when each check has a result and a screenshot.
5. **Phase B, the QA Smoke reader.** Run checks B1 to B6.
   Done when each check has a result and evidence.
6. **Design audit.** Audit every screen and transition from steps 4 and 5.
   Done when every visited screen is in the findings list. Write
   "no findings" where that is true.
7. **IPA check.** Get the IPA you will upload. A local build writes it to the
   `eas build --local --output` path. For a cloud build, download it from the
   EAS build page. Read the Sentry build token from its file in the same
   command, so the token never appears in a transcript:
   `SENTRY_AUTH_TOKEN="$(cat <token file>)" scripts/verify-release-ipa.sh <ipa> <build number>`.
   On Nick's Mac, the token file is `~/.config/unfold/sentry-build-token-*.txt`.
   Local release builds use the same file.
   It fails an app built with an SDK older than iOS 27.1, because iOS shows
   that app as a narrow column on an open iPhone Duo. `eas build --local` uses
   the Mac's own Xcode, so select Xcode 27.1 or later there first.
   Done when the check ends on `PASS IPA artifact checks`. This establishes
   the checks listed above, not the source provenance in step 8.
8. **Report.** Write the report into the release receipt. Compare
   `bundleSha256` from step 3 with the `main.jsbundle sha256` from step 7.
   Equal hashes bind the JavaScript only. Unequal hashes mean the smoke built
   different JavaScript. Identify the cause before you submit.
   Also retain the immutable reviewed commit and tree, a hash manifest of the
   tracked native inputs and dependency locks, and the actual build's source
   record or submitted-source archive. Match those inputs to the reviewed
   candidate and bind the resulting IPA hash to that build. Record intentional
   build-time transforms, such as the production profile stamp. A JavaScript
   hash match or an IPA check alone cannot prove the native source identity.
   If that evidence is absent or differs, source provenance remains blocked.
   Done when the receipt holds that source/build association, the check table,
   the hash comparison, the `verify:release` output, the findings and the IPA
   check output. Include no reader identifiers or writing.

Driving the UI costs the most time. Read the FlowDeck traps in
[DEVICE-VERIFICATION.md §4](DEVICE-VERIFICATION.md#things-that-will-otherwise-cost-you-an-hour)
before step 4. Add each new trap you hit.

## Checks

| ID | Check | Pass when |
|---|---|---|
| A1 | Cold launch | The capture in step 3 passes its healthy-boot check: a non-splash screen shows 30 s after launch. |
| A2 | Relaunch | After `flowdeck stop` and `flowdeck simulator launch com.unfoldapp.ios -S <udid>`, the first screen shows again. The logs hold no crash. |
| A3 | No dev client | The app shows no Expo dev launcher, no "Loading from Metro" and no Tools button. |
| A4 | QA route closed | `unfold://qa-replay-check` lands on the home route. Send it two times, because the first link after a launch is dropped. |
| A5 | Paywall | `unfold://paywall` shows both plans, their prices and the trial terms. |
| B1 | Onboarding | Onboarding completes, and the first devotional generates. `src/app/onboarding.tsx` holds the step order. Type "QA Smoke" at the `name` step. Continue on the `aspiration` step starts the generation. The onboarding paywall comes after it. |
| B2 | Reading | The first reading shows its title, scripture, body, reflection questions and completion area. |
| B3 | The lamp | From the light at the foot of the page, Today, Devotional, Bible, Companion and Journal open: by a slide, by a flick, and by a tap on the light and then a name. Send no Companion message. |
| B4 | Profile | Settings has no "QA Tools" section. Inspect the Support ID control without activating it or collecting its value. |
| B5 | Reader relaunch | After a cold relaunch, Today shows the QA Smoke reader's devotional. |
| B6 | This release | One check for each user-visible change the simulator can reach. List the changes with `git log --oneline <previous release commit>..<release commit>`. The previous release commit is in its release receipt. |

## Report

- The check table: ID, PASS, FAIL or SKIPPED, one line of evidence and the
  screenshot path.
- The design findings, ranked by severity, in the §8 format.
- The QA Smoke run's result, without its Support ID or writing.
- The reviewed native source, actual build source, and signed-artifact association.
- Each deviation from these steps, and the reason for it.
