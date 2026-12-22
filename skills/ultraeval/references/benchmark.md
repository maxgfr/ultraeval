# Does the skill help? Paired with/without experiment

The engine freezes a protocol, checks the records and reduces them. It runs no agent, judges nothing
and invents no number. This is separate from the quality score.

## 1. Freeze the protocol

```json
{
  "version": 1,
  "model": "exact model and settings",
  "environment": "isolated image and fixture revision",
  "tokenBudget": 12000, "timeBudgetMs": 300000, "repetitions": 3,
  "skillFile": "skills/example/SKILL.md",
  "inputs": ["fixtures/source.txt", "skills/example/references/workflow.md"],
  "tasks": [{ "id": "locate", "prompt": "Locate the behavior in source.txt, cite the lines.",
    "criteria": [{ "id": "correct-lines", "description": "Cites the real implementation." }] }]
}
```

Paths are relative to that file. `inputs` lists **every** script, reference and fixture used: an
unlisted file is not hashed. 1 to 20 repetitions, 100 tasks, 50 criteria per task; text files up to
2 MiB, other inputs up to 16 MiB.

`benchmark --spec protocol.json --out <fresh dir>` writes `BENCHMARK.json` (random order, opaque ids)
and `RESULTS.todo.json`. Nothing is ever overwritten.

Include a task the skill should not help with, and one where it could mislead.

## 2. Run and record

Each sample is a fresh isolated session: same model, prompt, fixtures and budgets. Only `with-skill`
loads the skill; make sure the control session cannot load it by itself. Count all tokens, skill
loading included.

One row per sample: `status` (`completed`, `error`, `budget-exceeded`), `inputTokens`, `outputTokens`,
`elapsedMs`, `costUsd` (`null` if unknown), `output` (relative path of the real UTF-8 output or error
log inside the run). Tokens may be `null` only when the run did not complete; a total with an unknown
stays unknown. Keep failed runs in.

`benchmark --run <dir> --results results.json` refuses missing, foreign or duplicate samples, another
model or environment, changed inputs, and paths leaving the run. Over budget is marked
`budget-exceeded` whatever the row says.

## 3. Judge blind, then reveal

Give an independent judge `BLIND.json` and `JUDGMENTS.todo.json` only, never `BENCHMARK.json`. Every
sample × criterion gets `passed` or `failed` and a concrete note; not tested is not passed.

`benchmark --run <dir> --judgments judgments.json` exits 2 on a missing, stale or malformed row, then
writes `BENCHMARK-REPORT.json` and `.md`.

- A run over budget counts zero, whatever the judgment.
- A pair where either run ended in `error`, over budget or not, is `inconclusive`: no win, no loss. Errors are counted per
  condition. Run those pairs again in a new experiment rather than concluding from the others.
- Exit 0 means the records are valid, **not** that the skill won.

Report wins, losses, ties, inconclusive pairs, tokens, time, and that this describes these tasks only.
Labels are hidden but an output can give its condition away. Tests on synthetic fixtures check this
command; they are never a measured benefit.
