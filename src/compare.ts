import { join } from "node:path";
import { readRatedFindings } from "./score.js";
import type { EvalConfig, Finding, Provenance, Scorecard } from "./types.js";
import { MEETS_BAR } from "./types.js";
import { exists, parseEvidenceRef, provLine, readJson, SEV_ORDER, titleKey, writeText } from "./util.js";

interface Side {
  findings: Finding[];
  score: Scorecard | null;
  hasFindings: boolean;
  cfg: EvalConfig | null;
}

function load(dir: string): Side {
  // A mistyped or empty directory must not read as "a run with no findings":
  // every finding of the other side would be reported as resolved.
  if (!exists(join(dir, "eval.config.json")) && !exists(join(dir, "findings.json")))
    throw new Error(`${dir} is not an ultraeval run (no eval.config.json, no findings.json)`);
  // A record of another shape is broken, not empty: it would resolve every finding
  // of the other side, and a score that is not a number never compares as lower.
  const findings = exists(join(dir, "findings.json")) ? readRatedFindings(dir).findings : [];
  for (const f of findings) if (typeof f.title !== "string") throw new Error(`${dir}/findings.json: ${f.id ?? "a finding"} has no title`);
  const score = exists(join(dir, "scorecard.json")) ? readJson<Scorecard>(join(dir, "scorecard.json")) : null;
  if (score && !(Number.isFinite(score.overall) && typeof score.meetsExpectations === "boolean"))
    throw new Error(`${dir}/scorecard.json has no usable score — run \`score --run ${dir}\` again`);
  const cfg = exists(join(dir, "eval.config.json")) ? readJson<EvalConfig>(join(dir, "eval.config.json")) : null;
  return { findings, score, hasFindings: exists(join(dir, "findings.json")), cfg };
}

// Findings are matched across runs by kind+title (ids differ between runs)…
const key = (f: Finding) => `${f.kind ?? "defect"}:${titleKey(f.title)}`;

// …with a secondary evidence fingerprint (kind + sorted target refs, line spec
// included) so a mere retitle is not miscounted as one resolved + one
// introduced. Line-level precision matters: two different findings often share
// a hotspot file; if lines shifted between runs the fingerprint just misses and
// degrades safely to resolved+introduced.
function targetRefOf(ref: string): string | null {
  const p = parseEvidenceRef(ref);
  // Keep the :line (pathWithLine) — line precision is what makes the fingerprint
  // distinguish two findings that share a hotspot file.
  return p.isTargetRef ? p.pathWithLine : null;
}
function fingerprint(f: Finding): string | null {
  const refs = [...new Set((f.evidence ?? []).map((e) => targetRefOf(e.ref)).filter((x): x is string => !!x))].sort();
  return refs.length ? `${f.kind ?? "defect"}:${refs.join(",")}` : null;
}

// A score delta only means something when both runs were scored the same way.
function comparabilityWarnings(base: Side, cur: Side): string[] {
  const warnings: string[] = [];
  if (!base.cfg || !cur.cfg) return warnings; // legacy side — nothing to compare against
  const rubric = (cfg: EvalConfig) => JSON.stringify((cfg.dimensions ?? []).map((d) => [d.id, d.weight]));
  if (rubric(base.cfg) !== rubric(cur.cfg)) warnings.push("rubrics differ (dimension ids/weights) — scores are not directly comparable");
  // meetsExpectations is `overall >= the run's OWN bar` (init --bar). Two runs
  // scored against different bars can show a zero delta while the verdict
  // flipped, so the raw score delta is not the whole story — same class as a
  // rubric change reading as a quality change.
  const barOf = (cfg: EvalConfig) => cfg.meetsBar ?? MEETS_BAR;
  if (barOf(base.cfg) !== barOf(cur.cfg))
    warnings.push(`meets-expectations bars differ (${barOf(base.cfg)} → ${barOf(cur.cfg)}) — the same score can flip the verdict across these runs`);
  const bp = base.cfg.provenance;
  const cp = cur.cfg.provenance;
  if (bp && cp) {
    if (bp.protocolVersion !== cp.protocolVersion)
      warnings.push(`protocol versions differ (${bp.protocolVersion} → ${cp.protocolVersion}) — score delta is not comparable across protocol versions`);
    if (bp.rubricVersion !== cp.rubricVersion)
      warnings.push(`rubric versions differ (${bp.rubricVersion} → ${cp.rubricVersion}) — score delta is not comparable across rubric versions`);
    // A scorecard keeps the rigor it was made with: `plan` turns a one-shot run into a
    // full one, not the score it already has.
    const profileOf = (side: Side, p: Provenance) => (side.score?.oneshot ? "oneshot" : (p.profile ?? "full"));
    // Profile mismatch is the one caveat --gate refuses outright (gateFailures
    // keys on this exact phrase): a single-pass indicative read cannot gate —
    // or be gated by — the normed full pipeline.
    if (profileOf(base, bp) !== profileOf(cur, cp))
      warnings.push("one-shot vs full-pipeline comparison — the two runs have different rigor; the delta is indicative only");
    if (JSON.stringify(bp.scope ?? []) !== JSON.stringify(cp.scope ?? []))
      warnings.push(
        `file scopes differ (${(bp.scope ?? []).join(", ") || "unscoped"} → ${(cp.scope ?? []).join(", ") || "unscoped"}) — the runs judged different subsets of the target`,
      );
  }
  return warnings;
}

