# Judging, score, comparison

## The judges

Three lenses: `correctness+grounding`, `completeness+coverage`, `ux+meets-expectations`. Each judge
reads the run, not the other judges, and appends one line to `judges.jsonl`:

```json
{"lens":"correctness+grounding","author":"<own id>","dimensionScores":[{"id":"grounding","score":3.5,"rationale":"… src/x.ts:12"}],"meetsExpectations":false,"topFindings":["F1"],"calibration":{"scores":{"grounding":1,"coverage":4,"docs":2},"passed":true}}
```

- Every dimension of `eval.config.json` exactly once, 0 to 5, decimals allowed. An unknown, missing,
  repeated or off-scale score, or a broken line, is an error: nothing is dropped silently.
- **Calibration first.** Score the artifacts of [calibration-run.json](calibration-run.json), then
  compare with its `expected`. The engine works out the pass itself from `scores`.
- Score what ships today, not what an expert could get out of it. Gate results and exit codes outweigh
  impressions.
- When the target has an earlier run in `evals/history.jsonl`, read its scorecard and judge lines:
  the same defect in unchanged code keeps its score, and a rationale says what changed otherwise.

`author` is how independence is measured: one author for all lines gives `judgesIndependent: false`,
and agreement then only means self-consistency. Alone, judge anyway and say it.

## The verdict

`score --run <RUN>`: weighted mean, 0 to 100. Meets expectations is false when any of these holds:

1. a live P0 defect;
2. one judge says no;
3. no judge passed calibration;
4. a planned judge left no line (`2 of 3 judges`; one lens is one judge, however many lines), unless
   `runs/budget.md` records the cut as `judges: 3 lenses -> 2`: it excuses that number, no more;
5. the score is under the run's bar (80, or `init --bar`).

It exits 2 without `judges.jsonl`, or when `findings.json` is absent, unreadable or has an unknown
severity: a P0 could be hidden there.

Read also: `sensitivity.flips` (a ±0.05 weight shift changes the verdict: present it as borderline),
`spread` per dimension (judges far apart: say so), `judgesCalibrated`, `agreement` (absent for one
judge).

## Over time

- `--history [file]` appends a line to `evals/history.jsonl` at the root of the target's repository:
  the only part meant to be committed. `history --run <RUN>` reads it and names unreadable lines.
- `compare --run <new> --base <old>` writes `COMPARE.md`: score change, findings resolved, introduced,
  retitled. It warns when protocol, rubric, dimensions, weights, bar or scope differ: the change then
  means nothing.
- `--gate` exits 1 when the score dropped, a P0 appeared, a finding both runs have got a worse
  severity, the verdict was lost under the same bar, one of the runs has no findings or no scorecard,
  or a one-shot run is compared with a full one. A broken `findings.json` or `scorecard.json` exits 2.
- `rejudge --run <RUN> --out <RUN2>` (a new folder), a fresh panel, `score`, then `compare`: on the same commit the
  difference is judge noise. A change in the target smaller than that is not a change.

A one-shot run is scored by one self-judge at most: always "indicative".
