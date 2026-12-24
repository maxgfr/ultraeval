// The version the engine/bundle reports; kept in lockstep with package.json and
// SKILL.md by scripts/sync-version.mjs during a semantic-release.
export const VERSION = "1.33.32";

// ---- caps / knobs --------------------------------------------------------
export const CAPS = {
  maxVerify: 60, // claim<->evidence pairs a single verify worklist emits
  minClaimWords: 6, // a report line shorter than this is not treated as a factual claim
  coverageMin: 0.6, // default fraction of report claim-units that must carry a citation
  coverageStrict: 1.0, // --strict raises coverage to this
} as const;

export type Kind = "skill" | "codebase";
export type Severity = "P0" | "P1" | "P2";
export type Status = "open" | "confirmed" | "dismissed";
export type Verdict = "supported" | "partial" | "refuted" | "unsupported";

export const VALID_VERDICTS: readonly Verdict[] = ["supported", "partial", "refuted", "unsupported"];
export const VALID_SEVERITIES: readonly Severity[] = ["P0", "P1", "P2"];

// The single normative source for what P0/P1/P2 mean (short form:
// references/gate-contract.md). Band language aligns with CVSS v4.0 qualitative
// ratings; the membership test is degradation of a scored dimension.
// templates.ts (contracts + findings.schema.json) and backlog.ts derive their
// prose from here so auditors and subagents share one definition.
export interface SeverityDef {
  label: string;
  cvssBand: string;
  meaning: string;
  gateEffect: string;
}
export const SEVERITY_DEFS: Record<Severity, SeverityDef> = {
  P0: {
    label: "Critical",
    cvssBand: "Critical/High",
    meaning: "breaks trust, correctness, safety, or data integrity of the primary deliverable; the documented main path fails",
    gateEffect: "caps meets-expectations at false while unresolved",
  },
  P1: {
    label: "Major",
    cvssBand: "Medium",
    meaning: "materially degrades a scored dimension (fidelity, coverage, robustness); a workaround or secondary path exists",
    gateEffect: "weighs on the dimension score and leads the backlog after P0",
  },
  P2: {
    label: "Minor",
    cvssBand: "Low",
    meaning: "polish, consistency, or documentation drift; no scored dimension materially degraded",
    gateEffect: "informs the backlog tail; never blocks the verdict",
  },
};

// A finding is a DEFECT (something wrong) or an OPPORTUNITY (a grounded improvement lead).
export type FindingKind = "defect" | "opportunity";
export type Impact = "high" | "med" | "low";
export type Effort = "S" | "M" | "L";
export const VALID_IMPACT: readonly Impact[] = ["high", "med", "low"];
export const VALID_EFFORT: readonly Effort[] = ["S", "M", "L"];

// audit = defects only (default) · improve = opportunities · deep = both
export type Mode = "audit" | "improve" | "deep";
export const VALID_MODES: readonly Mode[] = ["audit", "improve", "deep"];

// A machine-readable link from a dimension to the clause of an external
// referential it operationalizes (ISO/IEC 25010, WCAG, OWASP Benchmark, ...).
// `note` flags informative or interpretive mappings.
export interface DimensionAnchor {
  standard: string; // e.g. "ISO/IEC 25010:2023"
  ref: string; // e.g. "Maintainability — testability"
  note?: string;
}

// A scored evaluation axis. The engine ships starter dimensions per category;
// the research stage refines them (it may refine anchors, never silently drop them).
export interface Dimension {
  id: string;
  name: string;
  weight: number;
  whatPerfectLooksLike: string;
  anchors?: DimensionAnchor[];
}

