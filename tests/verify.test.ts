import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkRun } from "../src/check.js";
import { applyVerdicts, reduceVerdicts, runVerify } from "../src/verify.js";

const tmps: string[] = [];

function scaffold(findings: unknown[]): string {
  const root = mkdtempSync(join(tmpdir(), "ue-verify-"));
  tmps.push(root);
  const target = join(root, "target");
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, "app.js"), "line1\nline2\nSQL = 'select ' + id\nline4\nline5\n");
  writeFileSync(join(target, "lib.js"), "libA\nres.send(user.bio)\nlibC\n");
  const run = join(root, "run");
  mkdirSync(run, { recursive: true });
  writeFileSync(
    join(run, "eval.config.json"),
    JSON.stringify({ target: "target", targetAbs: target, kind: "codebase", category: "library", dimensions: [], version: "0.0.0" }),
  );
  writeFileSync(join(run, "findings.json"), JSON.stringify({ findings }));
  return run;
}
function verdicts(run: string, items: unknown[]): string {
  const p = join(run, "verdicts.json");
  writeFileSync(p, JSON.stringify({ pairs: items }));
  return p;
}
afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

const f1 = { id: "F1", severity: "P0", title: "SQLi", statement: "SQL built by string concatenation", evidence: [{ ref: "app.js:3" }], status: "confirmed" };
const f2 = { id: "F2", severity: "P1", title: "XSS", statement: "user bio is sent without escaping", evidence: [{ ref: "lib.js:2" }], status: "confirmed" };

