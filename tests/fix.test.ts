import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBacklog } from "../src/backlog.js";
import { emitFixAgents, verifyFix } from "../src/fix.js";

const tmps: string[] = [];

function scaffold(opts: { verifyCommand?: string; redTestFile?: string; withRedTest?: boolean; expectedNew?: boolean } = {}): { run: string; target: string } {
  const root = mkdtempSync(join(tmpdir(), "ue-fix-"));
  tmps.push(root);
  const target = join(root, "target");
  mkdirSync(join(target, "src"), { recursive: true });
  mkdirSync(join(target, "tests"), { recursive: true });
  writeFileSync(join(target, "src", "app.js"), "a\nb\nc\n");
  writeFileSync(
    join(target, "package.json"),
    JSON.stringify({ name: "t", scripts: { test: "node -e 'process.exit(0)'", build: "node -e 'process.exit(0)'" } }),
  );
  if (opts.withRedTest !== false) writeFileSync(join(target, "tests", "app.test.js"), "// red test\n");
  const run = join(root, "run");
  mkdirSync(run, { recursive: true });
  writeFileSync(
    join(run, "eval.config.json"),
    JSON.stringify({ target: "target", targetAbs: target, kind: "codebase", category: "library", dimensions: [], version: "1.0.0" }),
  );
  writeFileSync(
    join(run, "findings.json"),
    JSON.stringify({
      findings: [
        { id: "F1", severity: "P0", title: "bug one", statement: "s1", evidence: [{ ref: "src/app.js:1" }], status: "confirmed", recommendation: "fix it" },
        { id: "F2", severity: "P1", title: "bug two", statement: "s2", evidence: [{ ref: "src/app.js:2" }], status: "confirmed", recommendation: "fix that" },
      ],
    }),
  );
  const mkTask = (id: string, findingId: string, dependsOn: string[]) => ({
    id,
    findingId,
    kind: "defect",
    priority: "P1",
    title: `task ${id}`,
    rationale: "because",
    targets: ["src/app.js"],
    red: {
      testFile: opts.redTestFile ?? "tests/app.test.js",
      description: "write the failing test",
      // A freshly-generated backlog records whether the RED test file was absent
      // at backlog time (agent must author it). Default true = the honest "the
      // agent created a fresh test-first" happy path.
      expectedNew: opts.expectedNew ?? true,
    },
    green: { change: "make it pass" },
    verify: { command: opts.verifyCommand ?? "node -e 'process.exit(0)'" },
    dependsOn,
  });
  writeFileSync(
    join(run, "BACKLOG.json"),
    JSON.stringify({ target, generatedFrom: run, tasks: [mkTask("FIX-001", "F1", []), mkTask("FIX-002", "F2", ["FIX-001"])] }),
  );
  return { run, target };
}

afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

