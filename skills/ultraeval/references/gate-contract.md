# findings.json, citations, check, verify

## A finding

```jsonc
{ "findings": [{
  "id": "F1",                          // F<number>, unique
  "kind": "defect",                    // or "opportunity": then impact high|med|low and effort S|M|L
  "dimension": "security",             // optional
  "severity": "P0",                    // P0 | P1 | P2
  "title": "SQL injection in GET /u",
  "statement": "req.query.id is concatenated into a SELECT.",
  "evidence": [{ "ref": "src/app.js:3", "note": "…" }, { "ref": "run:runs/core.md#L2" }],
  "failureScenario": "GET /u?id=1 OR 1=1 returns every user.",   // write it first
  "recommendation": "Use a parameterized query.",
  "status": "confirmed",               // open | confirmed | dismissed
  "tags": ["scope-exempt"]             // optional, see Scope
}]}
```

One cause, one finding, several refs. `open` is the honest state of something you could not settle.

## Severity

First yes wins.

| | label | when | effect |
|---|---|---|---|
| P0 | Critical | the main deliverable is wrong, unsafe or loses data, or the documented main path fails | verdict false while it stands |
| P1 | Major | a scored dimension is really degraded, another way exists | weighs on the score |
| P2 | Minor | polish, consistency, stale docs | backlog only |

"Is it P0?" means "should this alone block the release?". A silent wrong result is worse than a crash.
A gate that can be switched off without saying so is P0. If it is not wrong, only improvable, it is an
opportunity.

## `evidence.ref`

| form | checked against |
|---|---|
| `path:line`, `path:start-end`, `path` | the target: file exists, lines in range |
| `analysis:<path>` | same, for a metric from `analyze` |
| `run:<path>`, `run:<path>#Lnn` | the run folder |
| `url:https://…` | recorded, never graded, cannot ground a finding alone |

Absolute paths, `..`, and symlinks leaving the target or the run are never read.

## `check --run <RUN>`

Exit 2: no `eval.config.json`, or it or `findings.json` is not valid JSON. Exit 1:

- `findings.json` is missing or has no `findings` array; a field above has a wrong value; an id is
  used twice; fewer findings than `--min-findings`.
- A live finding cites a missing file or a line out of range, or nothing that resolves, or **only**
  `run:` logs: a log you wrote is not its own proof.
- `RESULTS.md` or `SUMMARY.md` cites an unknown `[F#]`; in `RESULTS.md` fewer than 60% of the claims
  carry a citation (`--coverage-min 0..1`; `--strict` is 100% and overrides it).
- `BACKLOG.json` has no `tasks`, or points at a missing or dismissed finding.
- Scope: `init --scope` was given and every target citation of a finding is outside it, unless it is
  tagged `scope-exempt` and its statement says why it breaks in-scope behavior. With `--strict-scope`,
  also a finding citing only files unchanged since `--since`, or a ref git cannot resolve.
- `--semantic`: a live finding that verification refuted or did not support.
- `--require-verify`: a live finding or a cited pair with no verdict, or refuted; a trap graded
  `supported` or `partial`, or not graded; or a one-shot run (no verify phase: upgrade with `plan`).

Warnings do not fail, and are worth repeating to the user: no live finding at all, findings still
`open`, `runs/budget.md` not mentioned in `SUMMARY.md`, pairs beyond the cap, dimensions changed since
`init` (expected when you refined them), no provenance. `--json` prints `{ ok, errors, warnings }`.

`--scope` patterns: `**`, `*`, `?`, `{a,b}`; no negation, no nested braces.

When a citation fails: if you could point at the code before looking for the line, fix the line. If
you are looking for a line to carry the sentence, delete the finding.

## `verify --run <RUN>`

Writes `VERIFY.todo.json` and `VERIFY.md`: one pair per finding and citation, with the cited lines in
`digest`. It always exits 0. A worklist that already carries verdicts is not overwritten: it is moved
to `VERIFY.todo.saved-<n>.json`, and the command prints where.

- `--max-verify` caps at 60 pairs, most severe first. It prints how many are left out; `check` does
  not require them. Raise it, or report them as unverified.
- `--honeypots N` hides N traps: one finding's claim on another's evidence. They need pairs from two
  findings, so fewer may be planted: the printed number is the real one.
- `--shards N --shard i` writes slice `i` to `VERIFY.todo.<i>.json`. Give both.

Verdicts: `supported`, `partial` (a weaker version is true), `unsupported` (does not address it),
`refuted` (contradicts it). The skeptic opens the file when the digest is not enough, and takes the
harsher word when in doubt.

`--apply <file[,file…]>` reads the filled worklist, or `{"pairs":[{"claimId":"F1","evidenceRef":
"src/app.js:3","verdict":"supported","note":"…"}]}`, from the current folder then the run. Later files
win per claim+evidence pair.

- `FAIL`, exit 1: a pair `refuted`, a finding with nothing `supported` or `partial`, or a trap
  accepted.
- `INCOMPLETE`, exit 1: a live finding, one of its cited pairs, or a trap has no verdict. Unknown
  words are listed and ignored. A row without `evidenceRef` counts only for a finding that cites one
  place.

`check` works out the result again from the raw verdicts and today's findings, so editing
`VERIFY.json` or `findings.json` afterwards cannot hide a refusal. A finding whose `statement` changed
after `--apply` has to be graded again.
