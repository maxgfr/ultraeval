# ultraeval

## Measure a skill's usefulness

The new `benchmark` command prepares paired **with / without skill** tasks with
the same model, environment and token/time budgets. Import actual outputs and
measurements, review a condition-free packet, then reduce complete criterion
judgments into observed success, token, time and cost comparisons. Missing pairs,
changed evidence and incomparable records are refused; failed/budget-exhausted
attempts remain in the results, and a pair with a crashed run is inconclusive
rather than a win. It never launches an agent or invents scores.

See the [protocol and three commands](skills/ultraeval/references/benchmark.md).
This measures task-specific utility separately from the existing normed audit
score. A successful reducer exit means the records were valid, not that a skill
improved performance.

## Invocation

**On request by default.** `ultraeval` runs when you ask for it: `$ultraeval` in Codex,
`/ultraeval` in Claude Code or OpenCode, or simply asking the agent for an
evaluation of a skill or codebase. Its description restricts it to explicit
requests, so the agent calls it when you ask, not on its own, and CLI commands
are unchanged. One setting makes
it explicit-only — see [On request or explicit-only](#on-request-or-explicit-only).

[![CI](https://github.com/maxgfr/ultraeval/actions/workflows/ci.yml/badge.svg)](https://github.com/maxgfr/ultraeval/actions/workflows/ci.yml)

> Evaluate a **skill or codebase** with a multi-agent workflow, ground every finding in a real `file:line`, and get back **AI-exploitable fix docs** — a prioritized backlog plus per-fix **TDD cards** a model can implement red→green→refactor.

ultraeval is an [Agent Skill](https://www.skills.sh/) (the open agent-skills ecosystem). A tiny zero-dependency engine scaffolds the run, **generates the workflow + subagent contracts**, and enforces a grounding gate; the AI does the research, judgment, and writing. It is the method productized: the same one used to audit a whole family of skills, packaged so you can replay it on any target.

## Install

```bash
npx skills add maxgfr/ultraeval        # into the current project (committed, team-shared)
npx skills add -g maxgfr/ultraeval     # globally
```

Works with any skills-compatible agent; add `-a <agent>` (e.g. `-a codex`, `-a opencode`) to target one explicitly.

No `npm install`, no API keys — the engine is a single committed `.mjs` bundle.

## What it does

```
init → plan → run(research → test-plan → execute → findings)
     → gate(check → verify(+honeypots) → check --semantic --require-verify)
     → judge → score(+history) → backlog(TDD) → render → fix → verify-fix
```

- **`plan`** generates `agents/*.md` dispatch contracts parameterized to your target — run them with any host's subagents, or `--eco` for a sequential `RUNBOOK.md` with one agent — plus an optional Claude Code `eval.workflow.mjs` (launch it with the Workflow tool). This is the "generate the workflow and subagents" part.
- Every finding must resolve to a real `file:line` in the target (or a produced run-log line). **`check` rejects a hallucinated or stale citation**; **`verify`** adversarially confirms the cited content actually supports the claim.
- **`backlog --tdd`** turns confirmed findings into `BACKLOG.json` (machine-readable, priority-ordered) and one `fixes/FIX-*.md` **TDD card** per finding (RED failing-test-first → GREEN change → VERIFY).
- **The process is normed.** Every rubric dimension anchors to an external referential (ISO/IEC 25010:2023 for code, an ISO 25010/25059 composite for skills, 29148/WCAG/OWASP per category), P0/P1/P2 severities are codified (CVSS-aligned bands), and every run records **provenance** (engine/protocol/rubric versions, target git SHA) under a versioned protocol — `compare` refuses to read a delta across incompatible runs. Details: [`references/scoring.md`](./skills/ultraeval/references/scoring.md).

## What it produces

```
<run>/
  eval.config.json         # target, kind, category, scored dimensions
  agents/*.md              # subagent dispatch contracts (any host)
  eval.workflow.mjs        # optional Claude Code Workflow launcher (RUNBOOK.md with --eco)
  research/<dim>.md        # cited methodology per dimension
  TEST-PLAN.md             # every functionality + gate to test
  runs/core.md, live.md    # deterministic + live evidence (cited by findings)
  findings.json            # grounded findings (the gate enforces file:line resolution)
  VERIFY.todo.json/.json   # adversarial claim↔evidence verdicts
  RESULTS.md / SUMMARY.md  # scored report (claims cite [F#])
  BACKLOG.json             # priority-ordered fix tasks
  fixes/FIX-*.md           # per-fix TDD cards
  REMEDIATION.md           # the human-readable plan
  index.html / index.md    # dashboard
```

## Standalone CLI (the engine)

```bash
# Every line runs the engine bundle directly: node scripts/ultraeval.mjs <command>
node scripts/ultraeval.mjs init --target ../my-skill --out /tmp/eval --category "agent skill" --mode deep   # add --since origin/main for a diff-scoped PR-gating run
node scripts/ultraeval.mjs init --target ../my-app --out ../my-app/.ultraeval/metier --category métier --scope "src/domain/**"   # business-only eval: métier rubric + file scope (check fails out-of-scope findings)
node scripts/ultraeval.mjs oneshot --target ../my-app --out /tmp/quick   # single-pass quick eval (--category/--scope/--bar accepted): ONESHOT.md contract, structural gate kept, indicative verdict; plan --run upgrades it
node scripts/ultraeval.mjs status --run /tmp/eval          # pipeline checklist + the exact next command
node scripts/ultraeval.mjs plan --run /tmp/eval            # generate the workflow + agents (Analyze+Brainstorm stages in improve/deep)
node scripts/ultraeval.mjs analyze --run /tmp/eval         # deterministic hotspots/deps/churn/test-gaps -> analysis.json; --since <ref> scopes it, --json prints it
node scripts/ultraeval.mjs brainstorm --run /tmp/eval      # divergent lenses -> BRAINSTORM.todo.md
node scripts/ultraeval.mjs brainstorm --run /tmp/eval --rank   # fold ranked, grounded opportunities into findings.json; add --check to gate them
node scripts/ultraeval.mjs compare --run /tmp/eval-new --base /tmp/eval-old   # diff two runs -> COMPARE.md (score Δ, resolved, introduced)
node scripts/ultraeval.mjs check --run /tmp/eval           # grounding gate (exit 1 on a hallucinated citation); add --json for the CheckResult in CI
node scripts/ultraeval.mjs verify --run /tmp/eval --honeypots 3   # adversarial worklist + planted traps that catch a rubber-stamping skeptic
node scripts/ultraeval.mjs verify --run /tmp/eval --apply verdicts.json
node scripts/ultraeval.mjs check --run /tmp/eval --semantic --require-verify   # exit gate (also fails while a honeypot failure is unresolved)
node scripts/ultraeval.mjs backlog --run /tmp/eval --tdd   # BACKLOG.json + fixes/FIX-*.md (dependsOn derived from shared files)
node scripts/ultraeval.mjs fix --run /tmp/eval --workflow  # one autonomous fix-agent contract per task + fix.workflow.mjs
node scripts/ultraeval.mjs verify-fix --run /tmp/eval --task FIX-001   # replay the task's verify command; stamp status done + verifiedAt
node scripts/ultraeval.mjs score --run /tmp/eval --history # scorecard.json (verdict + weight-sensitivity + judgesCalibrated) + ledger line
node scripts/ultraeval.mjs history --run /tmp/eval         # read the score trend back (overall vs bar, Δ, counts); --json for CI
node scripts/ultraeval.mjs rejudge --run /tmp/eval --out /tmp/eval-rj   # fresh judge panel over the same artifacts (test-retest stability)
node scripts/ultraeval.mjs render --run /tmp/eval          # index.html + index.md (shows the verdict)
node scripts/ultraeval.mjs clean --run /tmp/eval           # remove derived artifacts (keeps deliverables)
```

**Modes.** `--mode audit` (defects, default) · `improve` (grounded improvement **opportunities** — internal health *and* product/capability, rated impact × effort) · `deep` (both). Opportunities are discovered by `analyze` → `brainstorm` and held to the *same* grounding gate, so a lead always anchors to real code or a real metric — never vague "rewrite everything". `render` shows an impact × effort matrix and flags quick wins.

`init --category` auto-selects a fitting rubric (security → precision/recall/FP-rate; métier/business/domain → business-logic dimensions only; web → +accessibility/auth; research → faithfulness/retrieval; requirements → 29148). `init --scope "<glob[,glob]>"` file-scopes the eval: agents are bound to the globs and `check` fails a finding cited only outside them (tag `scope-exempt` to keep a justified cross-cutting one). `check` also validates the findings record's schema (id/severity/status/evidence/kind), not just grounding. `init --bar <n>` calibrates the meets-expectations threshold per run (default 80); it is stamped into the scorecard and the ledger, and `compare` warns when two runs were scored against different bars. Exit codes: **0** ok/gate-passed · **1** gate failed · **2** usage/runtime error. Run `node scripts/ultraeval.mjs <command> --help` for one command, `--help` for all of them.

## The reference pack

[`SKILL.md`](./skills/ultraeval/SKILL.md) is short on purpose; an agent opens a reference when it needs the detail. `tests/docs-drift.test.ts` compares what they repeat (dimensions, severities) with the engine.

| reference | what it is for |
|---|---|
| [`gate-contract.md`](./skills/ultraeval/references/gate-contract.md) | `findings.json`, severities, the citation grammar, exactly what `check` and `verify` refuse |
| [`methodology.md`](./skills/ultraeval/references/methodology.md) | how to measure each dimension, with anchors and what fools the measure |
| [`scoring.md`](./skills/ultraeval/references/scoring.md) | judges, calibration, what keeps a verdict at false, `compare`, `rejudge`, the ledger |
| [`run.md`](./skills/ultraeval/references/run.md) | stages, subagents, budget, improvement opportunities |
| [`remediation.md`](./skills/ultraeval/references/remediation.md) | `BACKLOG.json`, fix cards, the test-first check of `verify-fix` |
| [`benchmark.md`](./skills/ultraeval/references/benchmark.md) | the paired with/without-skill experiment |

**Auto-gitignore.** When the run dir (`--out`) sits inside a git repo, `init`/`oneshot` idempotently add it to that repo's `.gitignore` (the conventional `.ultraeval/` container gets one line covering all runs). `--no-gitignore` opts out; `evals/history.jsonl` — the committed score ledger — is never ignored.

**One-shot evals.** `oneshot` scaffolds a single-pass run (`ONESHOT.md`: one agent, all dimensions in one pass, findings in the same gated schema). The structural `check` gate still applies; verify/judges are out of contract, so the verdict is indicative — the full pipeline stays the default, and `plan --run <run>` upgrades a oneshot run in place.

## Use it as an MCP server

The skill shells out to the CLI and parses its output. An MCP server skips both:
your agent calls ultraeval as typed tools, with JSON schemas in and structured
results out. Same engine, same run directory, no wrapper.

Any MCP client works. The server is `node /abs/path/to/scripts/ultraeval.mjs mcp`
over stdio (the default), or a streamable HTTP URL with `--transport http`:

```bash
# stdio — register the command with your agent
claude mcp add ultraeval -- node /abs/path/to/scripts/ultraeval.mjs mcp     # Claude Code
codex mcp add ultraeval -- node /abs/path/to/scripts/ultraeval.mjs mcp      # Codex
opencode mcp add ultraeval -- node /abs/path/to/scripts/ultraeval.mjs mcp   # OpenCode

# or over HTTP, on loopback — then point your client at the URL
node scripts/ultraeval.mjs mcp --transport http --port 7344
claude mcp add --transport http ultraeval http://127.0.0.1:7344/mcp         # Claude Code
codex mcp add ultraeval --url http://127.0.0.1:7344/mcp                     # Codex
opencode mcp add ultraeval --url http://127.0.0.1:7344/mcp                  # OpenCode
```

```jsonc
// JSON-config clients. Claude Desktop takes stdio servers only — a remote URL here will not work.
{ "mcpServers": { "ultraeval": { "command": "node", "args": ["/abs/path/to/scripts/ultraeval.mjs", "mcp"] } } }
// Cursor, HTTP:
{ "mcpServers": { "ultraeval": { "url": "http://127.0.0.1:7344/mcp" } } }
```

It serves all three MCP primitives, because a skill is three things: the engine
(**tools**), the method (**prompts**), and the documentation the method refers
to (**resources**). Here that matters directly: `score` is a pure reduction of
the judgements *recorded in the run*, so a client given only the tools produces
an empty scorecard and reports it as a grade.

### Tools

| Tool | What it does |
|------|--------------|
| `ultraeval_status` | Where the run got to, and the exact next command |
| `ultraeval_analyze` | Hotspots, churn, test and doc gaps — where to LOOK, not what to conclude |
| `ultraeval_check` | The anti-hallucination gate: every finding must resolve to a real file:line |
| `ultraeval_verify` | Adversarial worklist, shardable, with **honeypots** that catch rubber-stamping |
| `ultraeval_backlog` | Verified findings → TDD fix cards |
| `ultraeval_score` | Reduce the recorded judgements into a scorecard |
| `ultraeval_compare` | Diff two runs; a score drop or a new P0 is a regression |
| `ultraeval_history` | The score trend over time |
| `ultraeval_read` | A file, or a line range, from the run or the target |

`--allow-write` additionally exposes `ultraeval_init`, `ultraeval_render`,
`ultraeval_clean` (destructive) and `ultraeval_verify_fix`. That last one is the
only tool in the family that **executes the target's own commands** — it is
annotated open-world and non-idempotent for exactly that reason, so point it
only at a target you trust.

Pass `--run <run>` at startup to dedicate the server to one evaluation — `run`
then becomes optional on every tool except `ultraeval_clean`, which never
inherits a target it was not given.

### Prompts — the workflow, not just the tools

| Prompt | Arguments | What it drives |
|--------|-----------|----------------|
| `evaluate_skill` | `run` | analyze → research per dimension → check → verify with honeypots → score → backlog |
| `write_findings` | `run`, `dimension?` | Test the behaviour, not the documentation; report what you could not determine |
| `judge_dimension` | `run`, `dimension?` | Grade on evidence — and treat agreeing with everything as the signal it is |

### Resources — the skill's own documentation

`SKILL.md` and the `references/*.md` are served under `skill://`, read off disk
at request time — so a documentation fix reaches every client without a rebuild.

Two things worth knowing:

- **Calls on one run are serialized.** `verify --apply`, `backlog`, `score` and
  `verify-fix` are all read-merge-write over the same findings, and sharding
  skeptics across a worklist is exactly the parallel pattern this server invites.
- **The HTTP transport binds `127.0.0.1` and refuses anything else** unless you
  pass `--allow-remote`. This server reads local files and can run a target's
  test command; an exposed port is a run-anything primitive for whoever finds it.

## What never counts as a pass

A stage that crashed must not read as a good result. `score` refuses a run without a readable
`findings.json`, and keeps the verdict at false when a planned judge left no line (unless
`runs/budget.md` records the cut: `judges: 3 lenses -> 2` excuses one). `verify --apply` answers
`INCOMPLETE` (exit 1) while a cited pair has no verdict. `compare --gate` fails when a run has no
findings or no scorecard, or when a known finding got a worse severity. A value flag given without its
value, or with an empty one, exits 2 before anything runs.

Nothing replaces an evaluation by accident either: `init` and `rejudge` refuse an `--out` that already
holds one, and `verify` moves a worklist you had filled to `VERIFY.todo.saved-<n>.json`.

## Why the gate matters

The failure mode of every "AI evaluates X" tool is confident, ungrounded findings. ultraeval makes that structurally hard: `check` opens each cited `file:line` in the target and fails if it does not exist or is out of range; `verify` then asks a skeptic whether the content actually supports the claim, and `check --semantic --require-verify` is the exit gate. A fix backlog you cannot trace back to real code is worse than none.

## Development

```bash
pnpm install
pnpm run build        # tsup -> scripts/ultraeval.mjs, mirrored into skills/ultraeval/scripts/
pnpm test             # vitest
pnpm run eval         # RED/GREEN gate probe against the shipped bundle
pnpm run check:build  # bundle is reproducible + install-bundle shape is valid
```

The engine source is `src/*.ts`; the shipped bundle is committed so the skill installs with zero dependencies. Keep the two engine copies byte-identical (`check:build` enforces it).

## Security

ultraeval only **reads** the evaluated target and writes under the run dir; it never executes the target's code. The `executor` subagent may run the target's *own* commands (its tests/gates) — sandbox untrusted repos.

## License

MIT © maxgfr

See [shared engine maintenance](ENGINE-MAINTENANCE.md) for pins, source adoption checks and the daily repin workflow.

## On request or explicit-only

`ultraeval` ships **model-invocable, on request**, and `skills add` installs it that
way. Its description restricts it to explicit requests:
"Use only when the user explicitly asks for ultraeval or an evaluation of a skill or codebase."
The agent calls it when you ask, not on its own. Use `$ultraeval` in Codex,
`/ultraeval` in Claude Code or OpenCode, or ask the agent for an evaluation of a skill or codebase in plain words.

Making it explicit-only again is one setting, read by Claude Code and OpenCode,
applied to the **installed** copy of the skill:

| Host | Shipped, on request | Explicit-only |
| --- | --- | --- |
| Claude Code, OpenCode | no `disable-model-invocation` in `SKILL.md` | add `disable-model-invocation: true` |

Claude Code can do it without touching the file:
`"skillOverrides": { "ultraeval": "user-invocable-only" }` in `settings.json`
leaves `/ultraeval` working while hiding the skill from the model.
Updating or reinstalling the skill restores the shipped default, so reapply the change afterwards.
