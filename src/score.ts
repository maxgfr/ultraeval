import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { CALIBRATION_FIXTURE, MAX_DIMENSION_SCORE, MEETS_BAR, VALID_SEVERITIES } from "./types.js";
import type { EvalConfig, FindingsDoc, JudgeLine, Scorecard } from "./types.js";
import { exists, readFindings, readJson, readText, resolveTargetAbs, writeJson } from "./util.js";

// A malformed non-blank line is NEVER dropped: silently skipping it deletes a
// verdict from the panel (a torn dissenting line would flip the run to MEETS),
// so an unparseable row is an error naming the file and the 1-based line.
export function readJudges(runDir: string): JudgeLine[] {
  const p = join(runDir, "judges.jsonl");
  if (!exists(p)) return [];
  const out: JudgeLine[] = [];
  const lines = readText(p).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? "").trim();
    if (!line) continue; // blank padding between verdicts is not a verdict
    const where = `judges.jsonl:${i + 1}`;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`${where}: not valid JSON — repair or remove the line; a malformed verdict is never dropped silently (a dissenting judge would vanish)`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error(`${where}: expected a JSON object verdict, got ${Array.isArray(parsed) ? "an array" : typeof parsed}`);
    out.push(parsed as JudgeLine);
  }
  return out;
}

// A judge line is written by an autonomous subagent, so the rubric it claims to
// have applied is checked here before anything it says can move the score: an
// off-scale score (100 rendered a "2000/100 MEETS"), a dimension scored twice
// (one opinion, double weight), an invented dimension id, or a silently skipped
// dimension are all hard errors — not quietly averaged away. Optional fields
// (lens/author/rationale/overall/topFindings) stay optional.
function judgeLabel(i: number, j: JudgeLine): string {
  const lens = typeof j?.lens === "string" && j.lens ? ` (lens=${j.lens})` : "";
  return `judges.jsonl judge ${i + 1}${lens}`;
}

export function validateJudges(cfg: EvalConfig, judges: JudgeLine[]): void {
  const dims = cfg.dimensions ?? [];
  const known = new Set(dims.map((d) => d.id));
  judges.forEach((j, i) => {
    const where = judgeLabel(i, j);
    if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error(`${where}: expected a JSON object verdict`);
    if (!Array.isArray(j.dimensionScores))
      throw new Error(
        `${where}: dimensionScores must be an array of {id, score} — one score per configured dimension (${dims.map((d) => d.id).join(", ") || "none configured"})`,
      );
    if (j.meetsExpectations !== undefined && typeof j.meetsExpectations !== "boolean")
      throw new Error(`${where}: meetsExpectations must be a boolean when present`);
    const seen = new Set<string>();
    for (const s of j.dimensionScores) {
      if (!s || typeof s !== "object" || typeof s.id !== "string" || !s.id)
        throw new Error(`${where}: every dimensionScores entry needs a non-empty string dimension id`);
      if (typeof s.score !== "number" || !Number.isFinite(s.score))
        throw new Error(`${where}: score for "${s.id}" must be a finite number 0-${MAX_DIMENSION_SCORE}, got ${JSON.stringify(s.score)}`);
      if (s.score < 0 || s.score > MAX_DIMENSION_SCORE)
        throw new Error(`${where}: score ${s.score} for "${s.id}" is outside the 0-${MAX_DIMENSION_SCORE} rubric range`);
      // An empty rubric (a legacy/ad-hoc config) has nothing to check ids against.
      if (dims.length && !known.has(s.id))
        throw new Error(`${where}: unknown dimension "${s.id}" — the configured rubric is ${dims.map((d) => d.id).join(", ")}`);
      if (seen.has(s.id))
        throw new Error(`${where}: dimension "${s.id}" is scored more than once — one score per dimension (a repeat double-weights one opinion)`);
      seen.add(s.id);
      if (s.rationale !== undefined && typeof s.rationale !== "string") throw new Error(`${where}: rationale for "${s.id}" must be a string when present`);
    }
    const missing = dims.filter((d) => !seen.has(d.id)).map((d) => d.id);
    if (missing.length) throw new Error(`${where}: no score for configured dimension(s) ${missing.join(", ")} — every dimension must be scored exactly once`);
  });
}

