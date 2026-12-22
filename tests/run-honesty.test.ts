import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { rankBrainstorm } from "../src/brainstorm.js";
import { checkRun } from "../src/check.js";
import { commandHelp } from "../src/cli.js";
import { compareRuns, gateFailures } from "../src/compare.js";
import { initRun } from "../src/init.js";
import { planRun } from "../src/plan.js";
import { rejudgeRun } from "../src/rejudge.js";
import { formatScore, readHistory, scoreRun } from "../src/score.js";
import { writeSarif } from "../src/sarif.js";
import { buildBacklog } from "../src/backlog.js";
import { type EvalConfig, JUDGE_LENSES } from "../src/types.js";
import { readJson } from "../src/util.js";
import { applyVerdicts, formatVerifyReport, runVerify } from "../src/verify.js";

// A stage that crashed, was skipped or wrote garbage must never read as a good
// result. Each case below used to exit 0 (or print PASS / MEETS).

const tmps: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "ue-honest-"));
  tmps.push(d);
  return d;
};
afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

const json = (dir: string, name: string, value: unknown): void => writeFileSync(join(dir, name), JSON.stringify(value));

/** An initialized run over a one-file target. */
function initialized(): string {
  const root = tmp();
  const target = join(root, "target");
  mkdirSync(target);
  writeFileSync(join(target, "app.js"), Array.from({ length: 80 }, (_, i) => `line${i + 1}();`).join("\n"));
  return initRun({ target, out: join(root, "run"), kind: "codebase", category: "library", gitignore: false }).runDir;
}

const finding = (over: Record<string, unknown> = {}) => ({
  id: "F1",
  severity: "P1",
  title: "t",
  statement: "s",
  evidence: [{ ref: "app.js:1" }],
  status: "confirmed",
  recommendation: "r",
  ...over,
});

function judgeLine(run: string, over: Record<string, unknown> = {}): string {
  const cfg = readJson<EvalConfig>(join(run, "eval.config.json"));
  return JSON.stringify({
    lens: "correctness+grounding",
    dimensionScores: cfg.dimensions.map((d) => ({ id: d.id, score: 5 })),
    meetsExpectations: true,
    calibration: { scores: { grounding: 1, coverage: 4, docs: 2 }, passed: true },
    ...over,
  });
}
const judges = (run: string, n: number): void =>
  writeFileSync(join(run, "judges.jsonl"), Array.from({ length: n }, (_, i) => judgeLine(run, { author: `j${i}`, lens: JUDGE_LENSES[i] })).join("\n"));

