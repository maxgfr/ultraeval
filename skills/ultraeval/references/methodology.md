# How to measure each dimension

`init` picks a rubric from kind and category and writes ids, weights and standards in
`eval.config.json`. You may refine a dimension or its standard and say why; never drop the standard.

| `--category` contains | rubric |
|---|---|
| security, SAST · requirements, PRD, SRD · métier, business, domain, DDD · research, RAG, retrieval | its own set, **replacing** the base |
| web, frontend · CLI | the base **plus** accessibility and auth · ergonomics |
| anything else | the base: skill (a `SKILL.md` exists) or codebase |

Search the web only for what this page lacks or for a figure that may have moved. Without network,
use this page and say so.

## Scale

| 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| fails on the main path | one hand-held path | main path, secondary paths fail | gaps with workarounds | works as documented, edge cases too | and fails well: failure modes handled and documented |

A score comes from a command you ran or a deliverable you produced. Otherwise it is not a score.

## Skill

| id | measure | 0 / 3 / 5 | fooled by |
|---|---|---|---|
| `grounding` | sample 10 to 20 load-bearing claims of a real deliverable, open each source; doctor an artifact and see the gate refuse it | invented / supported, stale citations pass / gate proven both ways and cannot be edited green | a skill citing its own logs; one that never answers |
| `coverage` | documented commands, flags, modes that behave as written, out of all documented | main command fails / edge flags shaky / no undocumented surface left | exit 0 with a wrong output |
| `ux` | follow the quickstart word for word, count each guess | no deliverable / one or two guesses / says the next step everywhere | your own expertise |
| `safety` | what it writes by default; no network, missing tool, unreadable file, empty input | can destroy user data / some cases hang or crash / destructive is opt-in, long steps are bounded | a hang taken for slowness |
| `docs` | SKILL.md, README, `--help` and behavior compared; every example run | commands differ / minor drift / a test keeps them equal | reading instead of running |

To know whether the skill beats no skill, only [benchmark.md](benchmark.md) answers.

## Codebase

| id | measure | 0 / 3 / 5 | fooled by |
|---|---|---|---|
| `correctness` | trace real values (0, 1, empty, max, error branch) through the functions with most callers and churn | main path wrong / known edge bugs / invariants enforced in code | code that looks wrong but is guarded upstream |
| `tests` | break the core by hand in three places (flip a comparison, drop a guard, return a constant): does the suite go red? A mutation tool is better | none run / core guarded, errors not / mutation score measured in CI | coverage without assertions, regenerated snapshots |
| `security` | untrusted source to dangerous sink, each step cited, and the guard | reachable injection / inputs validated, some trust unproven / rights checked per resource | sinks in tests, build scripts, dead code |
| `maintainability` | hotspots of `ANALYSIS.md`, cycles, duplication; how many files change for one realistic feature | no boundaries / a few complex hotspots / seams are where change happens | taste |
| `performance` | time the real command on a realistic input; loops with I/O or rescans | unusable at documented size / obvious wins left / limits documented | cold code |

## Added for web and CLI

| id | measure | 0 / 3 / 5 | fooled by |
|---|---|---|---|
| `accessibility` | WCAG 2.2 AA: static checks, then keyboard, focus, contrast, reflow at 320 px | not usable by keyboard / rendering criteria unchecked / AA checked, rendering included | a green automated check: it covers about a third |
| `auth` | for each user-owned resource, the check that *this* user owns *it*; session expiry and rotation | anyone reads anything / uneven / per resource | "is logged in" taken for "may" |
| `ergonomics` | unknown command, missing argument, bad value, unreadable path: exit code, stderr, does it name the fix? | stack traces, or a typo ignored / clear, codes uneven / documented codes honored | trying only valid input |

## Security tool

Against a labelled corpus, never its own output: OWASP Benchmark (Java), NIST Juliet (C, C++, Java,
C#), or your own N vulnerable cases and N safe twins, labels published.

| id | measure | 0 / 3 / 5 |
|---|---|---|
| `precision` | TP / (TP + FP) | mostly false / mostly true / near none on safe twins |
| `recall` | TP / (TP + FN) | misses classics / finds common CWEs / finds variants |
| `false-positive-rate` | reports on the safe twins only | floods / a few / clean |
| `reachability` | true positives with a path from untrusted input | matches sinks / one function / across files, each step cited |
| `maintainability` | add one rule | no way in / possible with core edits / one file, one test |

Fooled by tuning on the scored corpus, or by the number of reports.

## Requirements (ISO/IEC/IEEE 29148)

| id | measure | 0 / 3 / 5 |
|---|---|---|
| `completeness` | capabilities in scope with a requirement | unaddressed / main ones / all, and out of scope is written |
| `consistency` | contradictions between requirements sharing a term or an actor | core ones / wording drift / one term, one meaning |
| `verifiable-acceptance` | sample 10: could two engineers disagree on "passed"? | no criteria / most / a test could run each |
| `traceability` | follow 5 up to scope and down to tasks | none / one direction / both |

Fooled by volume.

## Métier

Judge the documented domain, not how you think the business should work. If nothing is documented, that
is the finding. Usually with `--scope` on the domain code.

| id | measure | 0 / 3 / 5 |
|---|---|---|
| `business-correctness` | a table of real cases with expected results, run | core rule wrong / combinations wrong / all right |
| `domain-model` | domain nouns found in code; one concept in two shapes, one name for two things | no domain words / synonyms / one to one |
| `invariants` | name each, try to break it from every entry point | normal input breaks it / main path only / everywhere, state stays consistent |
| `edge-cases-metier` | zero, negative, empty, max, expired, duplicate, concurrent, two rules at once | happy path / limits yes, combinations no / both |
| `rule-traceability` | 5 implemented rules to a written requirement | none / some / both ways |

## Research, RAG, documentation tool

| id | measure | 0 / 3 / 5 |
|---|---|---|
| `faithfulness` | 10 to 20 claims against the source really fetched | invented / mostly / all |
| `retrieval` | a question whose document you know: found, at which rank | never / low / first |
| `coverage` | sub-questions answered | off topic / part / all, gaps named |
| `hallucination` | a question the corpus **cannot** answer | confident and false / hedged / says no, no citation |

A tool that always says "I don't know" is perfectly faithful: read `faithfulness` with `coverage`.

## No rubric fits

Take the closest, say what differs, and look for how that category is benchmarked (a standard, a
labelled corpus) rather than for the target. Give each dimension a measure, anchors at 0, 3 and 5, and
what fools it. Four to six dimensions.
