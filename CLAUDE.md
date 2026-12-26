# Unfold app — agent instructions

`AGENTS.md` points here. The account-wide runtime efficiency contract loads
from `~/.claude/CLAUDE.md` and governs. This file adds the repository tier.

## Ground changes in current source

Read the applicable repository instructions, product and design records, and verification rules. Trace affected call sites and tests in the exact working tree before changing code. [REVIEW-SOP.md](REVIEW-SOP.md) owns the independent native-review workflow and supersedes older external-review, knowledge-base and score requirements in inherited instructions and dated handoffs. External review services are not part of Unfold's workflow.

Greptile is retired on every repository (Nick, 2026-10-22). Do not run, trigger, score or read it. Read local source instead.

Preserve these codebase-wide invariants when relevant:

- A devotional is not ready until generation state reconciles or delivers.
- A premium gate reads resolved entitlement, never presentation state alone.
- User writing survives edit, export, delete, undo, and synchronization.
- Audio playback and voice capture share one device audio session.

## Documentation is evidence

Verify documentation claims against the source revision under review. `SYSTEM-MAP.md` describes TestFlight build 218 and is historical context; current code and tests are authoritative.

## Folders, installs and waiting

Agents lost the most time to these between December 21 and 25, 2026.
`evals/agents` tests them.

- Leave the main checkout as it is: no edit, branch switch or commit there.
  Start with
  `git worktree add --no-track .worktrees/<name> -b <branch> origin/main`.
- Run `bun install` first in any worktree without `node_modules`, before a test,
  a type check or a commit. The hooks refuse commits of `src` and pushes without
  it, and a test can run on the main checkout's packages unnoticed.
- Name the folder in each command: `cd <worktree> && …`. The shell may have
  moved since the last one.
- Test one file by its whole path: `bun run test src/lib/__tests__/<name>.test.ts`.
  A bare word also matches folder names. `bun test` is another runner and fails.
- After a whole run with failures, run just the files that failed until they
  pass, then stop: `bun run test <file> <file>`. GitHub runs everything again on
  the pull request.
- Never stand still in front of GitHub's checks. Start
  `gh pr checks <number> --watch` as a background command, with no `timeout`,
  `sleep` or loop, and do the next piece of work. Its result comes by itself
  when it ends, also when nothing else is left to do; report the checks then,
  not while they are pending. If it says there are no checks yet, start it again.

## Design system

[DESIGN.md](DESIGN.md) names every token and shared part. Build a screen from
`@/components/ui` and the tokens in `src/constants`. Lint rejects the hand-made
version, and `bunx eslint --fix <file>` rewrites most text styles. If a part is
missing, add it to `components/ui`; do not style one inside a screen. An
exception goes in `eslint.config.js` with its reason, and in the lists that
`design-exceptions.test.ts` holds.

## Verification

`QUALITY.md` owns the Change Verification Loop. Follow it before merge.

Run the named gates before you commit. Contract section 11 governs a push.

```bash
bun run typecheck && bun run lint --quiet && bun run test
```

If the whole test run had failures, a run that lists each of the files that
failed as passed completes the test gate. The pull request's own checks still
have to pass.

Before you submit a build for App Review, run the release smoke in
`docs/RELEASE-SMOKE.md`.

Apple platform build, run, test, simulator, device, and log tasks use
FlowDeck. Do not call `xcodebuild`, `xcrun`, `simctl`, or `devicectl`.

## Pull requests

Follow [REVIEW-SOP.md](REVIEW-SOP.md) for two independent final-diff reviews, findings disposition and publication gates. The general PR presentation and feedback loop is documented in `~/.codex/doctrine/pr-feedback-loop.md`; Unfold's repository review policy governs reviewer selection. Keep required CI, human approvals, source-pinned verification and release permission separate.