describe("score — an absent findings record or judge is not a good score", () => {
  it("refuses to score without findings.json, or with one it cannot read a P0 from", () => {
    const run = initialized();
    judges(run, 1);
    expect(() => scoreRun(run)).toThrow(/no findings\.json/);
    json(run, "findings.json", { error: "agent crashed" });
    expect(() => scoreRun(run)).toThrow(/"findings" array/);
    json(run, "findings.json", { findings: [finding({ severity: "p0" })] });
    expect(() => scoreRun(run)).toThrow(/severity "p0"/);
    json(run, "findings.json", { findings: [finding()] });
    expect(scoreRun(run).meetsExpectations).toBe(true);
  });

  it("a planned judge that left no verdict keeps meets-expectations false, and is named", () => {
    const run = initialized();
    planRun(run, "/abs/ultraeval.mjs");
    json(run, "findings.json", { findings: [] });
    judges(run, 2);
    const partial = scoreRun(run);
    expect(partial.meetsExpectations).toBe(false);
    expect(partial.judgesExpected).toBe(3);
    expect(partial.reason).toMatch(/1 of 3 planned judges left no verdict/);
    expect(formatScore(partial)).toMatch(/2 of 3 judges/);
    judges(run, 3);
    const full = scoreRun(run);
    expect(full.meetsExpectations).toBe(true);
    expect(full.judgesExpected).toBeUndefined();
  });

  it("a judge cut recorded in runs/budget.md is accepted, and still shown", () => {
    const run = initialized();
    planRun(run, "/abs/ultraeval.mjs");
    json(run, "findings.json", { findings: [] });
    judges(run, 2);
    writeFileSync(join(run, "runs", "budget.md"), "# Budget coverage cuts\n- judges: 3 lenses -> 2\n");
    const sc = scoreRun(run);
    expect(sc.meetsExpectations).toBe(true);
    expect(sc.judgesExpected).toBe(3);
  });

  it("a recorded cut excuses the judges it counts, not the others", () => {
    const run = initialized();
    planRun(run, "/abs/ultraeval.mjs");
    json(run, "findings.json", { findings: [] });
    judges(run, 1);
    const budget = (text: string) => writeFileSync(join(run, "runs", "budget.md"), text);
    budget("- judges: 3 lenses -> 2\n");
    expect(scoreRun(run)).toMatchObject({ meetsExpectations: false, judgesExpected: 3 });
    // Nothing here says how many judges were dropped.
    budget("- research: 5 agents -> 1; the judges were kept\n");
    expect(scoreRun(run).meetsExpectations).toBe(false);
    budget("- judges: 3 lenses -> 1\n");
    expect(scoreRun(run).meetsExpectations).toBe(true);
  });

  it("one judge that appended its line three times is not a panel of three", () => {
    const run = initialized();
    planRun(run, "/abs/ultraeval.mjs");
    json(run, "findings.json", { findings: [] });
    writeFileSync(join(run, "judges.jsonl"), [1, 2, 3].map(() => judgeLine(run)).join("\n"));
    const sc = scoreRun(run);
    expect(sc.meetsExpectations).toBe(false);
    expect(sc.reason).toMatch(/2 of 3 planned judges/);
  });

  it("rejudge plans a full fresh panel, whatever the source run was", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [] });
    const out = join(tmp(), "run2");
    rejudgeRun(run, out, "/abs/ultraeval.mjs");
    judges(out, 1);
    expect(scoreRun(out).reason).toMatch(/2 of 3 planned judges/);
  });

  it("history reports the lines it could not read", () => {
    const file = join(tmp(), "history.jsonl");
    writeFileSync(file, '{"overall":70\n{"overall":71}\n');
    const corrupt: number[] = [];
    expect(readHistory(file, corrupt)).toHaveLength(1);
    expect(corrupt).toEqual([1]);
  });
});

describe("compare --gate — nothing measured is not 'no regression'", () => {
  it("fails when a run has no findings.json or no scorecard.json", () => {
    const base = tmp();
    const cur = tmp();
    json(base, "findings.json", { findings: [finding()] });
    json(base, "scorecard.json", { overall: 90, meetsExpectations: true });
    json(cur, "eval.config.json", { dimensions: [] });
    const fails = gateFailures(compareRuns(base, cur)).join("\n");
    expect(fails).toMatch(/current run has no findings\.json/);
    expect(fails).toMatch(/current run has no scorecard\.json/);
  });

  it("refuses a directory that is not a run", () => {
    const base = tmp();
    json(base, "findings.json", { findings: [] });
    expect(() => compareRuns(join(base, "typo"), base)).toThrow(/not an ultraeval run/);
  });
});

describe("check — an empty or shapeless findings record is said out loud", () => {
  it("fails on a findings.json without a findings array", () => {
    const run = initialized();
    json(run, "findings.json", { error: "agent crashed" });
    const r = checkRun(run);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/no "findings" array/);
  });

  it("warns that nothing was grounded when no live finding exists", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [] });
    const r = checkRun(run);
    expect(r.ok).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/no live finding recorded/);
  });
});