// Calibration is DERIVED from the golden fixture, never taken on trust: a judge
// reporting `passed: true` alongside fixture scores that contradict
// CALIBRATION_FIXTURE (or no scores at all) is UNCALIBRATED. Both halves must
// hold — every fixture dimension scored, in range and within tolerance, AND the
// explicit self-reported pass. A malformed calibration counts as uncalibrated
// (it feeds the panel veto), it never throws.
export function isCalibrated(cal: JudgeLine["calibration"]): boolean {
  if (!cal || typeof cal !== "object" || cal.passed !== true) return false;
  const scores = cal.scores;
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) return false;
  return CALIBRATION_FIXTURE.every((d) => {
    const v = (scores as Record<string, unknown>)[d.id];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_DIMENSION_SCORE && Math.abs(v - d.expected) <= d.tolerance;
  });
}

export function computeScore(cfg: EvalConfig, judges: JudgeLine[], doc: FindingsDoc, opts: { panelCut?: number } = {}): Scorecard {
  // Public entry point: an MCP/library consumer must not be able to bypass the
  // rubric check by calling computeScore with hand-built verdicts.
  validateJudges(cfg, judges);
  const dims = cfg.dimensions ?? [];
  // Two lines with one lens are one judge that ran twice, not two: they weigh one
  // judge together, whatever each of them says.
  const lensOf = (j: JudgeLine, i: number) => (typeof j.lens === "string" && j.lens.trim().toLowerCase()) || i;
  const lineCount = new Map<string | number, number>();
  judges.forEach((j, i) => lineCount.set(lensOf(j, i), (lineCount.get(lensOf(j, i)) ?? 0) + 1));
  const dimensions = dims.map((d) => {
    const rated = judges.flatMap((j, i) =>
      (j.dimensionScores ?? []).filter((s) => s.id === d.id).map((s) => ({ score: s.score, share: 1 / (lineCount.get(lensOf(j, i)) ?? 1) })),
    );
    const scores = rated.map((r) => r.score);
    const avg = scores.length ? rated.reduce((a, r) => a + r.score * r.share, 0) / rated.reduce((a, r) => a + r.share, 0) : 0;
    // inter-judge dispersion: a consensual 3.0 and a 1-vs-5 split must not read the same
    const spread = scores.length > 1 ? Number((Math.max(...scores) - Math.min(...scores)).toFixed(2)) : 0;
    return { id: d.id, name: d.name, weight: d.weight, score: Number(avg.toFixed(2)), spread };
  });
  const totalWeight = dimensions.reduce((a, b) => a + b.weight, 0) || 1;
  const weighted = dimensions.reduce((a, b) => a + (b.score / 5) * b.weight, 0) / totalWeight;
  const overall = Math.round(weighted * 100);
  const bar = cfg.meetsBar ?? MEETS_BAR;
  const avgSpread = dimensions.length ? dimensions.reduce((a, b) => a + (b.spread ?? 0), 0) / dimensions.length : 0;
  // Agreement is inter-judge dispersion — undefined for a lone panel (a single
  // judge has spread 0 everywhere, which the formula would read as full 1.0
  // consensus). Guard on the panel size, mirroring `judgesIndependent` below;
  // the multi-judge formula is unchanged.
  const agreement = judges.length > 1 ? Number((1 - avgSpread / 5).toFixed(2)) : undefined;

  const liveP0 = (doc.findings ?? []).some((f) => f.status !== "dismissed" && f.kind !== "opportunity" && f.severity === "P0");
  const judgeSaysNo = judges.length > 0 && judges.some((j) => j.meetsExpectations === false);
  // Judge calibration (references/calibration-run.json): a panel with zero
  // passed calibrations cannot green-light the verdict — its scale is untrusted.
  // The pass is re-derived from the fixture scores (isCalibrated), so a judge
  // that merely claims `passed: true` does not lift the veto.
  const calibrated = judges.filter((j) => isCalibrated(j.calibration)).length;
  const judgesCalibrated = judges.length ? `${calibrated}/${judges.length}` : undefined;
  const calibrationVeto = judges.length > 0 && calibrated === 0;
  // Agreement assumes an independent panel: when every line carries the same
  // author, high agreement is self-consistency, not consensus — flag it.
  const authors = judges.map((j) => j.author).filter((a): a is string => typeof a === "string" && a.length > 0);
  const judgesIndependent = judges.length > 1 && authors.length === judges.length ? new Set(authors).size > 1 : undefined;
  // A planned judge that crashed leaves no line, and a missing line reads exactly
  // like a smaller panel. Any single "no" caps the verdict, so an absent judge
  // may be the dissent: the panel cannot green-light until it is complete, or
  // until the cut is owned in runs/budget.md. The cut excuses the judges it
  // names a number for, not the others.
  const expected = cfg.panel?.length;
  const lenses = lineCount.size;
  const missingFrom = (planned: number | undefined) => (planned !== undefined && judges.length > 0 ? Math.max(0, planned - lenses) : 0);
  const missingJudges = missingFrom(expected);
  const panelVeto = missingFrom(expected !== undefined && opts.panelCut !== undefined ? Math.min(expected, opts.panelCut) : expected) > 0;
  const meetsBase = !liveP0 && !judgeSaysNo && !calibrationVeto && !panelVeto;
  const meetsExpectations = meetsBase && overall >= bar;

  // Verdict stability: nudge each weight by ±0.05 (renormalized, like the real
  // scoring) and record every dimension whose nudge flips meetsExpectations.
  const overallWith = (dimId: string, delta: number): number => {
    const ws = dimensions.map((x) => ({ w: Math.max(0, x.weight + (x.id === dimId ? delta : 0)), s: x.score }));
    const tot = ws.reduce((a, b) => a + b.w, 0) || 1;
    return Math.round((ws.reduce((a, b) => a + (b.s / 5) * b.w, 0) / tot) * 100);
  };
  const flips = dimensions.filter((d) => [0.05, -0.05].some((delta) => (meetsBase && overallWith(d.id, delta) >= bar) !== meetsExpectations)).map((d) => d.id);
  const sensitivity = { robust: flips.length === 0, flips };
  const reason = liveP0
    ? "an unresolved P0 finding caps meets-expectations at false"
    : judgeSaysNo
      ? "a judge ruled it does not meet expectations"
      : calibrationVeto
        ? "no judge passed calibration on the golden fixture — an uncalibrated panel cannot green-light the verdict"
        : panelVeto
          ? `${missingJudges} of ${expected} planned judges left no verdict in judges.jsonl (one lens = one judge) — dispatch the missing judge(s), or record the cut in runs/budget.md as "judges: ${expected} lenses -> <kept>"`
          : overall < bar
            ? `weighted score ${overall} is below the ${bar} bar`
            : `no P0, judges agree, score ${overall} >= ${bar}`;
  return {
    overall,
    maxScore: 100,
    meetsExpectations,
    bar,
    dimensions,
    judges: judges.length,
    ...(missingJudges ? { judgesExpected: expected } : {}),
    ...(agreement !== undefined ? { agreement } : {}),
    reason,
    sensitivity,
    ...(judgesCalibrated ? { judgesCalibrated } : {}),
    ...(judgesIndependent !== undefined ? { judgesIndependent } : {}),
  };
}

