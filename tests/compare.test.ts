import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compareRuns, gateFailures } from "../src/compare.js";

const tmps: string[] = [];

function runDir(findings: unknown[], overall?: number): string {
  const d = mkdtempSync(join(tmpdir(), "ue-cmp-"));
  tmps.push(d);
  writeFileSync(join(d, "findings.json"), JSON.stringify({ findings }));
  if (overall !== undefined) {
    writeFileSync(
      join(d, "scorecard.json"),
      JSON.stringify({ overall, maxScore: 100, meetsExpectations: overall >= 80, dimensions: [], judges: 1, reason: "x" }),
    );
  }
  return d;
}

afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

const f = (title: string, ref = "a:1") => ({ id: "F1", severity: "P1", title, statement: "s", evidence: [{ ref }], status: "confirmed" });

function withConfig(dir: string, dimensions: any[], provenance?: any, extra: Record<string, unknown> = {}): string {
  writeFileSync(
    join(dir, "eval.config.json"),
    JSON.stringify({
      target: "t",
      targetAbs: "/t",
      kind: "codebase",
      category: "library",
      dimensions,
      version: "1.0.0",
      ...(provenance ? { provenance } : {}),
      ...extra,
    }),
  );
  return dir;
}

const dims = [{ id: "correctness", name: "Correctness", weight: 0.5, whatPerfectLooksLike: "x" }];
const prov = (over: Record<string, unknown> = {}) => ({
  engineVersion: "1.0.0",
  protocolVersion: "1",
  rubricVersion: "1",
  createdAt: "2026-01-01T00:00:00.000Z",
  mode: "audit",
  kind: "codebase",
  category: "library",
  dimensionsHash: "aaaaaaaaaaaa",
  targetGit: { commit: "a".repeat(40), dirty: false },
  ...over,
});

describe("compare — profile/scope comparability", () => {
  it("warns on a one-shot vs full comparison, and --gate hard-fails it", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov({ profile: "oneshot" }));
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).toMatch(/one-shot/);
    expect(gateFailures(r).join(" ")).toMatch(/one-shot/);
  });

  it("--gate still refuses the score of a one-shot run once `plan` upgraded it", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov()); // plan cleared the profile
    const card = JSON.parse(readFileSync(join(cur, "scorecard.json"), "utf8"));
    writeFileSync(join(cur, "scorecard.json"), JSON.stringify({ ...card, oneshot: true }));
    expect(gateFailures(compareRuns(base, cur)).join(" ")).toMatch(/one-shot/);
  });

  it("warns when the two runs declare different file scopes (not gateable info, just a caveat)", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov({ scope: ["src/domain/**"] }));
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).toMatch(/scope/);
    expect(gateFailures(r)).toEqual([]);
  });

  // meetsExpectations is `overall >= the run's own bar`, and `init --bar` sets
  // that bar per run. So an unchanged `overall` across two different bars can
  // flip the verdict while the delta reads 0 — the exact "a config change reads
  // as a quality change" failure the other comparability warnings exist to stop.
  it("warns when the two runs were scored against different meets-expectations bars", () => {
    const base = withConfig(runDir([f("bug A")], 85), dims, prov(), { meetsBar: 90 });
    const cur = withConfig(runDir([f("bug A")], 85), dims, prov(), { meetsBar: 80 });
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).toMatch(/bar/i);
    expect(r.warnings.join(" ")).toMatch(/90/);
    expect(r.warnings.join(" ")).toMatch(/80/);
  });

  it("treats an absent meetsBar as the default bar, so a default-vs-default pair is silent", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov(), { meetsBar: 80 });
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).not.toMatch(/bar/i);
  });

  it("two one-shot runs compare without a profile warning", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov({ profile: "oneshot" }));
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov({ profile: "oneshot" }));
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).not.toMatch(/one-shot/);
    expect(gateFailures(r)).toEqual([]);
  });
});

