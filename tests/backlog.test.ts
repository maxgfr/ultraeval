import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBacklog } from "../src/backlog.js";

// Count real directory walks so we can assert the target test-tree is scanned
// once per backlog, not once per finding (FIX-004). We wrap the real
// readdirSync (all other fs behaviour is preserved verbatim).
const walkCounter = vi.hoisted(() => ({ readdir: 0 }));
vi.mock("node:fs", async (importActual) => {
  const actual = await importActual<typeof import("node:fs")>();
  return {
    ...actual,
    readdirSync: ((...args: Parameters<typeof actual.readdirSync>) => {
      walkCounter.readdir++;
      return actual.readdirSync(...args);
    }) as typeof actual.readdirSync,
  };
});

const tmps: string[] = [];

function scaffold(findings: unknown[], verify?: unknown): string {
  const root = mkdtempSync(join(tmpdir(), "ue-bl-"));
  tmps.push(root);
  const target = join(root, "target");
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, "app.js"), "a\nb\nc\nd\ne\n");
  const run = join(root, "run");
  mkdirSync(run, { recursive: true });
  writeFileSync(
    join(run, "eval.config.json"),
    JSON.stringify({ target: "target", targetAbs: target, kind: "codebase", category: "library", dimensions: [], version: "0.0.0" }),
  );
  writeFileSync(join(run, "findings.json"), JSON.stringify({ findings }));
  if (verify) writeFileSync(join(run, "VERIFY.json"), JSON.stringify(verify));
  return run;
}