// "judges: 3 lenses -> 2", the bullet eval.workflow.mjs writes: the number after
// the arrow is the size of the panel that was kept. Prose without that number
// does not say how many judges are excused, so it excuses none.
const JUDGE_CUT_RE = /\bjudges?\b.*?(?:->|→)\s*(\d+)/i;
export const isJudgeCut = (line: string): boolean => JUDGE_CUT_RE.test(line);
function recordedPanel(runDir: string): number | undefined {
  const p = join(runDir, "runs", "budget.md");
  if (!exists(p)) return undefined;
  const kept = readText(p)
    .split("\n")
    .map((l) => JUDGE_CUT_RE.exec(l)?.[1])
    .filter((n) => n !== undefined)
    .map(Number);
  return kept.length ? Math.min(...kept) : undefined;
}

// Findings whose severity can be trusted: an unknown one could hide a P0.
export function readRatedFindings(runDir: string): FindingsDoc {
  if (!exists(join(runDir, "findings.json")))
    throw new Error("no findings.json — the verdict depends on the live P0 findings; run the Findings stage and `check` first");
  const doc = readFindings(runDir);
  for (const f of doc.findings)
    if (f.status !== "dismissed" && !VALID_SEVERITIES.includes(f.severity))
      throw new Error(
        `${join(runDir, "findings.json")}: ${f.id ?? "a finding"} has severity ${JSON.stringify(f.severity)} (expected P0|P1|P2) — run \`check\` and repair it first`,
      );
  return doc;
}

