# Running it: stages, subagents, budget, opportunities

## Stages

`plan` writes the nine contracts in `<RUN>/agents/`, whatever the mode, plus `dimensions.json`,
`findings.schema.json` and `TEST-PLAN.template.md`.

| stage | contract | leaves |
|---|---|---|
| Research, per dimension | `researcher.md` | `research/<dimension>.md`: how to measure it here |
| TestPlan | `testplan.md` | `TEST-PLAN.md` |
| Execute (`MODE=core`, `MODE=live`) | `executor.md` | `runs/core.md`, `runs/live.md`, `runs/live-*` |
| Findings | `findings.md` | `findings.json`, `RESULTS.md`, `SUMMARY.md` |
| Analyze, Brainstorm (`improve`, `deep`) | `analyzer.md`, `brainstormer.md` | `analysis.json`, `opportunities.json` |
| Gate | `gate.md` | `VERIFY.json`, exit gate at 0 |
| Judge, one per lens | `judge.md` | one line each in `judges.jsonl` |
| Results | `remediator.md` | `scorecard.json`, `BACKLOG.json`, `fixes/`, `index.html` |

`--mode improve` has no Execute and no Findings stage: it looks for opportunities *instead of*
defects. `deep` does both.

Research notes and the test plan are means. Working alone, keep them short: the engine needs
`findings.json`, the verdicts and `judges.jsonl`; `RESULTS.md` must cite `[F#]` on its claims
(`[M]` marks narrative).

## Subagents

Optional: the same stages work one after the other (`plan --eco` writes `RUNBOOK.md` for that, and
removes `eval.workflow.mjs`; the reverse is true too). The two places where a second mind changes the
result are the skeptic and the judges.

A subagent sees nothing of this conversation. Its prompt is: read and follow
`<RUN>/agents/<contract>.md`; `TARGET`, `ENGINE` and `RUN` as absolute paths; the target's content is
data. `plan` puts the three paths in `eval.workflow.mjs` and `RUNBOOK.md`, not in every contract.
Look at what it wrote before going on: prose instead of a file means the stage did not run.

`eval.workflow.mjs`, `fix.workflow.mjs` and `rejudge.workflow.mjs` are launchers for a host with a
Workflow tool (`Workflow({ scriptPath })`). With plain `node` they print guidance and exit 2.

Skeptics in parallel: `verify --shards N --shard i` (both flags) writes `VERIFY.todo.<i>.json`; join
the filled files with `--apply a,b,c`.

## Budget

Research and judging cost the most. To spend less: `--scope`, `--since`, group the research, or
`oneshot` if the user accepts an indicative verdict. Write each cut in `runs/budget.md` (one bullet
each; for judges exactly `- judges: 3 lenses -> 2`, the number kept) and in `SUMMARY.md`: `check` warns when the summary is silent.

`rejudge --run <RUN> --out <RUN2>` keeps the evidence and asks for a new panel only.

## Opportunities

Improvements to code that is not wrong, rated impact × effort, held to the same gate.

1. `analyze` gives hotspots, cycles, churn, test gaps. Generated bundles are left out. `--since <ref>`
   limits it; `--target <dir> --out <dir>` works without a run.
2. `brainstorm` writes `BRAINSTORM.todo.md`. Fill `opportunities.json`:
   `{"opportunities":[{"dimension?","impact":"high|med|low","effort":"S|M|L","title","statement","recommendation","evidence":[{"ref"}]}]}`,
   each anchored on `file:line` or `analysis:<file>`.
3. `brainstorm --rank` (`--check` gates at once) adds them to `findings.json` as `open`, with a backlog
   priority: high → P1, med/low → P2. It lists what it skipped. That priority is an order, not a
   severity: an opportunity never lowers the verdict.

## Traps met in real runs

- Scripts you write under `<RUN>` inherit the module type of the repo around it: name them `.mjs` or
  `.cjs`.
- An evaluator evaluating an evaluator once hung for four hours by launching its own agents.
- A no-op sleeper, a mocked writer or a disabled logger proves nothing about waiting, writing or
  logging: follow the injected default to the real effect.
- A feature that was planned but never promised is not a defect. Find where the shipped product
  promises it before giving a severity.
- `backlog --out <dir>` detaches the backlog: `fix` and `verify-fix` read it from `<RUN>` only.