export interface CompareResult {
  scoreDelta: number | null;
  resolved: Finding[]; // present-and-live in base, gone/dismissed in current
  introduced: Finding[]; // new in current
  retitled: { from: Finding; to: Finding }[]; // same evidence fingerprint, new title
  worsened: { from: Finding; to: Finding }[]; // same finding (title or evidence), worse severity
  verdictLost: boolean; // met expectations in base, no longer does under the same bar
  unmeasured: string[]; // sides with no findings or no score — nothing to gate on
  warnings: string[]; // comparability caveats — surface them with the delta
  md: string;
}

// The CI regression gate: a comparison fails when quality regressed.
export function gateFailures(r: CompareResult): string[] {
  const fails: string[] = [];
  // Ungateable pairing (comparabilityWarnings stamps this exact phrase): a
  // one-shot run and a full run measure with different rigor — refuse the gate.
  if (r.warnings.some((w) => w.includes("one-shot vs full-pipeline")))
    fails.push("one-shot vs full-pipeline comparison is not gateable — rerun both sides at the same rigor");
  // A run that produced nothing has no regression to show; that is not a pass.
  for (const u of r.unmeasured) fails.push(u);
  if (r.scoreDelta !== null && r.scoreDelta < 0) fails.push(`score dropped by ${-r.scoreDelta}`);
  const p0 = r.introduced.filter((f) => f.kind !== "opportunity" && f.severity === "P0");
  if (p0.length) fails.push(`introduced P0 defect(s): ${p0.map((f) => f.title).join("; ")}`);
  if (r.worsened.length) fails.push(`severity worsened: ${r.worsened.map((p) => `${p.from.severity}→${p.to.severity} ${p.to.title}`).join("; ")}`);
  if (r.verdictLost) fails.push("the verdict went from meets to below expectations");
  return fails;
}

const bySeverity = (a: Finding, b: Finding): number => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9);