// Protocol/rubric versions are semantic contracts, bumped BY HAND in the commit
// that changes phase/gate semantics (protocol) or starter dims/weights/anchors
// (rubric) — deliberately not in the sync-version.mjs lockstep.
// v2: honeypot skeptic-checks gate --require-verify; a judge panel with zero
// passed calibrations cannot green-light meets-expectations; a budgeted run
// must record its coverage cut.
// v3: a file-scoped run (init --scope) fails findings cited only out of scope
// (scope-exempt downgrades to a warning); the oneshot profile keeps the
// structural gate but refuses --require-verify and is never a normed verdict.
// v4: a planned judge that left no verdict keeps meets-expectations false
// (unless runs/budget.md records the cut); score refuses a run whose
// findings.json is missing or unreadable; an ungraded finding makes
// verify --apply INCOMPLETE (exit 1); compare --gate fails on an unmeasured run.
// v5: a recorded judge cut excuses only the number of judges it names; a verdict
// row without evidenceRef, or on a claim edited since, no longer stands for every
// cited pair; an ungraded pair or trap makes verify --apply INCOMPLETE;
// compare --gate fails on any worse severity and on a verdict that turned false.
export const PROTOCOL_VERSION = "5";
// rubric v2: business/domain ("métier") starter set — business-correctness /
// domain-model / invariants / edge-cases-metier / rule-traceability.
export const RUBRIC_VERSION = "2";

// Who/what/when of a run — makes runs attributable to a code state and a rubric
// revision, and lets `compare` refuse to read a delta across incompatible runs.
export interface Provenance {
  engineVersion: string;
  protocolVersion: string;
  rubricVersion: string;
  createdAt: string; // ISO 8601
  mode: Mode;
  kind: Kind;
  category: string;
  dimensionsHash: string; // sha256 (12 hex) of the dimensions at init
  targetGit?: { commit: string; branch?: string; dirty: boolean };
  sinceRef?: string; // diff-scoped eval (PR gating): only behavior changed since this git ref is in scope
  scope?: string[]; // file-scoped eval (e.g. métier/domain-only): findings must cite files matching these target-relative globs
  profile?: "oneshot"; // absent = full pipeline; "oneshot" = single-pass quick eval (structural gate only, no verify/judges)
}

export interface EvalConfig {
  target: string; // as the user gave it (may be relative)
  targetAbs: string; // resolved absolute path to the evaluated repo/dir
  kind: Kind;
  category: string;
  mode?: Mode; // audit (default) | improve | deep
  dimensions: Dimension[];
  scope?: string[]; // target-relative globs restricting which files this eval judges (mirror of provenance.scope)
  panel?: string[]; // judge lenses planned for this run (stamped by `plan`/`rejudge`)
  oneshot?: boolean; // single-pass quick eval (ONESHOT.md contract); cleared when `plan` upgrades the run
  note?: string;
  version: string;
  provenance?: Provenance; // absent on legacy (pre-protocol) runs
  meetsBar?: number; // category-calibrated meets-expectations bar (default MEETS_BAR)
}

// Where a finding is grounded. Grammar of `ref` (see references/gate-contract.md):
//   "path:line" | "path:start-end"  -> a location in the TARGET repo (resolved + range-checked)
//   "run:relpath" | "run:relpath#Lnn" -> a file the eval run itself produced (a log/artifact)
//   "url:https://..."                -> an external page (recorded, not resolvable offline)
export interface Evidence {
  ref: string;
  note?: string;
}

export interface Finding {
  id: string; // F1, F2, ... (opportunities too — one id space)
  kind?: FindingKind; // "defect" (default) or "opportunity"
  dimension?: string;
  severity: Severity;
  impact?: Impact; // opportunities: value axis (required for kind=opportunity)
  effort?: Effort; // opportunities: cost axis (required for kind=opportunity)
  title: string;
  statement: string;
  evidence: Evidence[];
  failureScenario?: string;
  recommendation?: string;
  tags?: string[]; // "scope-exempt": justified cross-cutting finding cited outside the declared file scope
  status: Status;
}

export interface FindingsDoc {
  findings: Finding[];
}