describe("compare — two eval runs", () => {
  it("reports score delta, resolved and introduced findings", () => {
    const base = runDir([f("bug A", "a:1"), f("bug B", "a:2")], 70);
    const cur = runDir([f("bug B", "a:2"), f("bug C", "a:3")], 85);
    const r = compareRuns(base, cur);
    expect(r.scoreDelta).toBe(15);
    expect(r.resolved.map((x) => x.title)).toEqual(["bug A"]);
    expect(r.introduced.map((x) => x.title)).toEqual(["bug C"]);
  });

  it("score delta is null when a scorecard is missing", () => {
    expect(compareRuns(runDir([]), runDir([], 90)).scoreDelta).toBeNull();
  });

  it("prints a stability line when both runs share the same target commit (test-retest)", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov());
    const r = compareRuns(base, cur);
    expect(r.md).toMatch(/stability/i);
    expect(r.md).toMatch(/\|Δoverall\| = 4/);
  });

  it("says that new findings on the same commit are not a change of the target", () => {
    const base = withConfig(runDir([f("a")], 70), dims, prov());
    const cur = withConfig(runDir([f("a"), f("late find", "b:2")], 60), dims, prov());
    expect(compareRuns(base, cur).md).toMatch(/same commit aaaaaaa: .* not between two versions of the target/);
    const edited = withConfig(runDir([f("late find", "b:2")], 60), dims, prov({ targetGit: { commit: "a".repeat(40), dirty: true } }));
    expect(compareRuns(base, edited).md).not.toMatch(/same commit/);
  });

  it("prints no stability line when the target commits differ", () => {
    const base = withConfig(runDir([f("bug A")], 80), dims, prov());
    const cur = withConfig(runDir([f("bug A")], 84), dims, prov({ targetGit: { commit: "b".repeat(40), dirty: false } }));
    expect(compareRuns(base, cur).md).not.toMatch(/stability/i);
  });
});

describe("compare — evidence fingerprint matching", () => {
  it("a retitled finding with the same evidence files is reported as retitled, not resolved+introduced", () => {
    const base = runDir([{ ...f("SQL injection in /u"), evidence: [{ ref: "src/app.js:3" }, { ref: "run:runs/core.md#L2" }] }], 70);
    const cur = runDir([{ ...f("SQLi via req.query.id in /u"), evidence: [{ ref: "src/app.js:3" }] }], 75);
    const r = compareRuns(base, cur);
    expect(r.resolved).toEqual([]);
    expect(r.introduced).toEqual([]);
    expect(r.retitled.length).toBe(1);
    expect(r.retitled[0]?.from.title).toBe("SQL injection in /u");
    expect(r.retitled[0]?.to.title).toBe("SQLi via req.query.id in /u");
    expect(r.md).toMatch(/Retitled/);
  });

  it("different evidence files still count as resolved + introduced", () => {
    const base = runDir([{ ...f("bug A"), evidence: [{ ref: "src/a.js:1" }] }], 70);
    const cur = runDir([{ ...f("bug B"), evidence: [{ ref: "src/b.js:1" }] }], 75);
    const r = compareRuns(base, cur);
    expect(r.resolved.length).toBe(1);
    expect(r.introduced.length).toBe(1);
    expect(r.retitled).toEqual([]);
  });
});