export function scoreRun(runDir: string): Scorecard {
  const cfg = readJson<EvalConfig>(join(runDir, "eval.config.json"));
  const judges = readJudges(runDir);
  // A 0-judge panel must never quietly become a plausible 0/100 scorecard.
  if (!judges.length) throw new Error("no judge verdicts in judges.jsonl — the Judge phase has not run; dispatch judges (agents/judge.md) first");
  // A live P0 caps the verdict, so a findings record that is absent or unreadable
  // must stop the score: read as "no findings", it would lift that cap.
  const doc = readRatedFindings(runDir);
  const sc = computeScore(cfg, judges, doc, { panelCut: recordedPanel(runDir) });
  if (cfg.provenance) sc.provenance = cfg.provenance;
  // A one-shot scorecard is indicative (single pass, usually a self-judge) —
  // stamp it so trends and comparisons can tell the two rigor levels apart.
  if (cfg.oneshot) sc.oneshot = true;
  sc.scoredAt = new Date().toISOString();
  writeJson(join(runDir, "scorecard.json"), sc);
  return sc;
}

// One committed JSONL line per scored run. Run directories are gitignored;
// the ledger is where the score trend (58 → 81 → …) survives the working tree.
export interface HistoryEntry {
  scoredAt: string;
  commit?: string;
  overall: number;
  meetsExpectations: boolean;
  bar: number;
  agreement?: number;
  counts: { p0: number; p1: number; p2: number; opps: number };
  // Protocol/rubric version the run was scored under — lets `history` warn when
  // a trend spans incompatible revisions (scores are not directly comparable).
  protocol?: string;
  rubric?: string;
  oneshot?: boolean; // single-pass indicative run — filter these when reading the trend
}

export function appendHistory(runDir: string, file: string): HistoryEntry {
  const scPath = join(runDir, "scorecard.json");
  if (!exists(scPath)) throw new Error("no scorecard.json — run `score --run <run>` first, then --history");
  const sc = readJson<Scorecard>(scPath);
  const doc = readFindings(runDir);
  const live = (doc.findings ?? []).filter((f) => f.status !== "dismissed");
  const commit = sc.provenance?.targetGit?.commit;
  const protocol = sc.provenance?.protocolVersion;
  const rubric = sc.provenance?.rubricVersion;
  const entry: HistoryEntry = {
    scoredAt: sc.scoredAt ?? new Date().toISOString(),
    ...(commit ? { commit } : {}),
    overall: sc.overall,
    meetsExpectations: sc.meetsExpectations,
    bar: sc.bar,
    agreement: sc.agreement,
    counts: {
      p0: live.filter((f) => f.kind !== "opportunity" && f.severity === "P0").length,
      p1: live.filter((f) => f.kind !== "opportunity" && f.severity === "P1").length,
      p2: live.filter((f) => f.kind !== "opportunity" && f.severity === "P2").length,
      opps: live.filter((f) => f.kind === "opportunity").length,
    },
    ...(protocol ? { protocol } : {}),
    ...(rubric ? { rubric } : {}),
    ...(sc.oneshot ? { oneshot: true } : {}),
  };
  mkdirSync(dirname(file), { recursive: true });
  // An editor or a merge may have left the last line open: glued to it, this entry
  // would make both unreadable.
  const open = exists(file) && /[^\n]$/.test(readText(file));
  appendFileSync(file, `${open ? "\n" : ""}${JSON.stringify(entry)}\n`);
  return entry;
}