describe("fix — dispatchable fix-agent contracts", () => {
  it("emits one autonomous contract per task: absolute paths, TDD card, invariants, no gate weakening", () => {
    const { run, target } = scaffold();
    const written = emitFixAgents(run, "/abs/engine.mjs");
    expect(written.length).toBeGreaterThanOrEqual(2);
    const p = join(run, "fixes", "agents", "FIX-001.agent.md");
    expect(existsSync(p)).toBe(true);
    const md = readFileSync(p, "utf8");
    expect(md).toContain(target); // absolute target path baked in
    expect(md).toContain(run); // absolute run path baked in
    expect(md).toMatch(/## RED/);
    expect(md).toMatch(/## GREEN/);
    expect(md).toMatch(/## VERIFY/);
    expect(md).toMatch(/weaken/i); // no-gate-weakening rule
    expect(md).toMatch(/verify-fix/); // closes the loop
    expect(md).toContain(join(target, "tests", "app.test.js")); // RED test as absolute path
  });

  it("a dependent task's contract names its dependency", () => {
    const { run } = scaffold();
    emitFixAgents(run, "/abs/engine.mjs");
    expect(readFileSync(join(run, "fixes", "agents", "FIX-002.agent.md"), "utf8")).toContain("FIX-001");
  });

  it("--task emits only the named card and errors on an unknown id", () => {
    const { run } = scaffold();
    const written = emitFixAgents(run, "/abs/engine.mjs", { task: "FIX-002" });
    expect(written.some((w) => w.endsWith("FIX-002.agent.md"))).toBe(true);
    expect(existsSync(join(run, "fixes", "agents", "FIX-001.agent.md"))).toBe(false);
    expect(() => emitFixAgents(run, "/abs/engine.mjs", { task: "FIX-999" })).toThrow(/FIX-999/);
  });

  it("--workflow emits a sequential pipeline in dependsOn (topological) order", () => {
    const { run } = scaffold();
    emitFixAgents(run, "/abs/engine.mjs", { workflow: true });
    const wf = readFileSync(join(run, "fix.workflow.mjs"), "utf8");
    expect(wf).toContain("ultraeval-fix");
    expect(wf.indexOf("FIX-001")).toBeLessThan(wf.indexOf("FIX-002"));
    expect(wf).toMatch(/verify-fix/);
  });

  it("errors actionably without a BACKLOG.json", () => {
    const { run } = scaffold();
    rmSync(join(run, "BACKLOG.json"));
    expect(() => emitFixAgents(run, "/abs/engine.mjs")).toThrow(/no BACKLOG\.json/);
  });

  it("plain `node fix.workflow.mjs` exits 2 with launch guidance, not a raw ReferenceError", () => {
    const { run } = scaffold();
    emitFixAgents(run, "/abs/engine.mjs", { workflow: true });
    const p = join(run, "fix.workflow.mjs");
    const r = spawnSync("node", [p], { encoding: "utf8" });
    const out = `${r.stdout}${r.stderr}`;
    expect(out).not.toMatch(/ReferenceError/); // no raw stack trace from an undefined harness global
    expect(out).not.toMatch(/SyntaxError/); // no illegal top-level return
    expect(r.status).toBe(2); // usage error, NOT 1 (gate-failed) — a CI wrapper must not misread it
    expect(out).toMatch(/Workflow\(\{ scriptPath/); // names the correct launcher
  });
});

describe("verify-fix — close the red-green loop", () => {
  it("keeps what another verify-fix wrote while this one was running its command", () => {
    const { run } = scaffold();
    const p = join(run, "BACKLOG.json");
    const bl = JSON.parse(readFileSync(p, "utf8"));
    const other = join(run, "other.cjs");
    writeFileSync(
      other,
      `const fs = require("node:fs"); const p = ${JSON.stringify(p)};
       const bl = JSON.parse(fs.readFileSync(p, "utf8")); bl.tasks[1].status = "done"; fs.writeFileSync(p, JSON.stringify(bl));`,
    );
    bl.tasks[0].verify.command = `node ${JSON.stringify(other)}`;
    writeFileSync(p, JSON.stringify(bl));
    expect(verifyFix(run, "FIX-001").ok).toBe(true);
    expect(JSON.parse(readFileSync(p, "utf8")).tasks.map((t: { status?: string }) => t.status)).toEqual(["done", "done"]);
  });

  it("marks the task done + verifiedAt when the verify command passes and the RED test exists", () => {
    const { run } = scaffold();
    const r = verifyFix(run, "FIX-001");
    expect(r.ok).toBe(true);
    const bl = JSON.parse(readFileSync(join(run, "BACKLOG.json"), "utf8"));
    const t = bl.tasks.find((x: { id: string }) => x.id === "FIX-001");
    expect(t.status).toBe("done");
    expect(Number.isNaN(Date.parse(t.verifiedAt))).toBe(false);
  });

  // The 10-minute default is a backstop against a hung command, not a policy on
  // how long a real suite may take. A large repo's gate legitimately exceeds it,
  // and with no way to raise it the only escape was to narrow the card's verify
  // command — i.e. to verify less than the target's real gate.
  it("honors an explicit timeout instead of the hardcoded 10-minute backstop", () => {
    const { run } = scaffold({ verifyCommand: "node -e 'setTimeout(()=>{},5000)'" });
    const started = process.hrtime.bigint();
    const r = verifyFix(run, "FIX-001", { timeoutMs: 300 });
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    expect(r.ok).toBe(false);
    expect(elapsedMs).toBeLessThan(4000); // killed at ~300ms, not left to run its 5s
    expect(r.reason ?? "").toMatch(/tim(e|ed)\s*-?out/i);
  });

  it("fails (no status change) when the verify command exits non-zero", () => {
    const { run } = scaffold({ verifyCommand: "node -e 'process.exit(1)'" });
    const r = verifyFix(run, "FIX-001");
    expect(r.ok).toBe(false);
    const bl = JSON.parse(readFileSync(join(run, "BACKLOG.json"), "utf8"));
    expect(bl.tasks[0].status).toBeUndefined();
  });

  it("fails when the RED test file does not exist even if the command passes", () => {
    const { run } = scaffold({ withRedTest: false });
    const r = verifyFix(run, "FIX-001");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/test file/i);
  });

  it("fails closed when the RED test file PRE-EXISTED at backlog time — a green suite + an already-existing test is not test-first (TDD-gate integrity)", () => {
    // The mature target's suite is already green and the task's red.testFile is a
    // pre-existing test file (expectedNew:false). No new failing test was authored
    // and no fix was made — verify-fix must NOT green-stamp this as done.
    const { run } = scaffold({ verifyCommand: "node -e 'process.exit(0)'", withRedTest: true, expectedNew: false });
    const r = verifyFix(run, "FIX-001");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/pre-?existed|already existed|test-first/i);
    const bl = JSON.parse(readFileSync(join(run, "BACKLOG.json"), "utf8"));
    expect(bl.tasks[0].status).toBeUndefined(); // never stamped done
  });

  it("fails when the verify command never runs the RED test (older backlogs)", () => {
    const { run, target } = scaffold({ verifyCommand: "node --test", redTestFile: "tests/app.spec.js" });
    writeFileSync(join(target, "tests", "app.spec.js"), 'throw new Error("RED");\n');
    expect(verifyFix(run, "FIX-001").reason).toMatch(/does not run tests\/app\.spec\.js/);
    // The same run hidden behind the package's test script.
    const pkg = scaffold({ verifyCommand: "npm test", redTestFile: "tests/app.spec.js" });
    writeFileSync(join(pkg.target, "tests", "app.spec.js"), 'throw new Error("RED");\n');
    writeFileSync(join(pkg.target, "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
    expect(verifyFix(pkg.run, "FIX-001").ok).toBe(false);
  });

  it("the command written for a spec-named test really runs it: red fails, green passes", () => {
    const { run, target } = scaffold({ withRedTest: false });
    rmSync(join(target, "package.json"));
    writeFileSync(join(target, "tests", "other.spec.js"), 'require("node:test").test("ok", () => {});\n');
    const [task] = buildBacklog(run).tasks;
    const red = join(target, task?.red.testFile ?? "");
    writeFileSync(red, 'require("node:test").test("red", () => { throw new Error("RED"); });\n');
    expect(verifyFix(run, "FIX-001").ok).toBe(false);
    writeFileSync(red, 'require("node:test").test("green", () => {});\n');
    expect(verifyFix(run, "FIX-001")).toMatchObject({ ok: true, exitCode: 0 });
  });

  it("one test does not vouch for two tasks, nor an empty file for any", () => {
    const { run, target } = scaffold(); // both tasks name tests/app.test.js
    expect(verifyFix(run, "FIX-001").ok).toBe(true);
    expect(verifyFix(run, "FIX-002").reason).toMatch(/already vouched for FIX-001/);
    writeFileSync(join(target, "tests", "app.test.js"), "");
    expect(verifyFix(run, "FIX-001").reason).toMatch(/is empty/);
  });

  it("an empty verify command is not a passing one", () => {
    const { run } = scaffold({ verifyCommand: " " });
    expect(verifyFix(run, "FIX-001").reason).toMatch(/no verify command/);
  });

  it("throws on an unknown task id", () => {
    const { run } = scaffold();
    expect(() => verifyFix(run, "FIX-999")).toThrow(/FIX-999/);
  });

  it("echoes the exact verify command and its cwd BEFORE replaying it (transcript trace)", () => {
    const { run, target } = scaffold({ verifyCommand: "echo replay-marker" });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let logged = "";
    try {
      verifyFix(run, "FIX-001");
      logged = spy.mock.calls.map((c) => c.join(" ")).join("\n"); // read BEFORE restore (mockRestore clears calls)
    } finally {
      spy.mockRestore();
    }
    expect(logged).toContain("echo replay-marker"); // the exact shell command
    expect(logged).toContain(target); // its cwd (the target repo the command runs in)
  });
});