describe("verify — an ungraded worklist is not a pass", () => {
  const pair = (verdict: unknown) => ({ pairs: [{ claimId: "F1", evidenceRef: "app.js:1", verdict }] });
  const withFinding = (): string => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding()] });
    return run;
  };

  it("an unfilled worklist reduces to INCOMPLETE, not PASS", () => {
    const run = withFinding();
    json(run, "v.json", pair(null));
    const r = applyVerdicts(run, "v.json");
    expect(r.ok).toBe(false);
    expect(formatVerifyReport(r)).toMatch(/^INCOMPLETE/);
  });

  it("an unfilled later file does not erase a verdict", () => {
    const run = withFinding();
    json(run, "v0.json", pair("supported"));
    json(run, "v1.json", pair(null));
    const r = applyVerdicts(run, "v0.json,v1.json");
    expect(r).toMatchObject({ ok: true, supported: 1, unadjudicated: [] });
  });

  it("names a verdict word it does not know", () => {
    const run = withFinding();
    json(run, "v.json", pair("confirmed"));
    const r = applyVerdicts(run, "v.json");
    expect(r.ok).toBe(false);
    expect(formatVerifyReport(r)).toMatch(/F1 @ app\.js:1: "confirmed" is not a verdict/);
  });

  it("a later file still wins, and the replaced verdict is reported", () => {
    const run = withFinding();
    json(run, "v0.json", pair("refuted"));
    json(run, "v1.json", pair("supported"));
    const r = applyVerdicts(run, "v0.json,v1.json");
    expect(r.ok).toBe(true);
    expect(formatVerifyReport(r)).toMatch(/refuted replaced by supported/);
  });

  it("counts the pairs left out by the cap, and check repeats it", () => {
    const run = initialized();
    const evidence = Array.from({ length: 70 }, (_, i) => ({ ref: `app.js:${i + 1}` }));
    json(run, "findings.json", { findings: [finding({ evidence })] });
    const todo = runVerify(run);
    expect(todo.pairs).toHaveLength(60);
    expect(todo.beyondCap).toBe(10);
    json(run, "v.json", { pairs: todo.pairs.map((p) => ({ ...p, verdict: "supported" })) });
    applyVerdicts(run, "v.json");
    const r = checkRun(run, { semantic: true, requireVerify: true });
    expect(r.ok).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/10 cited pair\(s\) beyond the 60-pair cap/);
  });

  it("a finding wholly beyond the cap fails the gate, which says how to grade it", () => {
    const run = initialized();
    const findings = Array.from({ length: 62 }, (_, i) => finding({ id: `F${i + 1}`, title: `t${i + 1}`, evidence: [{ ref: `app.js:${i + 1}` }] }));
    json(run, "findings.json", { findings });
    const grade = (max?: number) => {
      const pairs = runVerify(run, { maxVerify: max }).pairs.map((p) => ({ ...p, verdict: "supported" }));
      json(run, "v.json", { pairs });
      applyVerdicts(run, "v.json");
      return checkRun(run, { semantic: true, requireVerify: true });
    };
    const capped = grade();
    expect(capped.ok).toBe(false);
    expect(capped.errors.join(" ")).toMatch(/verify --max-verify 62/);
    expect(capped.warnings.join(" ")).not.toMatch(/does not require one/);
    expect(grade(62).ok).toBe(true);
  });
});

describe("verify — every cited pair needs its own verdict", () => {
  const twoRefs = (): string => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding({ evidence: [{ ref: "app.js:1" }, { ref: "app.js:2" }] })] });
    return run;
  };
  const gate = (run: string) => checkRun(run, { semantic: true, requireVerify: true });

  it("a verdict without evidenceRef does not stand for several citations", () => {
    const run = twoRefs();
    json(run, "v.json", [{ claimId: "F1", verdict: "supported" }]);
    const r = applyVerdicts(run, "v.json");
    expect(r.ok).toBe(false);
    expect(formatVerifyReport(r)).toMatch(/^INCOMPLETE[\s\S]*F1 still unadjudicated — no verdict @ app\.js:1, app\.js:2/);
    expect(gate(run).ok).toBe(false);
    // The ledger's own summary is not what the gate reads.
    json(run, "VERIFY.json", { ...r, ok: true, unadjudicated: [] });
    expect(gate(run).errors.join(" ")).toMatch(/F1 @ app\.js:1, F1 @ app\.js:2/);
    // With one citation there is no doubt about what was graded.
    json(run, "findings.json", { findings: [finding()] });
    expect(applyVerdicts(run, "v.json").ok).toBe(true);
    expect(gate(run).ok).toBe(true);
  });

  it("one graded pair out of two is INCOMPLETE", () => {
    const run = twoRefs();
    json(run, "v.json", [
      { claimId: "F1", evidenceRef: "app.js:1", verdict: "supported" },
      { claimId: "F1", evidenceRef: "app.js:2", verdict: null },
    ]);
    const r = applyVerdicts(run, "v.json");
    expect(r).toMatchObject({ ok: false, unadjudicated: ["F1"], ungraded: [{ claimId: "F1", evidenceRef: "app.js:2" }] });
  });

  it("editing a claim after it was graded voids the verdict", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding()] });
    json(run, "v.json", [{ claimId: "F1", evidenceRef: "app.js:1", verdict: "supported" }]);
    applyVerdicts(run, "v.json");
    expect(gate(run).ok).toBe(true);
    json(run, "findings.json", { findings: [finding({ statement: "something else entirely" })] });
    expect(gate(run).errors.join(" ")).toMatch(/edited claim/);
  });

  it("a trap left ungraded keeps the gate closed: nobody checked the skeptic there", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding(), finding({ id: "F2", statement: "s2", evidence: [{ ref: "app.js:9" }] })] });
    const todo = runVerify(run, { honeypots: 1 });
    const grade = (trap: unknown) =>
      json(run, "v.json", { pairs: todo.pairs.map((p) => ({ ...p, verdict: ["F1", "F2"].includes(p.claimId) ? "supported" : trap })) });
    grade(null);
    const r = applyVerdicts(run, "v.json");
    expect(r.ok).toBe(false);
    expect(formatVerifyReport(r)).toMatch(/^INCOMPLETE[\s\S]*F3 is a pair of the worklist and still has no verdict/);
    expect(gate(run).errors.join(" ")).toMatch(/never graded \(F3\)/);
    grade("unsupported");
    expect(applyVerdicts(run, "v.json").ok).toBe(true);
    expect(gate(run).ok).toBe(true);
  });

  it("--require-verify alone does not pass a refuted finding", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding()] });
    json(run, "v.json", [{ claimId: "F1", evidenceRef: "app.js:1", verdict: "refuted" }]);
    applyVerdicts(run, "v.json");
    expect(checkRun(run, { requireVerify: true }).errors.join(" ")).toMatch(/F1 was refuted/);
  });
});