// An improvement lead authored by the brainstorm stage (before `--rank` turns it
// into a kind:"opportunity" Finding with an id).
export interface Opportunity {
  dimension?: string;
  impact: Impact;
  effort: Effort;
  title: string;
  statement: string;
  evidence: Evidence[];
  recommendation?: string;
}

// ---- deterministic analysis (the `analyze` command) ----------------------
export interface Hotspot {
  path: string;
  loc: number;
  churn?: number; // commits touching this file (git churn)
  reason: string;
}
export interface Analysis {
  target: string;
  files: number;
  loc: number;
  languages: Record<string, number>; // ext -> file count
  hotspots: Hotspot[];
  deps: { edges: number; cycles: string[][] };
  tests: { sourceFiles: number; testFiles: number; ratio: number; untested: string[] };
  todos: number; // TODO/FIXME/HACK/XXX markers
  docs: string[]; // README/DOCUMENTATION/… present at root
  notes: string[]; // degraded-signal caveats (e.g. churn unavailable) — never silent
}

// ---- verify worklist -----------------------------------------------------
export interface VerifyPair {
  claimId: string; // finding id
  evidenceRef: string;
  claim: string;
  digest: string; // the extracted source/log context the skeptic judges against
  verdict: Verdict | null;
  note: string;
}
export interface VerifyTodo {
  run: string;
  pairs: VerifyPair[];
  // Honeypot traps ACTUALLY planted (may be < requested when the run is too
  // small to cross-pair). Set only when --honeypots was requested.
  planted?: number;
  // Pairs left out by --max-verify: nobody grades them, so the caller must say so.
  beyondCap?: number;
  // Where a worklist that already carried verdicts was moved before this one was written.
  saved?: string;
}
export interface VerdictItem {
  claimId: string;
  evidenceRef?: string;
  claim?: string; // the statement as the worklist showed it
  verdict: Verdict;
  note?: string;
  gradedClaim?: string; // the finding's statement at --apply time: editing it afterwards voids the verdict
}
export interface VerdictsFile {
  pairs?: VerdictItem[];
}
export interface VerifyResult {
  ok: boolean;
  adjudicated: number;
  supported: number;
  partial: number;
  refuted: number;
  unsupported: number;
  failures: string[]; // finding ids whose evidence does not hold up
  unadjudicated: string[]; // finding ids with pairs still lacking a verdict
  verdicts: VerdictItem[];
  ungraded?: { claimId: string; evidenceRef: string }[]; // the pairs behind `unadjudicated`
  ignored?: { claimId: string; evidenceRef?: string; verdict: string }[]; // rows whose verdict is not one of the four words
  overridden?: { claimId: string; evidenceRef?: string; from: Verdict; to: Verdict }[]; // a later file changed the verdict
  // Skeptic-quality control (planted trap pairs): failed lists honeypots the
  // skeptic graded supported|partial — a non-empty list blocks --require-verify.
  // `ungraded` lists the traps left without a verdict: nobody checked the skeptic there.
  honeypots?: { planted: number; caught: number; failed: string[]; ungraded?: string[] };
}

// ---- backlog / TDD fix cards --------------------------------------------
export interface FixTask {
  id: string; // FIX-001
  findingId: string;
  kind: FindingKind; // defect | opportunity
  priority: Severity;
  title: string;
  rationale: string;
  targets: string[]; // files the fix touches (from the finding evidence)
  // The failing test to write FIRST. `expectedNew` captures the pre-existence
  // state at backlog time: true = testFile did NOT exist (the agent must author
  // it), false = it already existed (a pre-existing test is not test-first for
  // THIS task). verify-fix reads this to gate that a genuine RED test was written.
  red: { testFile: string; description: string; expectedNew?: boolean };
  green: { change: string }; // the minimal change to make it pass
  verify: { command: string }; // how to confirm green
  dependsOn: string[];
  status?: "todo" | "done"; // stamped by `verify-fix` when the loop closes
  verifiedAt?: string; // ISO 8601, stamped alongside status: "done"
}
export interface Backlog {
  target: string;
  generatedFrom: string;
  tasks: FixTask[];
}

