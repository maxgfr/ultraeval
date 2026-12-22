# From findings to verified fixes

`backlog --run <RUN> --tdd` leaves out dismissed and refuted findings and writes `BACKLOG.json`,
`REMEDIATION.md` and one `fixes/FIX-*.md` card per task.

```jsonc
{ "target": "/abs/target", "generatedFrom": "/abs/run", "tasks": [{
  "id": "FIX-001", "findingId": "F1", "kind": "defect", "priority": "P0",   // emitted P0 → P1 → P2
  "title": "…", "rationale": "…",                    // from failureScenario
  "targets": ["src/app.js"],                          // from the evidence
  "red":    { "testFile": "tests/app.test.js", "expectedNew": true, "description": "…" },
  "green":  { "change": "…" },                         // from recommendation
  "verify": { "command": "pnpm test" },                // detected from the target's manifest
  "dependsOn": [],                                     // an earlier task on the same file
  "status": "done", "verifiedAt": "…"                  // written by verify-fix only
}]}
```

The card is as good as the finding: a precise failure scenario becomes the failing test, a precise
recommendation becomes the change. `verify.command` runs the suite, plus the new test by name when the suite would
not reach it (another crate or language, a name `node --test` skips). It is plain text when nothing
detected can run that test: replace it with a real command before `verify-fix`, which runs it in a
shell.

## Fix

- `fix --run <RUN> [--task FIX-001] [--workflow]` writes `fixes/agents/FIX-*.agent.md`, one
  self-contained contract per task. `fix.workflow.mjs` runs them in order.
- P0 first. Respect `dependsOn`: two tasks on one file never run in parallel.
- The new test is seen **failing** before the code changes. Never skip a test or loosen a gate.
- Then `verify-fix --run <RUN> --task FIX-001 [--timeout <ms>]` (10 minutes by default). It runs the
  verify command, checks the test was written for this task, and stamps `done`. Exit 1 otherwise.

| `red.expectedNew` | the test file now | verdict |
|---|---|---|
| `true`: absent when the backlog was made | exists | can pass |
| `true` | absent | fails: not test-first |
| `false`: already there | either | fails: write a new test for this task |
| missing (old backlog) | either | fails: run `backlog --tdd` again, do not add the field by hand |

Each task has its own test file: one that already closed another task, or is empty, is refused.
`verify-fix` cannot see whether the new test ever failed, nor whether a package's own `test` script
picks it up. Read both: a test that passes on the old code, or never runs, proves nothing.

A task `done` while its finding is `open` makes `check` warn. To show that the fixes moved the score,
evaluate again and `compare --run <new> --base <old>`.