// A target scaffold with an arbitrary file layout + a single confirmed finding
// citing `evidenceRef` — used to probe guessTestFile's convention detection.
function scaffoldWith(files: Record<string, string>, evidenceRef: string): string {
  const root = mkdtempSync(join(tmpdir(), "ue-bl-"));
  tmps.push(root);
  const target = join(root, "target");
  mkdirSync(target, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const p = join(target, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
  }
  const run = join(root, "run");
  mkdirSync(run, { recursive: true });
  writeFileSync(
    join(run, "eval.config.json"),
    JSON.stringify({ target: "target", targetAbs: target, kind: "codebase", category: "library", dimensions: [], version: "0.0.0" }),
  );
  writeFileSync(
    join(run, "findings.json"),
    JSON.stringify({
      findings: [{ id: "F1", severity: "P1", title: "t", statement: "s", evidence: [{ ref: evidenceRef }], status: "confirmed", recommendation: "fix" }],
    }),
  );
  return run;
}

afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

const mk = (id: string, sev: string, status: string) => ({
  id,
  severity: sev,
  title: `${id} thing`,
  statement: `does ${id}`,
  evidence: [{ ref: "app.js:2" }],
  status,
  recommendation: "fix it",
});

describe("backlog — TDD fix cards", () => {
  it("errors actionably when findings.json is missing (pipeline run out of order)", () => {
    const root = mkdtempSync(join(tmpdir(), "ue-bl-"));
    tmps.push(root);
    const run = join(root, "run");
    mkdirSync(run, { recursive: true });
    writeFileSync(
      join(run, "eval.config.json"),
      JSON.stringify({ target: "t", targetAbs: root, kind: "codebase", category: "library", dimensions: [], version: "0.0.0" }),
    );
    expect(() => buildBacklog(run)).toThrow(/no findings\.json — record findings first/);
  });

  it("keeps a task done when the backlog is built again, wherever the finding now stands", () => {
    const run = scaffold([mk("F1", "P1", "confirmed"), mk("F2", "P1", "confirmed")]);
    const cfg = JSON.parse(readFileSync(join(run, "eval.config.json"), "utf8"));
    const first = buildBacklog(run);
    const closed = first.tasks[0]!;
    const test = join(cfg.targetAbs, closed.red.testFile);
    mkdirSync(dirname(test), { recursive: true });
    writeFileSync(test, "x");
    Object.assign(closed, { status: "done", verifiedAt: "2026-12-01T00:00:00.000Z" });
    writeFileSync(join(run, "BACKLOG.json"), JSON.stringify(first));
    writeFileSync(
      join(run, "findings.json"),
      JSON.stringify({ findings: [mk("F0", "P0", "confirmed"), mk("F1", "P1", "confirmed"), mk("F2", "P1", "confirmed")] }),
    );
    const again = buildBacklog(run);
    expect(again.tasks.map((t) => [t.id, t.findingId, t.status])).toEqual([
      ["FIX-001", "F0", undefined],
      ["FIX-002", "F1", "done"],
      ["FIX-003", "F2", undefined],
    ]);
    expect(again.tasks[1]).toMatchObject({ verifiedAt: "2026-12-01T00:00:00.000Z", red: { testFile: closed.red.testFile, expectedNew: true } });
    // The finding says something else, or its test is gone: the task is open again.
    const rewritten = { ...mk("F1", "P1", "confirmed"), title: "another problem" };
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [rewritten] }));
    expect(buildBacklog(run).tasks[0]!.status).toBeUndefined();
    writeFileSync(join(run, "BACKLOG.json"), JSON.stringify(first));
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [mk("F1", "P1", "confirmed")] }));
    rmSync(test);
    expect(buildBacklog(run).tasks[0]!.status).toBeUndefined();
  });

  it("codebase tasks get a runnable verify command when the target manifest declares one", () => {
    const run = scaffold([mk("F1", "P1", "confirmed")]);
    const cfg = JSON.parse(readFileSync(join(run, "eval.config.json"), "utf8"));
    writeFileSync(join(cfg.targetAbs, "package.json"), JSON.stringify({ name: "t", scripts: { test: "vitest run" } }));
    const bl = buildBacklog(run);
    expect(bl.tasks[0]?.verify.command).toBe("npm test");
  });

  it("codebase tasks keep the prose fallback when no test entrypoint is detectable", () => {
    const bl = buildBacklog(scaffold([mk("F1", "P1", "confirmed")]));
    expect(bl.tasks[0]?.verify.command).toMatch(/run the new test/);
  });

  it("detects the runner from the RESOLVED target on a moved/committed run whose stored targetAbs no longer exists (FIX-003)", () => {
    const root = mkdtempSync(join(tmpdir(), "ue-bl-"));
    tmps.push(root);
    const run = join(root, "run");
    // The portable target lives *inside* the run dir (a self-contained/committed run);
    // the originally-stored absolute path is stale and no longer exists.
    const target = join(run, "target");
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, "app.js"), "a\nb\n");
    writeFileSync(join(target, "package.json"), JSON.stringify({ name: "t", scripts: { test: "vitest run" } }));
    writeFileSync(
      join(run, "eval.config.json"),
      JSON.stringify({
        target: "target",
        targetAbs: "/nonexistent/original/checkout/target",
        kind: "codebase",
        category: "library",
        dimensions: [],
        version: "0.0.0",
      }),
    );
    writeFileSync(join(run, "findings.json"), JSON.stringify({ findings: [mk("F1", "P1", "confirmed")] }));
    const bl = buildBacklog(run);
    // detectVerifyCommand must read the resolved target (which exists), not the stale cfg.targetAbs.
    expect(bl.tasks[0]?.verify.command).toBe("npm test");
    expect(bl.tasks[0]?.verify.command).not.toMatch(/run the new test/);
  });

  it("walks the target test tree ONCE, not once per finding (FIX-004)", () => {
    // Three confirmed findings all cite the same (flat) target file, so
    // detectTestConvention/detectVerifyCommand yield identical results for all
    // three. scanTestFiles walks the flat target root with exactly one
    // readdirSync per detectTestConvention call — before the hoist that was 3×.
    const run = scaffold([mk("F1", "P0", "confirmed"), mk("F2", "P1", "confirmed"), mk("F3", "P2", "confirmed")]);
    walkCounter.readdir = 0;
    buildBacklog(run);
    // One walk for the whole backlog, not one per task (was 3 before the hoist).
    expect(walkCounter.readdir).toBe(1);
  });

  it("skill tasks get the DETECTED runner (npm/yarn/pnpm per lockfile), not a hardcoded pnpm string", () => {
    const run = scaffold([mk("F1", "P1", "confirmed")]);
    const cfgPath = join(run, "eval.config.json");
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    cfg.kind = "skill";
    writeFileSync(cfgPath, JSON.stringify(cfg));
    writeFileSync(join(cfg.targetAbs, "package.json"), JSON.stringify({ name: "t", scripts: { test: "vitest run" } })); // no lockfile -> npm
    const bl = buildBacklog(run);
    expect(bl.tasks[0]?.verify.command).toBe("npm test"); // NOT "pnpm test  # ..."
  });

  it("a skill with no manifest gets no invented pnpm command", () => {
    const run = scaffold([mk("F1", "P1", "confirmed")]); // scaffold target has no package.json
    const cfgPath = join(run, "eval.config.json");
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    cfg.kind = "skill";
    writeFileSync(cfgPath, JSON.stringify(cfg));
    // `pnpm test` cannot pass there, and verify-fix replays this command.
    expect(buildBacklog(run).tasks[0]?.verify.command).toMatch(/^run the new test/);
  });

  it("follows tests written for Node's own runner when there is no manifest", () => {
    const run = scaffold([mk("F1", "P1", "confirmed"), { ...mk("F2", "P2", "confirmed"), title: "Link is dead", evidence: [{ ref: "SKILL.md:1" }] }]);
    const target = JSON.parse(readFileSync(join(run, "eval.config.json"), "utf8")).targetAbs;
    mkdirSync(join(target, "tests"), { recursive: true });
    writeFileSync(join(target, "tests", "a.test.mjs"), 'import { test } from "node:test";\n');
    const tasks = buildBacklog(run).tasks;
    expect(tasks[0]?.verify.command).toBe("node --test");
    expect(tasks.find((t) => t.findingId === "F2")?.red.testFile).toBe("tests/link-is-dead.test.mjs");
  });

  it("derives a dependsOn chain when tasks share a target file", () => {
    const bl = buildBacklog(scaffold([mk("F1", "P0", "confirmed"), mk("F2", "P1", "confirmed"), mk("F3", "P2", "confirmed")]));
    expect(bl.tasks[0]?.dependsOn).toEqual([]);
    expect(bl.tasks[1]?.dependsOn).toEqual(["FIX-001"]);
    expect(bl.tasks[2]?.dependsOn).toEqual(["FIX-002"]);
  });

  it("keeps tasks on disjoint files independent", () => {
    const a = { ...mk("F1", "P0", "confirmed"), evidence: [{ ref: "app.js:2" }] };
    const b = { ...mk("F2", "P1", "confirmed"), evidence: [{ ref: "lib.js:1" }] };
    const bl = buildBacklog(scaffold([a, b]));
    expect(bl.tasks.every((t) => t.dependsOn.length === 0)).toBe(true);
  });

  it("chains two tasks on one file however its path is spelled", () => {
    const at = (id: string, ref: string) => ({ id, severity: "P1", title: `defect ${id}`, statement: "s", evidence: [{ ref }], status: "confirmed" });
    const bl = buildBacklog(scaffold([at("F1", "app.js:1"), at("F2", "./app.js:2")]));
    expect(bl.tasks.map((t) => t.targets)).toEqual([["app.js"], ["app.js"]]);
    expect(bl.tasks[1]?.dependsOn).toEqual(["FIX-001"]);
  });

  it("dependsOn only ever points at earlier tasks (no cycle possible)", () => {
    const a = { ...mk("F1", "P0", "confirmed"), evidence: [{ ref: "app.js:2" }] };
    const b = { ...mk("F2", "P1", "confirmed"), evidence: [{ ref: "app.js:3" }, { ref: "lib.js:1" }] };
    const c = { ...mk("F3", "P2", "confirmed"), evidence: [{ ref: "lib.js:2" }] };
    const bl = buildBacklog(scaffold([a, b, c]));
    const index = new Map(bl.tasks.map((t, i) => [t.id, i]));
    for (const [i, t] of bl.tasks.entries()) {
      for (const dep of t.dependsOn) expect(index.get(dep)).toBeLessThan(i);
    }
    expect(bl.tasks[1]?.dependsOn).toEqual(["FIX-001"]); // shares app.js with FIX-001
    expect(bl.tasks[2]?.dependsOn).toEqual(["FIX-002"]); // shares lib.js with FIX-002
  });

  it("includes only confirmed findings, sorted by priority", () => {
    const run = scaffold([mk("F1", "P1", "confirmed"), mk("F2", "P0", "confirmed"), mk("F3", "P2", "dismissed")]);
    const bl = buildBacklog(run, { tdd: true });
    expect(bl.tasks.map((t) => t.findingId)).toEqual(["F2", "F1"]); // P0 before P1; F3 dismissed excluded
    expect(existsSync(join(run, "fixes"))).toBe(true);
    expect(existsSync(join(run, "REMEDIATION.md"))).toBe(true);
  });

  it("excludes findings that verification refuted", () => {
    const run = scaffold([mk("F1", "P0", "confirmed"), mk("F2", "P1", "confirmed")], { ok: false, failures: ["F2"], adjudicated: 2, verdicts: [] });
    expect(buildBacklog(run, {}).tasks.map((t) => t.findingId)).toEqual(["F1"]);
  });

  it("each task carries a RED failing-test-first card and a GREEN change", () => {
    const bl = buildBacklog(scaffold([mk("F1", "P0", "confirmed")]), {});
    expect(bl.tasks[0]?.red.testFile).toMatch(/test/);
    expect(bl.tasks[0]?.green.change).toBe("fix it");
  });

  it("targets exclude run:/url: refs and strip the analysis: prefix (FIX-012)", () => {
    const f = {
      ...mk("F1", "P1", "confirmed"),
      evidence: [{ ref: "analysis:app.js:2" }, { ref: "src/lib.ts:4" }, { ref: "run:runs/core.md#L1" }, { ref: "url:https://x.example" }],
    };
    const bl = buildBacklog(scaffold([f]));
    const targets = bl.tasks[0]?.targets ?? [];
    expect(targets).toContain("app.js"); // analysis: prefix stripped (the fix)
    expect(targets).toContain("src/lib.ts");
    expect(targets.some((t) => t.startsWith("analysis:"))).toBe(false);
    expect(targets.some((t) => t.startsWith("run:") || t.startsWith("url:"))).toBe(false);
  });

  it("places the RED test under tests/ when the target keeps its tests there (FIX-020)", () => {
    const run = scaffoldWith({ "app.js": "x\n", "tests/app.test.js": "t\n" }, "app.js:1");
    const testFile = buildBacklog(run).tasks[0]?.red.testFile ?? "";
    expect(testFile.startsWith("tests/")).toBe(true);
    expect(testFile).toMatch(/\.test\.js$/);
  });

  it("emits a colocated *.spec path when the target uses colocated spec tests (FIX-020)", () => {
    const run = scaffoldWith({ "src/foo.ts": "x\n", "src/foo.spec.ts": "t\n", "src/bar.ts": "y\n" }, "src/bar.ts:1");
    expect(buildBacklog(run).tasks[0]?.red.testFile).toBe("src/bar.spec.ts");
  });

  it("emits an __tests__ path when the target colocates tests under __tests__ (FIX-020)", () => {
    const run = scaffoldWith({ "src/foo.ts": "x\n", "src/__tests__/foo.test.ts": "t\n", "src/bar.ts": "y\n" }, "src/bar.ts:1");
    expect(buildBacklog(run).tasks[0]?.red.testFile).toBe("src/__tests__/bar.test.ts");
  });

  it("falls back to tests/<name>.test.<ext> for an unknown/empty layout (FIX-020)", () => {
    const run = scaffoldWith({ "app.js": "x\n" }, "app.js:1");
    expect(buildBacklog(run).tasks[0]?.red.testFile).toBe("tests/app.test.js");
  });

  it("never suggests a PRE-EXISTING target test file as the RED test — it picks a fresh path that does not exist and marks it expected-new (TDD-gate integrity)", () => {
    // The target already keeps a GREEN test at tests/app.test.js and the finding
    // cites app.js: the convention guess (tests/app.test.js) collides with the
    // existing file. Reusing it would let verify-fix green-stamp the task with a
    // pre-existing test (no failing-test-first authored). The RED test path must
    // therefore NOT already exist, and the task must record that it is expected-new.
    const root = mkdtempSync(join(tmpdir(), "ue-bl-"));
    tmps.push(root);
    const target = join(root, "target");
    mkdirSync(join(target, "tests"), { recursive: true });
    writeFileSync(join(target, "app.js"), "a\nb\nc\n");
    writeFileSync(join(target, "tests", "app.test.js"), "// a pre-existing, already-green test\n");
    const run = join(root, "run");
    mkdirSync(run, { recursive: true });
    writeFileSync(
      join(run, "eval.config.json"),
      JSON.stringify({ target: "target", targetAbs: target, kind: "codebase", category: "library", dimensions: [], version: "0.0.0" }),
    );
    writeFileSync(
      join(run, "findings.json"),
      JSON.stringify({
        findings: [{ id: "F1", severity: "P1", title: "t", statement: "s", evidence: [{ ref: "app.js:1" }], status: "confirmed", recommendation: "fix" }],
      }),
    );
    const red = buildBacklog(run).tasks[0]?.red;
    expect(red?.testFile).toBeTruthy();
    // The suggested RED test must NOT be the pre-existing file, and must not exist yet.
    expect(existsSync(join(target, red?.testFile ?? ""))).toBe(false);
    expect(red?.testFile).not.toBe("tests/app.test.js");
    // It stays a recognizable test path (still under tests/, still a *.test.js).
    expect(red?.testFile.startsWith("tests/")).toBe(true);
    expect(red?.testFile).toMatch(/\.test\.js$/);
    // And the task records that the agent is expected to author it (test-first).
    expect(red?.expectedNew).toBe(true);
  });

  it("gives every task its own RED test, even when two findings cite one file", () => {
    for (const [file, names] of [
      ["app.js", ["tests/app.test.js", "tests/app.FIX-002.test.js"]],
      // A Python or Rust test file name is a module name: no dot, no dash.
      ["app.py", ["tests/test_app.py", "tests/test_app_fix_002.py"]],
      ["app.rs", ["tests/app.rs", "tests/app_fix_002.rs"]],
    ] as const) {
      const run = scaffold([1, 2].map((n) => ({ ...mk(`F${n}`, "P1", "confirmed"), evidence: [{ ref: `${file}:${n}` }] })));
      expect(buildBacklog(run).tasks.map((t) => t.red.testFile)).toEqual(names);
    }
  });

  it("survives a dangling link among the tests, and does not hand its path to a task", () => {
    const run = scaffoldWith({ "app.js": "x\n", "tests/b.test.js": 'require("node:test");\n' }, "app.js:1");
    const target = JSON.parse(readFileSync(join(run, "eval.config.json"), "utf8")).targetAbs;
    symlinkSync("nowhere", join(target, "tests", "a.test.js"));
    symlinkSync("nowhere", join(target, "tests", "app.test.js"));
    const task = buildBacklog(run, { tdd: true }).tasks[0];
    expect(task?.red.testFile).toBe("tests/app.FIX-001.test.js");
    expect(task?.verify.command).toBe("node --test");
  });

  describe("verify command — it must reach the task's own test", () => {
    const NODE = 'const { test } = require("node:test");\n';
    const command = (files: Record<string, string>, ref: string) => buildBacklog(scaffoldWith(files, ref)).tasks[0]?.verify.command;

    it("names the test when node --test would not find it by itself", () => {
      expect(command({ "app.js": "x\n", "tests/other.spec.js": NODE }, "app.js:1")).toBe("node --test && node --test tests/other.spec.js tests/app.spec.js");
      const pkg = (test: string) => ({ "app.js": "x\n", "tests/other.spec.js": NODE, "package.json": JSON.stringify({ scripts: { test } }) });
      expect(command(pkg("node --test --test-reporter=dot"), "app.js:1")).toBe("npm test && node --test --test-reporter=dot tests/app.spec.js");
      // This script chooses its own files; nothing to add.
      expect(command(pkg("node --test tests/*.spec.js"), "app.js:1")).toBe("npm test");
      expect(command({ "my app.js": "x\n", "tests/other.spec.js": NODE }, "my app.js:1")).toContain("'tests/my app.spec.js'");
    });

    it("runs the crate, module or language the test belongs to, not only the root suite", () => {
      const cargo = "[package]\n";
      expect(command({ "Cargo.toml": cargo, "src/lib.rs": "x\n" }, "src/lib.rs:1")).toBe("cargo test");
      const nested = { "Cargo.toml": "[workspace]\n", "crates/core/Cargo.toml": cargo, "crates/core/src/lib.rs": "x\n" };
      expect(command(nested, "crates/core/src/lib.rs:1")).toBe("cargo test && cargo test --manifest-path crates/core/Cargo.toml");
      expect(buildBacklog(scaffoldWith(nested, "crates/core/src/lib.rs:1")).tasks[0]?.red.testFile).toBe("crates/core/tests/lib.rs");
      expect(command({ "go.mod": "module a\n", "sub/go.mod": "module b\n", "sub/a.go": "x\n" }, "sub/a.go:1")).toBe("go test ./... && cd sub && go test ./...");
      const js = JSON.stringify({ scripts: { test: "vitest run" } });
      expect(command({ "package.json": js, "tool.py": "x\n" }, "tool.py:1")).toBe("npm test && pytest tests/test_tool.py");
      expect(command({ "pytest.ini": "[pytest]\ntestpaths = unit\n", "tool.py": "x\n" }, "tool.py:1")).toBe("pytest && pytest tests/test_tool.py");
      expect(command({ "pytest.ini": "[pytest]\n", "tool.py": "x\n" }, "tool.py:1")).toBe("pytest");
      // No known way to run it: words, which verify-fix cannot pass.
      expect(command({ "package.json": js, "Tool.java": "x\n" }, "Tool.java:1")).toMatch(/^run the new test/);
    });
  });

  it("labels an opportunity task and bands it by impact (high -> P1)", () => {
    const opp = {
      id: "F1",
      kind: "opportunity",
      severity: "P2",
      impact: "high",
      effort: "S",
      title: "quick win",
      statement: "s",
      evidence: [{ ref: "app.js:2" }],
      status: "confirmed",
      recommendation: "do X",
    };
    const bl = buildBacklog(scaffold([opp]), { tdd: true });
    expect(bl.tasks[0]?.kind).toBe("opportunity");
    expect(bl.tasks[0]?.priority).toBe("P1");
  });
});