describe("verify — worklist + reduce", () => {
  it("emits one pair per gradeable evidence, with a source digest", () => {
    const run = scaffold([f1]);
    const todo = runVerify(run);
    expect(todo.pairs.length).toBe(1);
    expect(todo.pairs[0]?.claimId).toBe("F1");
    expect(todo.pairs[0]?.digest).toMatch(/SQL = 'select/);
  });

  it("excludes dismissed findings from the worklist", () => {
    const run = scaffold([{ ...f1, status: "dismissed" }]);
    expect(runVerify(run).pairs.length).toBe(0);
  });

  it("a symlink escaping the target never puts outside content in the VERIFY digest (F3)", () => {
    const run = scaffold([]);
    const root = join(run, "..");
    const outside = join(root, "outside-secret.txt");
    writeFileSync(outside, "OUTSIDE-SECRET-MARKER\n");
    symlinkSync(outside, join(root, "target", "leak.js"));
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [{ ...f1, evidence: [{ ref: "leak.js:1" }, { ref: "app.js:3" }] }] }));
    const todo = runVerify(run);
    const onDisk = readFileSync(join(run, "VERIFY.md"), "utf8") + readFileSync(join(run, "VERIFY.todo.json"), "utf8");
    expect(JSON.stringify(todo)).not.toContain("OUTSIDE-SECRET-MARKER");
    expect(onDisk).not.toContain("OUTSIDE-SECRET-MARKER");
    // The lexically contained but externally pointing ref is reported, not read.
    expect(onDisk).toMatch(/unresolved/);
  });

  it("apply: a refuted verdict makes the finding fail (exit gate)", () => {
    const run = scaffold([f1]);
    runVerify(run);
    const r = applyVerdicts(run, verdicts(run, [{ claimId: "F1", evidenceRef: "app.js:3", verdict: "refuted" }]));
    expect(r.ok).toBe(false);
    expect(r.failures).toContain("F1");
  });

  it("apply: a supported verdict passes", () => {
    const run = scaffold([f1]);
    runVerify(run);
    const r = applyVerdicts(run, verdicts(run, [{ claimId: "F1", evidenceRef: "app.js:3", verdict: "supported" }]));
    expect(r.ok).toBe(true);
    expect(r.supported).toBe(1);
  });

  it("--honeypots plants deterministic trap pairs and keeps the ground truth aside", () => {
    const run = scaffold([f1, f2]);
    const todo = runVerify(run, { honeypots: 2 });
    expect(todo.pairs.length).toBe(4); // 2 real + 2 planted
    const truth = JSON.parse(readFileSync(join(run, "VERIFY.honeypots.json"), "utf8"));
    expect(truth.claimIds.length).toBe(2);
    for (const id of truth.claimIds) {
      expect(["F1", "F2"]).not.toContain(id); // no collision with real finding ids
      const pair = todo.pairs.find((p) => p.claimId === id);
      expect(pair).toBeTruthy();
      // the trap pairs one finding's claim with ANOTHER finding's evidence
      const claimOwner = [f1, f2].find((f) => f.statement === pair?.claim);
      expect(claimOwner).toBeTruthy();
      expect(claimOwner?.evidence.map((e) => e.ref)).not.toContain(pair?.evidenceRef);
    }
    const again = runVerify(run, { honeypots: 2 });
    expect(JSON.stringify(again)).toBe(JSON.stringify(todo)); // seeded, not Math.random
  });

  it("keeps verdicts written under another key when the worklist is made again", () => {
    const run = scaffold([f1]);
    const rows = runVerify(run).pairs.map((p) => ({ ...p, verdict: "supported" }));
    writeFileSync(join(run, "VERIFY.todo.json"), JSON.stringify({ verdicts: rows }));
    expect(() => applyVerdicts(run, "VERIFY.todo.json")).toThrow(/no "pairs" array/);
    const saved = runVerify(run).saved as string;
    expect(JSON.parse(readFileSync(saved, "utf8")).verdicts).toEqual(rows);
    expect(runVerify(run).saved).toBeUndefined(); // a blank worklist is still replaced
  });

  it("an old worklist applied again does not vouch for a claim edited since", () => {
    const run = scaffold([f1]);
    const file = verdicts(
      run,
      runVerify(run).pairs.map((p) => ({ ...p, verdict: "supported" })),
    );
    expect(applyVerdicts(run, file).ok).toBe(true);
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [{ ...f1, statement: "SQL is never built by string concatenation" }] }));
    const r = applyVerdicts(run, file);
    expect(r.ok).toBe(false);
    expect(r.ungraded).toEqual([{ claimId: "F1", evidenceRef: "app.js:3" }]);
    // The short documented row carries no claim: it grades the one of today.
    expect(applyVerdicts(run, verdicts(run, [{ claimId: "F1", evidenceRef: "app.js:3", verdict: "supported" }])).ok).toBe(true);
  });

  it("a trap taken out of the verdicts file is a trap nobody answered", () => {
    const run = scaffold([f1, f2]);
    const real = runVerify(run, { honeypots: 1 }).pairs.filter((p) => p.claimId !== "F3");
    const r = applyVerdicts(
      run,
      verdicts(
        run,
        real.map((p) => ({ ...p, verdict: "supported" })),
      ),
    );
    expect(r.honeypots?.ungraded).toEqual(["F3"]);
    expect(r.ok).toBe(false);
  });

  it("evidence the finding does not cite cannot support it", () => {
    const run = scaffold([f1]);
    const rows = [
      { claimId: "F1", evidenceRef: "app.js:3", verdict: "unsupported" },
      { claimId: "F1", evidenceRef: "lib.js:2", verdict: "supported" },
    ];
    const r = applyVerdicts(run, verdicts(run, rows));
    expect(r.failures).toEqual(["F1"]);
    expect(r.ok).toBe(false);
    expect(checkRun(run, { semantic: true, requireVerify: true }).ok).toBe(false);
  });

  it("forgets the traps of the worklist it replaces: a later finding takes their ids", () => {
    const run = scaffold([f1, f2]);
    runVerify(run, { honeypots: 1 }); // the trap is F3
    const f3 = { ...f2, id: "F3", title: "Unsafe default", statement: "the library exposes libC by default", evidence: [{ ref: "lib.js:3" }] };
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [f1, f2, f3] }));
    const todo = runVerify(run);
    const r = applyVerdicts(
      run,
      verdicts(
        run,
        todo.pairs.map((p) => ({ ...p, verdict: "supported" })),
      ),
    );
    expect(r.honeypots).toBeUndefined();
    expect(r.adjudicated).toBe(3);
    expect(r.ok).toBe(true);
  });

  it("a slice forgets the traps of the whole worklist and of a wider slicing, not its neighbours'", () => {
    const run = scaffold([f1, f2, { ...f1, id: "F3", evidence: [{ ref: "app.js:1" }] }, { ...f2, id: "F4", evidence: [{ ref: "lib.js:1" }] }]);
    const truth = () => readdirSync(run).filter((e) => e.startsWith("VERIFY.honeypots"));
    runVerify(run, { honeypots: 1 });
    writeFileSync(join(run, "VERIFY.honeypots.7.json"), '{"claimIds":["F12"]}');
    runVerify(run, { shards: 2, shard: 0, honeypots: 1 });
    runVerify(run, { shards: 2, shard: 1, honeypots: 1 });
    expect(truth()).toEqual(["VERIFY.honeypots.0.json", "VERIFY.honeypots.1.json"]);
  });

  it("runVerify returns the actually-planted honeypot count when planting succeeds", () => {
    const run = scaffold([f1, f2]);
    const todo = runVerify(run, { honeypots: 2 });
    expect(todo.planted).toBe(2);
  });

  it("plants 0 (and writes no ground-truth file) when the run is too small to cross-pair", () => {
    const run = scaffold([f1]); // one finding -> one gradeable pair -> nothing to cross-pair against
    const todo = runVerify(run, { honeypots: 2 });
    expect(todo.planted).toBe(0); // NOT the requested 2
    expect(existsSync(join(run, "VERIFY.honeypots.json"))).toBe(false); // no false skeptic-QC ground truth
  });

  it("apply: a complacent skeptic grading the traps supported is caught", () => {
    const run = scaffold([f1, f2]);
    const todo = runVerify(run, { honeypots: 2 });
    const all = todo.pairs.map((p) => ({ claimId: p.claimId, evidenceRef: p.evidenceRef, verdict: "supported" }));
    const r = applyVerdicts(run, verdicts(run, all));
    expect(r.honeypots?.planted).toBe(2);
    expect(r.honeypots?.caught).toBe(0);
    expect(r.honeypots?.failed.length).toBe(2);
    expect(r.ok).toBe(false);
  });

  it("apply: an honest skeptic who rejects the traps passes, findings unpolluted", () => {
    const run = scaffold([f1, f2]);
    const todo = runVerify(run, { honeypots: 2 });
    const truth = new Set(JSON.parse(readFileSync(join(run, "VERIFY.honeypots.json"), "utf8")).claimIds);
    const all = todo.pairs.map((p) => ({ claimId: p.claimId, evidenceRef: p.evidenceRef, verdict: truth.has(p.claimId) ? "unsupported" : "supported" }));
    const r = applyVerdicts(run, verdicts(run, all));
    expect(r.honeypots?.caught).toBe(2);
    expect(r.honeypots?.failed).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.failures).toEqual([]);
    expect(r.unadjudicated).toEqual([]);
    expect(r.adjudicated).toBe(2); // honeypot verdicts stay out of the findings ledger
  });

  it("never pairs a trap claim with the claim's own sibling evidence (cross-finding only)", () => {
    const fA = {
      id: "F1",
      severity: "P0",
      title: "SQLi",
      statement: "SQL built by string concatenation",
      evidence: [{ ref: "app.js:3" }, { ref: "lib.js:2" }],
      status: "confirmed",
    };
    const fB = { id: "F2", severity: "P1", title: "XSS", statement: "user bio is sent without escaping", evidence: [{ ref: "app.js:1" }], status: "confirmed" };
    const run = scaffold([fA, fB]);
    const todo = runVerify(run, { honeypots: 8 });
    const truth = new Set(JSON.parse(readFileSync(join(run, "VERIFY.honeypots.json"), "utf8")).claimIds);
    const own: Record<string, string[]> = {
      [fA.statement]: fA.evidence.map((e) => e.ref),
      [fB.statement]: fB.evidence.map((e) => e.ref),
    };
    for (const p of todo.pairs.filter((x) => truth.has(x.claimId))) {
      expect(own[p.claim], `trap ${p.claimId} reuses its own finding's evidence ${p.evidenceRef}`).not.toContain(p.evidenceRef);
    }
  });

  it("apply with a missing verdicts file errors actionably (no raw ENOENT)", () => {
    const run = scaffold([f1]);
    runVerify(run);
    expect(() => applyVerdicts(run, "/nope/verdicts.json")).toThrow(/verdicts file not found/);
  });

  it("apply with a wrong-shaped verdicts file errors with the expected shape (no silent zero-adjudication)", () => {
    const run = scaffold([f1]);
    runVerify(run);
    const bad = join(run, "bad-verdicts.json");
    // The observed real-world stumble: a {"verdicts":[...]} document instead of
    // the todo-shaped {"pairs":[...]} — used to reduce to an empty set and
    // report "PASS 0 adjudicated" instead of failing fast.
    writeFileSync(bad, JSON.stringify({ verdicts: [{ claimId: "F1", evidenceRef: "app.js:3", verdict: "supported" }] }));
    expect(() => applyVerdicts(run, bad)).toThrow(/"pairs"/);
    expect(() => applyVerdicts(run, bad)).toThrow(/claimId/);
  });

  it("apply without planted honeypots behaves exactly as before", () => {
    const run = scaffold([f1]);
    runVerify(run);
    const r = applyVerdicts(run, verdicts(run, [{ claimId: "F1", evidenceRef: "app.js:3", verdict: "supported" }]));
    expect(r.honeypots).toBeUndefined();
    expect(r.ok).toBe(true);
  });

  it("reduce: all-unsupported evidence fails the finding", () => {
    const r = reduceVerdicts([{ claimId: "F1", verdict: "unsupported" }], [f1] as never);
    expect(r.ok).toBe(false);
    expect(r.failures).toContain("F1");
  });

  it("reduce: an invalid verdict token is ignored (cannot false-green)", () => {
    const r = reduceVerdicts([{ claimId: "F1", verdict: "totally-fine" } as never], [f1] as never);
    expect(r.adjudicated).toBe(0);
    expect(r.unadjudicated).toContain("F1");
  });
});