describe("compare — CI regression gate", () => {
  it("gate fails when the score drops", () => {
    const base = runDir([f("a")], 80);
    const cur = runDir([f("a")], 70);
    const r = compareRuns(base, cur);
    expect(gateFailures(r).join(" ")).toMatch(/score/);
  });

  it("gate fails when a new P0 defect is introduced", () => {
    const base = runDir([], 80);
    const cur = runDir([{ ...f("new disaster"), severity: "P0" }], 85);
    const r = compareRuns(base, cur);
    expect(gateFailures(r).join(" ")).toMatch(/P0/);
  });

  it("gate fails when a second P0 shares the title of a known one", () => {
    const p0 = (ref: string) => ({ ...f("Unchecked input", ref), severity: "P0" });
    const r = compareRuns(runDir([p0("a.js:1")], 70), runDir([p0("b.js:9"), p0("a.js:1")], 70));
    expect(r.introduced.map((x) => x.evidence[0]?.ref)).toEqual(["b.js:9"]);
    expect(r.resolved).toEqual([]);
    expect(gateFailures(r).join(" ")).toMatch(/introduced P0/);
    // The other way round one of the two was fixed.
    expect(compareRuns(runDir([p0("b.js:9"), p0("a.js:1")], 70), runDir([p0("a.js:4")], 70)).resolved).toHaveLength(1);
  });

  it("gate passes on an improved run with no new P0", () => {
    const base = runDir([f("a")], 70);
    const cur = runDir([], 85);
    expect(gateFailures(compareRuns(base, cur))).toEqual([]);
  });

  it("gate fails when a retitled finding escalates P1→P0 at the same evidence fingerprint (FIX-011)", () => {
    // Same cited line, new title, severity bumped P1→P0. compareRuns pairs it as
    // a retitle (not an introduction), so a gate that only inspects introduced[]
    // would silently miss the escalation and green a new-P0 PR.
    const base = runDir([{ ...f("SQLi in /u"), severity: "P1", evidence: [{ ref: "src/app.js:3" }] }], 80);
    const cur = runDir([{ ...f("SQL injection via req.query.id in /u"), severity: "P0", evidence: [{ ref: "src/app.js:3" }] }], 85);
    const r = compareRuns(base, cur);
    expect(r.retitled.length).toBe(1); // matched by fingerprint, not introduced
    expect(r.introduced).toEqual([]);
    expect(gateFailures(r).join(" ")).toMatch(/P0/); // escalation still fails the gate
  });

  it("a retitle that gets worse below P0 is named as such, not as a P0 (FIX-011)", () => {
    const base = runDir([{ ...f("bug"), severity: "P2", evidence: [{ ref: "src/app.js:3" }] }], 80);
    const cur = runDir([{ ...f("bug, clarified"), severity: "P1", evidence: [{ ref: "src/app.js:3" }] }], 85);
    const r = compareRuns(base, cur);
    expect(r.retitled.length).toBe(1);
    expect(gateFailures(r)).toEqual(["severity worsened: P2→P1 bug, clarified"]);
    expect(gateFailures(compareRuns(cur, cur))).toEqual([]);
  });

  it("gate fails when the same finding gets a worse severity, and only then", () => {
    const at = (severity: string) => runDir([{ ...f("bug A"), severity }], 85);
    const [p0, p1, p2] = ["P0", "P1", "P2"].map(at) as [string, string, string];
    expect(gateFailures(compareRuns(p1, p0)).join(" ")).toMatch(/P1→P0 bug A/);
    expect(gateFailures(compareRuns(p2, p1)).join(" ")).toMatch(/P2→P1 bug A/);
    expect(gateFailures(compareRuns(p0, p1))).toEqual([]);
    expect(compareRuns(p1, p0).md).toMatch(/P1 → P0 · bug A/);
    // A second finding under a title both runs have hides neither.
    const twice = runDir(
      [
        { ...f("bug A"), severity: "P0" },
        { ...f("bug A", "b:9"), severity: "P2" },
      ],
      85,
    );
    expect(gateFailures(compareRuns(p1, twice)).join(" ")).toMatch(/P1→P0/);
  });

  it("gate fails when the verdict is lost at an equal score", () => {
    const base = runDir([f("a")], 85);
    const cur = runDir([f("a")], 85);
    writeFileSync(join(cur, "scorecard.json"), JSON.stringify({ overall: 85, meetsExpectations: false }));
    expect(gateFailures(compareRuns(base, cur)).join(" ")).toMatch(/meets to below/);
    expect(gateFailures(compareRuns(cur, base))).toEqual([]);
  });

  it("refuses a broken record on either side instead of reading it as empty", () => {
    const good = runDir([f("a")], 80);
    const broken = (name: string, value: unknown) => {
      const d = runDir([f("a")], 80);
      writeFileSync(join(d, name), JSON.stringify(value));
      return d;
    };
    for (const [bad, why] of [
      [broken("findings.json", { error: "crash" }), /"findings" array/],
      [broken("findings.json", { findings: [{ ...f("a"), severity: "critical" }] }), /severity "critical"/],
      [broken("scorecard.json", {}), /no usable score/],
      [broken("scorecard.json", { overall: "80", meetsExpectations: true }), /no usable score/],
    ] as const) {
      expect(() => compareRuns(good, bad)).toThrow(why);
      expect(() => compareRuns(bad, good)).toThrow(why);
    }
  });
});

describe("compare — comparability & provenance", () => {
  it("warns that scores are not directly comparable when the rubrics differ", () => {
    const base = withConfig(runDir([f("a")], 70), dims);
    const cur = withConfig(runDir([f("a")], 85), [{ ...dims[0], weight: 0.9 }]);
    const r = compareRuns(base, cur);
    expect(r.warnings.join(" ")).toMatch(/not directly comparable/);
    expect(r.md).toMatch(/not directly comparable/);
  });

  it("warns when protocol or rubric versions differ between runs", () => {
    const base = withConfig(runDir([f("a")], 70), dims, prov());
    const cur = withConfig(runDir([f("a")], 85), dims, prov({ protocolVersion: "2" }));
    expect(compareRuns(base, cur).warnings.join(" ")).toMatch(/protocol/);
  });

  it("emits no comparability warning for identical rubric and versions", () => {
    const base = withConfig(runDir([f("a")], 70), dims, prov());
    const cur = withConfig(runDir([f("a")], 85), dims, prov());
    expect(compareRuns(base, cur).warnings).toEqual([]);
  });

  it("prints each side's provenance header in COMPARE.md", () => {
    const base = withConfig(runDir([f("a")], 70), dims, prov());
    const cur = withConfig(runDir([f("a")], 85), dims, prov());
    const r = compareRuns(base, cur);
    expect(r.md).toMatch(/engine 1\.0\.0 · protocol 1 · rubric 1 · target aaaaaaa/);
  });
});
