import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { defaultDimensions } from "../src/rubrics.js";
import { commandHelp } from "../src/cli.js";
import { FLAG_SPEC } from "../src/cliargs.js";
import { SEVERITY_DEFS, VALID_SEVERITIES } from "../src/types.js";

// What the references repeat from the code is compared with the code here, so
// that changing one side without the other fails the build.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_DIR = join(ROOT, "skills", "ultraeval");
const REFS = join(SKILL_DIR, "references");
const BUNDLE = join(ROOT, "scripts", "ultraeval.mjs");

const ref = (name: string): string => readFileSync(join(REFS, name), "utf8");

/** Rows of the first markdown table that follows `heading`, split into trimmed cells. */
function tableUnder(md: string, heading: string): string[][] {
  const start = md.indexOf(heading);
  if (start < 0) throw new Error(`heading not found: ${heading}`);
  const rows: string[][] = [];
  for (const line of md.slice(start).split("\n").slice(1)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) {
      if (rows.length) break; // table ended
      continue; // prose between the heading and the table
    }
    const cells = trimmed
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // separator row
    rows.push(cells);
  }
  return rows.slice(1); // drop the header row
}

describe("docs drift — methodology.md vs src/rubrics.ts", () => {
  // `init` writes ids, weights and standards into the run, so the page does not
  // repeat them. What it owes is a way to measure every dimension a run can carry.
  const CATEGORIES: [string, "skill" | "codebase", string][] = [
    ["## Skill", "skill", ""],
    ["## Codebase", "codebase", ""],
    ["## Security tool", "codebase", "security"],
    ["## Requirements", "codebase", "requirements"],
    ["## Métier", "codebase", "métier"],
    ["## Research", "codebase", "research"],
  ];
  for (const [heading, kind, category] of CATEGORIES)
    it(`${heading.replace("## ", "")} has one measured row per shipped dimension`, () => {
      const rows = tableUnder(ref("methodology.md"), heading);
      expect(rows.map((r) => r[0]?.replaceAll("`", ""))).toEqual(defaultDimensions(kind, category).map((d) => d.id));
      for (const r of rows) expect(r[2]?.split(" / ").length, `${r[0]} needs anchors at 0, 3 and 5`).toBeGreaterThanOrEqual(3);
    });

  it("covers exactly the dimensions the web and CLI categories add to the base", () => {
    const base = defaultDimensions("codebase", "").map((d) => d.id);
    const added = ["web app", "CLI"].flatMap((c) => defaultDimensions("codebase", c).filter((d) => !base.includes(d.id)));
    expect(tableUnder(ref("methodology.md"), "## Added for web and CLI").map((r) => r[0]?.replaceAll("`", ""))).toEqual(added.map((d) => d.id));
  });

  it("every shipped dimension names at least one standard in the run", () => {
    for (const [, kind, category] of CATEGORIES)
      for (const d of defaultDimensions(kind, category)) expect(d.anchors?.length, `${category || kind} / ${d.id}`).toBeGreaterThan(0);
  });
});

describe("docs drift — gate-contract.md severity table vs SEVERITY_DEFS", () => {
  it("documents every severity with the codified label", () => {
    const rows = tableUnder(ref("gate-contract.md"), "## Severity");
    expect(rows.map((r) => r[0])).toEqual([...VALID_SEVERITIES]);
    for (const row of rows) {
      const def = SEVERITY_DEFS[row[0] as keyof typeof SEVERITY_DEFS];
      expect(row[1]).toBe(def.label);
    }
  });
});

describe("docs drift — the engine surface is documented in the skill", () => {
  // What a subagent can actually reach: SKILL.md + everything under references/.
  // DOCUMENTATION.md and README.md do NOT ship in the installed bundle, so a
  // flag documented only there is invisible to the agent that needs it.
  const shipped = [
    readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8"),
    ...readdirSync(REFS)
      .filter((f) => f.endsWith(".md"))
      .map((f) => ref(f)),
  ].join("\n");

  const help = execFileSync("node", [BUNDLE, "--help"], { encoding: "utf8" });

  // The `mcp` surface is exempt on the same reasoning that motivates this
  // whole suite. It exists because a command or flag the agent cannot see is
  // one it cannot use — but the agent driving SKILL.md uses the CLI, and
  // `ultraeval mcp` serves OTHER hosts (Cursor, Zed, Claude Desktop) that never
  // read SKILL.md. Documenting it there would push this agent toward a path it
  // has no use for. It is documented in README.md instead, which is where
  // someone wiring up an MCP client actually looks.
  const MCP_ONLY_FLAGS = ["--transport", "--port", "--bind", "--allow-origin", "--max-response-bytes", "--allow-write", "--allow-remote"];
  const MCP_ONLY_COMMANDS = ["mcp"];

  it("every command the engine advertises appears in the skill docs", () => {
    const commands = help
      .split("\n")
      .map((l) => /^ {2}([a-z][a-z-]+) {2,}[[-]/.exec(l)?.[1])
      .filter((c): c is string => Boolean(c));
    expect(commands.length).toBeGreaterThan(10); // the extractor still works
    const missing = commands.filter((c) => !MCP_ONLY_COMMANDS.includes(c) && !shipped.includes(c));
    expect(missing, `commands in --help but not in SKILL.md/references: ${missing.join(", ")}`).toEqual([]);
  });

  // The skill sends its reader to `<command> --help` instead of listing every
  // flag, so that is where each flag the parser accepts has to be.
  it("every flag a command accepts is in that command's help", () => {
    for (const [cmd, flags] of Object.entries(FLAG_SPEC)) {
      if (cmd === "orchestrate") continue; // alias, documented under `plan`
      const text = commandHelp(cmd) ?? "";
      const missing = Object.keys(flags).filter((f) => !text.includes(`--${f}`));
      expect(missing, `${cmd} --help does not mention: ${missing.join(", ")}`).toEqual([]);
    }
    expect(shipped).toContain("--help");
  });

  it("keeps the MCP surface out of the skill docs, not merely absent from them", () => {
    // The exemptions above are a decision, not an oversight. If someone later
    // documents `--transport` in SKILL.md, that decision has been reversed and
    // should be reversed deliberately — so this fails and makes them say so.
    for (const f of MCP_ONLY_FLAGS) {
      expect(shipped.includes(f), `${f} is an MCP-server flag; the skill drives the CLI and should not mention it`).toBe(false);
    }
  });

  it("still sees the mcp command, so the exemption is real rather than a regex accident", () => {
    // The command extractor used to require `  <name>  --`, which `mcp` misses
    // because its first token is `[--transport`. That made it invisible by
    // luck, not by decision — the pattern now matches both, so the exemption
    // above is what excludes it.
    const commands = help
      .split("\n")
      .map((l) => /^ {2}([a-z][a-z-]+) {2,}[[-]/.exec(l)?.[1])
      .filter((c): c is string => Boolean(c));
    expect(commands).toContain("mcp");
  });
});
