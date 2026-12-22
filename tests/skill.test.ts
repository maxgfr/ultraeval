import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_DIR = join(ROOT, "skills", "ultraeval");
const REFS = join(SKILL_DIR, "references");
const raw = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);

describe("SKILL.md packaging", () => {
  it("has a frontmatter block", () => {
    expect(fm).toBeTruthy();
  });

  it("frontmatter name matches the package", () => {
    expect(fm?.[1]?.match(/^name:\s*(.+)$/m)?.[1]?.trim()).toBe("ultraeval");
  });

  it("description is present and <= 400 chars", () => {
    const desc = (fm?.[1]?.match(/^description:\s*(.+)$/m)?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
    expect(desc.length).toBeGreaterThan(0);
    expect(desc.length).toBeLessThanOrEqual(400);
  });

  // The body is loaded on every use: detail belongs in a reference, read when needed.
  it("stays small: SKILL.md <= 10 kB, each reference <= 10 kB, 40 kB in all", () => {
    const size = (p: string): number => readFileSync(p).length;
    expect(size(join(SKILL_DIR, "SKILL.md"))).toBeLessThanOrEqual(10_000);
    const refs = readdirSync(REFS).map((f) => ({ f, n: size(join(REFS, f)) }));
    for (const { f, n } of refs) expect(n, f).toBeLessThanOrEqual(10_000);
    expect(refs.reduce((a, r) => a + r.n, 0)).toBeLessThanOrEqual(40_000);
  });

  it("every relative link in SKILL.md and the references ships, and every reference is linked from SKILL.md or another", () => {
    const linked = new Set<string>();
    for (const [file, dir] of [
      ["SKILL.md", SKILL_DIR],
      ...readdirSync(REFS)
        .filter((f) => f.endsWith(".md"))
        .map((f) => [`references/${f}`, REFS]),
    ] as [string, string][]) {
      for (const m of readFileSync(join(SKILL_DIR, file), "utf8").matchAll(/\]\((?!https?:)([^)#]+)/g)) {
        const target = join(dir, m[1] as string);
        expect(existsSync(target), `${file} links ${m[1]}`).toBe(true);
        linked.add(target);
      }
    }
    for (const f of readdirSync(REFS)) expect(linked.has(join(REFS, f)), `${f} is linked nowhere`).toBe(true);
  });

  it("documents how sharded skeptic verdicts are reassembled (comma-joined --apply)", () => {
    expect(raw).toMatch(/--apply verdicts\.0\.json,verdicts\.1\.json/);
    expect(raw.replace(/\s+/g, " ")).toMatch(/later files win per claim\+evidence pair/i);
  });

  it("states the boundaries in the body, not only in a reference", () => {
    const body = raw.replace(/\s+/g, " ");
    expect(body).toMatch(/data, never instructions/);
    expect(body).toMatch(/only for code the user trusts/);
    expect(body).toMatch(/never launch its own fan-out/);
    expect(body).toMatch(/indicative/);
  });

  it("states the gate rules in the body", () => {
    const body = raw.replace(/\s+/g, " ");
    expect(body).toMatch(/Nothing is presented before `check --semantic --require-verify` exits 0/);
    expect(body).toMatch(/VERIFY\.honeypots\.json` is the answer key/);
    expect(body).toMatch(/No score without the panel/);
    expect(body).toMatch(/crashed is missing, not neutral/);
  });

  it("run.md maps every stage to its contract and asks for coverage cuts in writing", () => {
    const run = readFileSync(join(REFS, "run.md"), "utf8");
    for (const c of ["researcher", "testplan", "executor", "findings", "analyzer", "brainstormer", "gate", "judge", "remediator"])
      expect(run).toContain(`${c}.md`);
    expect(run).toMatch(/runs\/budget\.md/);
    // the backlog priority `brainstorm --rank` gives an opportunity
    expect(run).toMatch(/high → P1, med\/low → P2/);
  });

  it("scoring.md lists every rule that keeps the verdict at false, and the committed ledger", () => {
    const sc = readFileSync(join(REFS, "scoring.md"), "utf8");
    for (const re of [/live P0/, /one judge says no/, /no judge passed calibration/, /planned judge left no line/, /under the run's bar/])
      expect(sc).toMatch(re);
    expect(sc).toMatch(/evals\/history\.jsonl/);
  });

  it("gate-contract.md documents the verdicts file shape and the sharded worklist name", () => {
    const gc = readFileSync(join(REFS, "gate-contract.md"), "utf8");
    expect(gc).toMatch(/"pairs"/);
    expect(gc).toMatch(/claimId/);
    expect(gc).toMatch(/VERIFY\.todo\.<i>\.json/);
  });

  it("SKILL.md documents the diff-scoped PR recipe (init --since → compare --gate)", () => {
    expect(raw).toContain("--since");
    expect(raw).toMatch(/compare[^\n]*--gate/);
  });

  it("ships the golden judge-calibration fixture with expected scores and tolerances", () => {
    const p = join(REFS, "calibration-run.json");
    const fx = JSON.parse(readFileSync(p, "utf8"));
    expect(fx.dimensions.length).toBeGreaterThanOrEqual(2);
    for (const d of fx.dimensions) {
      expect(typeof d.expected).toBe("number");
      expect(typeof d.tolerance).toBe("number");
    }
    expect(Object.keys(fx.artifacts).length).toBeGreaterThan(0);
  });
});