export function compareRuns(baseDir: string, newDir: string): CompareResult {
  const base = load(baseDir);
  const cur = load(newDir);
  const liveBase = base.findings.filter((f) => f.status !== "dismissed");
  const liveCur = cur.findings.filter((f) => f.status !== "dismissed");
  // One finding answers one finding: of two that share a title, the second is new.
  // Same evidence first, then whichever is left, most severe first.
  const left = { base: [...liveBase].sort(bySeverity), cur: [...liveCur].sort(bySeverity) };
  for (const same of [(f: Finding) => `${key(f)}\n${fingerprint(f) ?? ""}`, key])
    left.base = left.base.filter((f) => {
      const i = left.cur.findIndex((g) => same(g) === same(f));
      if (i >= 0) left.cur.splice(i, 1);
      return i < 0;
    });
  let resolved = liveBase.filter((f) => left.base.includes(f));
  let introduced = liveCur.filter((f) => left.cur.includes(f));
  const retitled: { from: Finding; to: Finding }[] = [];
  const introducedLeft = [...introduced];
  const resolvedLeft: Finding[] = [];
  for (const f of resolved) {
    const fp = fingerprint(f);
    const match = fp ? introducedLeft.find((g) => fingerprint(g) === fp) : undefined;
    if (match) {
      retitled.push({ from: f, to: match });
      introducedLeft.splice(introducedLeft.indexOf(match), 1);
    } else resolvedLeft.push(f);
  }
  resolved = resolvedLeft;
  introduced = introducedLeft;
  // A finding both runs have is neither introduced nor resolved, so its severity is
  // looked at here. Findings sharing one title are compared at their worst.
  const worst = (fs: Finding[]) => new Map([...fs].sort((a, b) => bySeverity(b, a)).map((f) => [key(f), f]));
  const worstBase = worst(liveBase);
  const worsened = [...[...worst(liveCur)].flatMap(([k, to]) => (worstBase.has(k) ? [{ from: worstBase.get(k) as Finding, to }] : [])), ...retitled].filter(
    (p) => p.to.kind !== "opportunity" && (SEV_ORDER[p.to.severity] ?? 9) < (SEV_ORDER[p.from.severity] ?? 9),
  );
  const verdictLost =
    !!base.score?.meetsExpectations && cur.score?.meetsExpectations === false && (base.score.bar ?? MEETS_BAR) === (cur.score.bar ?? MEETS_BAR);
  const scoreDelta = base.score && cur.score ? cur.score.overall - base.score.overall : null;
  const warnings = comparabilityWarnings(base, cur);
  const unmeasured: string[] = [];
  for (const [name, side] of [
    ["base", base],
    ["current", cur],
  ] as const) {
    if (!side.hasFindings) unmeasured.push(`${name} run has no findings.json — its findings are unknown, not absent`);
    if (!side.score) unmeasured.push(`${name} run has no scorecard.json — run \`score\` on it first`);
  }

  const line = (f: Finding) => `- ${f.kind === "opportunity" ? "opp" : f.severity} · ${f.title}`;
  const scoreLine =
    base.score && cur.score
      ? `Score: ${base.score.overall} → ${cur.score.overall} (${(scoreDelta ?? 0) >= 0 ? "+" : ""}${scoreDelta}) · meets-expectations ${base.score.meetsExpectations} → ${cur.score.meetsExpectations}`
      : "Score: (one or both runs have no scorecard.json)";
  const warningBlock = warnings.length ? `\n${warnings.map((w) => `> **⚠ ${w}**`).join("\n")}\n` : "";
  // Test-retest: at constant target commit the delta measures judge variance,
  // not target change — surface it as a stability reading.
  const baseCommit = base.cfg?.provenance?.targetGit?.commit;
  const curCommit = cur.cfg?.provenance?.targetGit?.commit;
  const stabilityLine =
    base.score && cur.score && baseCommit && curCommit && baseCommit === curCommit
      ? `\nStability (same target commit ${baseCommit.slice(0, 7)}): |Δoverall| = ${Math.abs(scoreDelta ?? 0)} · agreement ${base.score.agreement ?? "—"} → ${cur.score.agreement ?? "—"}`
      : "";
  // Same code on both sides: a finding only one run has was found late or missed,
  // it was not introduced or fixed by a change.
  const dirty = base.cfg?.provenance?.targetGit?.dirty || cur.cfg?.provenance?.targetGit?.dirty;
  const sameCode =
    baseCommit && baseCommit === curCommit && !dirty && (introduced.length || resolved.length)
      ? `\n> Both runs evaluated the same commit ${baseCommit.slice(0, 7)}: what is listed below as resolved or introduced is a difference between the evaluations, not between two versions of the target.\n`
      : "";
  const md = `# Comparison — base \`${baseDir}\` → current \`${newDir}\`

- base: ${provLine(base.cfg?.provenance, "no provenance (legacy run)")}
- current: ${provLine(cur.cfg?.provenance, "no provenance (legacy run)")}

${scoreLine}${stabilityLine}
${warningBlock}${sameCode}
## Resolved since base (${resolved.length})

${resolved.map(line).join("\n") || "- none"}

## Introduced in current (${introduced.length})

${introduced.map(line).join("\n") || "- none"}

## Severity worsened (${worsened.length})

${worsened.map((p) => `- ${p.from.severity} → ${p.to.severity} · ${p.to.title}`).join("\n") || "- none"}

## Retitled (same evidence, new title) (${retitled.length})

${retitled.map((p) => `- ${p.from.title} → ${p.to.title}`).join("\n") || "- none"}
`;
  return { scoreDelta, resolved, introduced, retitled, worsened, verdictLost, unmeasured, warnings, md };
}

export function runCompare(baseDir: string, newDir: string, outDir: string): CompareResult {
  const r = compareRuns(baseDir, newDir);
  writeText(join(outDir, "COMPARE.md"), r.md);
  return r;
}
