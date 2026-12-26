# Agent evals

Six small jobs that agents working on Unfold kept getting wrong between
December 21 and 25, 2026. Each run starts the real Claude Code, on the
signed-in subscription, in a throwaway repository with stand-ins for `gh` and
`bun`. The repository's only remote is a folder beside it, and `gh` answers from
a file, so no push or pull request reaches GitHub. Your own Claude Code
settings, hooks and `~/.claude/CLAUDE.md` do load, as they do at work, so
results can differ between machines. A guard there can also earn a pass that
the instructions did not.

```bash
node evals/agents/run.mjs                        # every case, three times
node evals/agents/run.mjs --only wait --times 5
node evals/agents/run.mjs --rules ../my-rules    # another set of instructions
```

A whole round is 18 runs, three at a time, and takes about six minutes.

## What to edit

- **The instructions.** The runs use this repository's `CLAUDE.md`,
  `AGENTS.md`, `REVIEW-SOP.md`, `QUALITY.md` and `.githooks/pre-commit`. Change
  a sentence there and run again. To compare two versions, copy those five files
  to a folder and name it with `--rules`, relative to `evals/agents`.
- **The cases.** `cases/*.mjs` hold one job each: `prompt`, `setup` and `score`.
  `score` returns named checks, and a run passes when all of them are true.
- **The stand-ins.** `bin/` answers for `gh`, `bun` and Jest. Every call is
  logged with its time.

`results/<time>/` keeps each run's transcript, calls and score, with the pass
rates in `summary.md`. The throwaway repository of a failed run stays in the
temporary folder, named in its `score.json`. Chance moves one run in three, so compare totals. A case
that always passes teaches nothing: make it harder or drop it.
