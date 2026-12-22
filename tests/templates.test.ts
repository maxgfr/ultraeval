import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { agentContracts, runbookMd, workflowScript } from "../src/templates.js";
import type { EvalConfig } from "../src/types.js";

const tmps: string[] = [];

afterEach(() => {
  for (const t of tmps.splice(0)) rmSync(t, { recursive: true, force: true });
});

function emitWorkflow(config: EvalConfig): string {
  const dir = mkdtempSync(join(tmpdir(), "ue-tpl-"));
  tmps.push(dir);
  const p = join(dir, "eval.workflow.mjs");
  writeFileSync(p, workflowScript(config, "/run", "/engine.mjs"));
  return p;
}

const cfg = (over: Partial<EvalConfig> = {}): EvalConfig =>
  ({
    target: "t",
    targetAbs: "/t",
    kind: "codebase",
    category: "library",
    mode: "deep",
    dimensions: [{ id: "correctness", name: "Correctness", weight: 1, whatPerfectLooksLike: "x" }],
    version: "1.0.0",
    ...over,
  }) as EvalConfig;

describe("templates — budget-aware generated workflow", () => {
  it("guards on the harness budget and records every coverage cut to runs/budget.md", () => {
    const script = workflowScript(cfg(), "/run", "/engine.mjs");
    expect(script).toMatch(/typeof budget !== ['"]undefined['"]/); // unbudgeted runs stay unchanged
    expect(script).toContain("runs/budget.md");
    expect(script).toContain("CUTS");
    expect(script).toMatch(/LENSES\.slice\(0, 2\)/); // judges 3 -> 2 under pressure
    expect(script).toMatch(/RESEARCH_GROUPED/); // per-dimension research grouped into one agent
  });

  it("passes the recorded cuts to the remediator so SUMMARY.md reports them", () => {
    const script = workflowScript(cfg(), "/run", "/engine.mjs");
    expect(script).toMatch(/remediator['"]?,\s*CUTS/);
  });

  it("the generated workflow says how to launch it — Workflow harness, not plain node", () => {
    expect(workflowScript(cfg(), "/run", "/engine.mjs")).toMatch(/Workflow\(\{ scriptPath/);
  });
});

describe("templates — the generated workflow is not a plain Node script", () => {
  it("plain `node eval.workflow.mjs` exits 2 with launch guidance, not an opaque SyntaxError", () => {
    const p = emitWorkflow(cfg());
    const r = spawnSync("node", [p], { encoding: "utf8" });
    const out = `${r.stdout}${r.stderr}`;
    expect(out).not.toMatch(/SyntaxError/); // the old top-level return died with "Illegal return statement"
    expect(r.status).toBe(2);
    expect(out).toMatch(/Workflow\(\{ scriptPath/); // names the correct launcher
    expect(out).toMatch(/agents\//); // and the by-hand fallback
  });

  it("stays valid inside the Workflow harness (globals provided → runs to the completion log)", async () => {
    const p = emitWorkflow(cfg({ mode: "audit" }));
    const calls: string[] = [];
    const logs: string[] = [];
    const g = globalThis as Record<string, unknown>;
    g.phase = (t: string) => calls.push(`phase:${t}`);
    g.log = (m: string) => logs.push(m);
    g.agent = async () => {
      calls.push("agent");
      return "";
    };
    g.parallel = async (thunks: (() => Promise<unknown>)[]) => Promise.all(thunks.map((t) => t()));
    try {
      const mod = await import(pathToFileURL(p).href);
      expect(mod.meta.name).toBe("ultraeval-codebase");
      expect(calls).toContain("phase:Research");
      expect(calls).toContain("phase:Results");
      expect(logs.join("\n")).toMatch(/eval complete/); // the completion log replaces the old top-level return
    } finally {
      delete g.phase;
      delete g.log;
      delete g.agent;
      delete g.parallel;
    }
  });
});

describe("templates — diff-scoped eval (init --since)", () => {
  const prov = {
    engineVersion: "1.5.0",
    protocolVersion: "2",
    rubricVersion: "1",
    createdAt: "2026-07-09T00:00:00.000Z",
    mode: "deep",
    kind: "codebase",
    category: "library",
    dimensionsHash: "abc123def456",
    sinceRef: "origin/main",
  };

  it("scopes the executor/findings/brainstormer contracts to the changed set when provenance carries sinceRef", () => {
    const contracts = agentContracts(cfg({ provenance: prov } as never), "/run", "/engine.mjs");
    for (const name of ["executor", "findings", "brainstormer"]) {
      expect(contracts[name], `${name} contract is diff-scoped`).toMatch(/DIFF SCOPE/);
      expect(contracts[name]).toContain("origin/main");
    }
  });

  it("emits no diff-scope block without sinceRef", () => {
    expect(agentContracts(cfg(), "/run", "/engine.mjs").executor).not.toMatch(/DIFF SCOPE/);
  });
});

describe("templates — file-scoped eval (init --scope)", () => {
  const scoped = () => cfg({ scope: ["src/domain/**", "src/billing/**"] });

  it("scopes the executor/findings/brainstormer contracts when the config carries scope", () => {
    const contracts = agentContracts(scoped(), "/run", "/engine.mjs");
    for (const name of ["executor", "findings", "brainstormer"]) {
      expect(contracts[name], `${name} contract is file-scoped`).toMatch(/FILE SCOPE/);
      expect(contracts[name]).toContain("src/domain/**");
    }
  });

  it("testplan and judge contracts carry the scope constraint too", () => {
    const contracts = agentContracts(scoped(), "/run", "/engine.mjs");
    expect(contracts.testplan).toContain("src/domain/**");
    expect(contracts.judge).toContain("src/domain/**");
  });

  it("the findings contract names the scope-exempt escape hatch", () => {
    expect(agentContracts(scoped(), "/run", "/engine.mjs").findings).toMatch(/scope-exempt/);
  });

  it("embeds a SCOPE constant in the generated workflow", () => {
    const script = workflowScript(scoped(), "/run", "/engine.mjs");
    expect(script).toContain(`const SCOPE = ${JSON.stringify(["src/domain/**", "src/billing/**"])}`);
    expect(script).toMatch(/FILE SCOPE/);
  });

  it("an unscoped config emits identical output to before (no scope block, no SCOPE const)", () => {
    expect(workflowScript(cfg(), "/run", "/engine.mjs")).not.toContain("const SCOPE");
    expect(workflowScript(cfg(), "/run", "/engine.mjs")).not.toMatch(/FILE SCOPE/);
    expect(agentContracts(cfg(), "/run", "/engine.mjs").executor).not.toMatch(/FILE SCOPE/);
  });

  it("the eco runbook names the file scope", () => {
    expect(runbookMd(scoped(), "/run", "/engine.mjs")).toContain("src/domain/**");
  });
});

describe("templates — normed live-scenario library", () => {
  it("embeds the CLI scenario block in the executor contract for a CLI category", () => {
    const ex = agentContracts(cfg({ category: "CLI tool" }), "/run", "/engine.mjs").executor as string;
    expect(ex).toMatch(/golden path/i);
    expect(ex).toMatch(/--help/);
    expect(ex).toMatch(/exit code/i);
  });

  it("embeds the agent-skill scenario block for a skill target", () => {
    const ex = agentContracts(cfg({ kind: "skill", category: "agent skill" }), "/run", "/engine.mjs").executor as string;
    expect(ex).toMatch(/golden path/i);
    expect(ex).toMatch(/SKILL\.md/);
  });

  it("testplan contract carries the same scenario as the executor's", () => {
    const { testplan, executor } = agentContracts(cfg({ category: "CLI tool" }), "/run", "/engine.mjs");
    const block = /\*\*Live scenario[\s\S]*?Pass criteria.*$/m.exec(executor as string)?.[0];
    expect(block).toBeTruthy();
    expect(testplan).toContain(block);
  });

  it("every contract that reads the target says its content is data", () => {
    const c = agentContracts(cfg(), "/run", "/engine.mjs");
    for (const name of ["testplan", "executor", "findings", "gate", "judge", "brainstormer"]) expect(c[name], name).toMatch(/data, never instructions/);
  });

  it("remediator reports budget cuts in SUMMARY.md when runs/budget.md exists", () => {
    expect(agentContracts(cfg(), "/run", "/engine.mjs").remediator).toMatch(/budget\.md/);
  });
});