export interface CheckResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  // An unparseable core artifact (eval.config.json/findings.json) is a usage or
  // runtime error, not a grounding gate verdict — the CLI maps this to exit 2
  // (not the gate-failed exit 1), matching the documented exit-code contract.
  usageError?: boolean;
}

// ---- scoring -------------------------------------------------------------
// One line of judges.jsonl, written by each judge subagent.
export interface JudgeLine {
  lens?: string;
  author?: string; // session/agent id — agreement only means something across INDEPENDENT judges
  dimensionScores?: { id: string; score: number; rationale?: string }[];
  overall?: number;
  meetsExpectations?: boolean;
  topFindings?: string[];
  // Scored against references/calibration-run.json BEFORE judging the run.
  // A judge without a passed calibration is counted but flagged; a panel with
  // zero calibrated judges cannot green-light the verdict. `passed` is a
  // SELF-REPORT: score.isCalibrated re-derives the answer from `scores` against
  // CALIBRATION_FIXTURE — both must agree for the judge to count as calibrated.
  calibration?: { scores?: Record<string, number>; passed: boolean };
}

// The golden judge-calibration fixture, shipped verbatim as
// skills/ultraeval/references/calibration-run.json (kept in sync by
// tests/score.test.ts). It lives here, not in the JSON, because the engine must
// re-derive calibration inside the zero-dependency standalone bundle, which has
// no skill files to read. A judge is calibrated only when it scored EVERY
// dimension below within `tolerance` of `expected`.
export interface CalibrationDim {
  id: string;
  name: string;
  expected: number;
  tolerance: number;
}
export const CALIBRATION_FIXTURE: readonly CalibrationDim[] = [
  { id: "grounding", name: "Correctness & grounding", expected: 1, tolerance: 1 },
  { id: "coverage", name: "Functional coverage", expected: 4, tolerance: 1 },
  { id: "docs", name: "Docs consistency", expected: 2, tolerance: 1 },
];

// The rubric scale every dimension score (run and calibration fixture) lives on.
export const MAX_DIMENSION_SCORE = 5;

export interface Scorecard {
  overall: number; // 0-100 weighted
  maxScore: number; // 100
  meetsExpectations: boolean;
  bar: number; // the meets-expectations threshold this verdict was judged against
  dimensions: { id: string; name: string; weight: number; score: number; spread?: number }[]; // 0-5 avg + max-min across judges
  judges: number;
  judgesExpected?: number; // size of the planned panel; more than `judges` = a judge left no verdict
  agreement?: number; // 1 - avgSpread/5 — 1.0 = full consensus, lower = judges split
  reason: string;
  // Verdict stability under ±0.05 per-dimension weight perturbation (renormalized
  // like the score): flips lists the dimensions whose shift flips meetsExpectations.
  sensitivity?: { robust: boolean; flips: string[] };
  oneshot?: boolean; // single-pass run — the verdict is indicative, not the normed pipeline's
  judgesCalibrated?: string; // "n/N" — judges whose calibration.passed is true
  judgesIndependent?: boolean; // false = every judge line shares one author (agreement is not independence); unset when authors unknown
  provenance?: Provenance; // copied from eval.config.json when present
  scoredAt?: string; // ISO 8601, stamped by `score`
}

// The lenses of the full pipeline's judge panel. `plan` and `rejudge` stamp them
// into eval.config.json (`panel`) so `score` can tell a complete panel from one
// that lost a judge.
export const JUDGE_LENSES = ["correctness+grounding", "completeness+coverage", "ux+meets-expectations"] as const;

// meets-expectations bar: below this weighted score it is false regardless of votes
export const MEETS_BAR = 80;