describe("a findings record of another shape stops every command that reads it", () => {
  it("verify, backlog, sarif and brainstorm --rank refuse it, and leave the backlog alone", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding()] });
    buildBacklog(run);
    const backlog = readFileSync(join(run, "BACKLOG.json"), "utf8");
    json(run, "v.json", []);
    json(run, "opportunities.json", []);
    json(run, "findings.json", { error: "agent crashed" });
    for (const command of [() => runVerify(run), () => applyVerdicts(run, "v.json"), () => buildBacklog(run), () => writeSarif(run), () => rankBrainstorm(run)])
      expect(command).toThrow(/"findings" array/);
    expect(readFileSync(join(run, "BACKLOG.json"), "utf8")).toBe(backlog);
  });

  it("check refuses a backlog without tasks", () => {
    const run = initialized();
    json(run, "findings.json", { findings: [finding()] });
    json(run, "BACKLOG.json", { error: "agent crashed" });
    expect(checkRun(run).errors.join(" ")).toMatch(/no "tasks" array/);
  });
});

describe("init — an existing evaluation is not taken over", () => {
  it("refuses a run that holds findings or verdicts, and allows one that holds none yet", () => {
    const run = initialized();
    const target = join(run, "..", "target");
    planRun(run, "/abs/ultraeval.mjs");
    const again = () => initRun({ target, out: run, kind: "codebase", category: "library", gitignore: false });
    expect(again).not.toThrow();
    planRun(run, "/abs/ultraeval.mjs");
    json(run, "findings.json", { findings: [] });
    const cfg = readFileSync(join(run, "eval.config.json"), "utf8");
    expect(again).toThrow(/already holds an evaluation \(findings\.json\)/);
    expect(readFileSync(join(run, "eval.config.json"), "utf8")).toBe(cfg);
  });
});

describe("brainstorm --rank", () => {
  it("reads a bare array, and refuses a file with no opportunities in it", () => {
    const run = initialized();
    json(run, "opportunities.json", [{ impact: "high", effort: "S", title: "o", statement: "s", evidence: [{ ref: "app.js:1" }] }]);
    expect(rankBrainstorm(run).added).toBe(1);
    json(run, "opportunities.json", { error: "agent crashed" });
    expect(() => rankBrainstorm(run)).toThrow(/"opportunities" array/);
  });
});

describe("<command> --help", () => {
  it("prints that command only", () => {
    const help = commandHelp("clean") ?? "";
    expect(help).toMatch(/--all removes the whole run/);
    expect(help).not.toMatch(/\n {2}mcp /);
    expect(commandHelp("score")).toMatch(/--history/);
    expect(commandHelp("nope")).toBeUndefined();
  });
});

describe("generated workflows", () => {
  it("name the judges that returned nothing", () => {
    const run = initialized();
    planRun(run, "/abs/ultraeval.mjs");
    expect(readFileSync(join(run, "eval.workflow.mjs"), "utf8")).toMatch(/judges that returned nothing/);
  });
});