// The stable default ledger location for a run. Anchored to the TARGET repo's
// git root (so successive invocations from arbitrary cwds append to ONE ledger,
// not a directory-fragmented pile — see FIX-015); when the target is not inside
// a git repo, there is no canonical repo to anchor to, so we fall back to cwd.
function targetGitRoot(dir: string): string | null {
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

export function defaultLedgerPath(runDir: string): string {
  const cfg = readJson<EvalConfig>(join(runDir, "eval.config.json"));
  const targetAbs = resolveTargetAbs(cfg.targetAbs, cfg.target, runDir);
  const base = targetGitRoot(targetAbs) ?? process.cwd();
  return join(base, "evals", "history.jsonl");
}

// Read the score-trend ledger back (the inverse of appendHistory). A missing
// ledger is not an error — it just means no run has recorded a trend yet.
// A corrupt line never crashes the reader; its number goes to `corrupt` so the
// caller can say that a run is missing from the trend.
export function readHistory(file: string, corrupt: number[] = []): HistoryEntry[] {
  if (!exists(file)) return [];
  const out: HistoryEntry[] = [];
  readText(file)
    .split("\n")
    .forEach((l, i) => {
      if (!l.trim()) return;
      try {
        out.push(JSON.parse(l) as HistoryEntry);
      } catch {
        corrupt.push(i + 1);
      }
    });
  return out;
}

// A compact human trend: one row per scored run (date · short sha · overall vs
// bar · verdict · Δ from the previous run · finding counts · agreement), plus a
// warning when the entries span incompatible protocol/rubric versions.
export function formatHistory(entries: HistoryEntry[], file: string): string {
  const lines = [`history  ${file}  (${entries.length} run${entries.length === 1 ? "" : "s"})`];
  let prev: number | undefined;
  for (const e of entries) {
    const when = (e.scoredAt ?? "").slice(0, 10) || "----------";
    const sha = e.commit ? e.commit.slice(0, 7) : "-------";
    const verdict = e.meetsExpectations ? "MEETS" : "below";
    const delta = prev === undefined ? "" : ` (${e.overall - prev >= 0 ? "+" : ""}${e.overall - prev})`;
    const c = e.counts ?? { p0: 0, p1: 0, p2: 0, opps: 0 };
    // A lone-judge (or agreement-less) run prints "agr —" rather than nothing, so
    // an absent inter-judge agreement is never mistaken for full consensus.
    const agr = ` · agr ${e.agreement !== undefined ? e.agreement : "—"}`;
    lines.push(`  ${when}  ${sha}  ${String(e.overall).padStart(3)}/${e.bar} ${verdict}${delta}  P0/P1/P2 ${c.p0}/${c.p1}/${c.p2} · opp ${c.opps}${agr}`);
    prev = e.overall;
  }
  const protocols = new Set(entries.map((e) => e.protocol).filter((v): v is string => !!v));
  const rubrics = new Set(entries.map((e) => e.rubric).filter((v): v is string => !!v));
  if (protocols.size > 1 || rubrics.size > 1)
    lines.push(
      `  ! entries span multiple versions (protocol ${[...protocols].join("/") || "?"}, rubric ${[...rubrics].join("/") || "?"}) — scores across a version bump are not directly comparable`,
    );
  return lines.join("\n");
}

export function formatScore(sc: Scorecard): string {
  const head = `${sc.meetsExpectations ? "MEETS" : "BELOW"} expectations — ${sc.overall}/100 (${sc.judges}${sc.judgesExpected ? ` of ${sc.judgesExpected}` : ""} judge${sc.judges === 1 && !sc.judgesExpected ? "" : "s"}${sc.judgesCalibrated ? `, ${sc.judgesCalibrated} calibrated` : ""})`;
  const lines = [head, ...sc.dimensions.map((d) => `  ${d.score.toFixed(1)}/5  ${d.name} (w=${d.weight})`), `  -> ${sc.reason}`];
  if (sc.sensitivity) {
    lines.push(
      sc.sensitivity.robust
        ? "  weights: verdict robust to ±0.05 shifts"
        : `  weights: verdict flips under a ±0.05 shift of ${sc.sensitivity.flips.join(", ")}`,
    );
  }
  if (sc.judgesIndependent === false) lines.push("  panel: single-author — agreement is self-consistency, not independence");
  if (sc.provenance) {
    const p = sc.provenance;
    const sha = p.targetGit ? ` · target ${p.targetGit.commit.slice(0, 7)}${p.targetGit.dirty ? "*" : ""}` : "";
    lines.push(`  engine ${p.engineVersion} · protocol ${p.protocolVersion} · rubric ${p.rubricVersion}${sha}`);
  }
  return lines.join("\n");
}
