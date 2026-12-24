import { type Dirent, lstatSync, readdirSync, statSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";
import type { Backlog, EvalConfig, Finding, FixTask, Severity, VerifyResult } from "./types.js";
import { SEVERITY_DEFS } from "./types.js";
import {
  exists,
  opportunityPriority,
  opportunityValue,
  parseEvidenceRef,
  readFindings,
  readJson,
  readText,
  resolveTargetAbs,
  SEV_ORDER,
  slug,
  writeJson,
  writeText,
} from "./util.js";

export interface BacklogOpts {
  out?: string;
  tdd?: boolean;
}

function targetsOf(f: Finding): string[] {
  const set = new Set<string>();
  for (const e of f.evidence ?? []) {
    const p = parseEvidenceRef(e.ref);
    if (!p.isTargetRef) continue; // skip run:/url: refs — they are not fixable target files
    set.add(p.path); // FIX-012: p.path strips a leading `analysis:` (the old inline parser did not)
  }
  return [...set];
}

// A card that tells the fix agent to create tests/foo.test.ts in a repo that
// keeps its tests colocated (foo.spec.ts) or under src/__tests__/ is pointing
// OUTSIDE the project's convention — and verify-fix then enshrines that wrong
// location. So probe the target for its dominant layout + suffix and follow it,
// falling back to today's tests/<name>.test.<ext> guess when nothing is found.
type TestLayout = "tests" | "test" | "__tests__" | "colocated" | null;
interface TestConvention {
  layout: TestLayout;
  suffix: ".test" | ".spec";
  /** Extension of the existing JS/TS tests, for a finding with no source file. */
  ext?: string;
  /** The tests run on Node's own runner: no manifest is needed to run them. */
  nodeTest?: boolean;
  /** JS tests that a bare `node --test` would not find by itself. */
  unlisted: string[];
}

const TEST_PATH_RE = /(\.test\.|\.spec\.|_test\.|(^|\/)test_|(^|\/)tests?\/|(^|\/)__tests__\/)/;
const CONV_SKIP = new Set(["node_modules", "dist", "build", "coverage", "out", "vendor", "__pycache__", ".next", ".cache", ".git"]);

function scanTestFiles(targetAbs: string, limit = 500): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    if (found.length >= limit) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (found.length >= limit) return;
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith(".") && !CONV_SKIP.has(e.name)) walk(p);
        continue;
      }
      // A dangling link or a socket is not a test, whatever its name says.
      if (!e.isFile() && !statSync(p, { throwIfNoEntry: false })?.isFile()) continue;
      const rel = relative(targetAbs, p).split(sep).join("/");
      if (TEST_PATH_RE.test(rel)) found.push(rel);
    }
  };
  walk(targetAbs);
  return found;
}

function detectTestConvention(targetAbs: string): TestConvention {
  const files = scanTestFiles(targetAbs);
  if (!files.length) return { layout: null, suffix: ".test", unlisted: [] };
  const spec = files.filter((f) => /\.spec\./.test(f)).length;
  const test = files.filter((f) => /\.test\./.test(f)).length;
  const suffix: ".test" | ".spec" = spec > test ? ".spec" : ".test";
  const has = (re: RegExp) => files.some((f) => re.test(f));
  const layout: TestLayout = has(/(^|\/)__tests__\//) ? "__tests__" : has(/^tests\//) ? "tests" : has(/^test\//) ? "test" : "colocated";
  const js = files.filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
  const ext = js[0]?.slice(js[0].lastIndexOf("."));
  const usesNodeTest = (f: string) => {
    try {
      return /\.[cm]?js$/.test(f) && /["']node:test["']/.test(readText(join(targetAbs, f)));
    } catch {
      return false; // unreadable: says nothing about the convention
    }
  };
  const nodeFiles = js.filter(usesNodeTest);
  const nodeTest = nodeFiles.length > 0;
  return { layout, suffix, unlisted: nodeFiles.filter((f) => !nodeFindsTest(f)), ...(ext ? { ext } : {}), ...(nodeTest ? { nodeTest } : {}) };
}

// `conv` is the target's test convention, detected ONCE per run (it depends only
// on the target, not the finding) and threaded in — see buildBacklog.
function guessTestFile(targets: string[], f: Finding, conv: TestConvention, targetAbs: string): string {
  const src = targets.find((t) => /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|php|rs)$/.test(t));
  if (!src) return `${conv.layout === "test" ? "test" : "tests"}/${slug(f.title)}${conv.suffix}${conv.ext ?? ".ts"}`;
  const dot = src.lastIndexOf(".");
  const ext = src.slice(dot);
  const stem = src.slice(0, dot); // path without the extension
  const dir = src.includes("/") ? src.slice(0, src.lastIndexOf("/")) : "";
  const name = stem.split("/").pop() ?? "target";
  // Go's test convention is fixed: colocated <name>_test.go regardless of layout.
  if (ext === ".go") return `${stem}_test.go`;
  const inDir = (base: string) => (dir ? `${dir}/${base}` : base);
  if (ext === ".py") {
    if (conv.layout === "colocated") return inDir(`test_${name}.py`);
    return `${conv.layout && conv.layout !== "__tests__" ? conv.layout : "tests"}/test_${name}.py`;
  }
  // Rust integration tests live in tests/<name>.rs of the crate, not of the workspace.
  if (ext === ".rs") return posix.join(nearest(targetAbs, src, "Cargo.toml") ?? "", "tests", `${name}.rs`);
  const suffix = conv.suffix;
  if (conv.layout === "colocated") return `${stem}${suffix}${ext}`;
  if (conv.layout === "__tests__") return inDir(`__tests__/${name}${suffix}${ext}`);
  const base = conv.layout ?? "tests"; // "tests" | "test"
  return `${base}/${name}${suffix}${ext}`;
}

// The convention guess can collide with a test file the target ALREADY ships
// (e.g. src/foo.ts's finding guesses tests/foo.test.ts and that file already
// exists and is green). Suggesting that pre-existing file as the RED test is a
// TDD-gate hole: verify-fix would see the file exist and green-stamp the task
// with NO failing-test-first authored. So when the guess already exists, derive
// a fresh, TASK-specific path that does not exist at backlog time — inserting the
// task id so the path stays a recognizable test file for the runner.
function distinctTestPath(rel: string, disc: string): string {
  // JS/TS/… .test./.spec. — insert before the marker so `*.test.js` still matches.
  if (/\.(test|spec)\./.test(rel)) return rel.replace(/\.(test|spec)\./, `.${disc}.$1.`);
  // Go colocated <name>_test.go — keep the trailing _test.<ext>.
  if (/_test\.[^./]+$/.test(rel)) return rel.replace(/_test\.([^./]+)$/, `.${disc}_test.$1`);
  // Python test_<name>.py / Rust tests/<name>.rs: the file name is a module name,
  // where a dot or a dash cannot be loaded.
  if (/\.(py|rs)$/.test(rel)) return rel.replace(/\.([^./]+)$/, `_${disc.toLowerCase().replace(/-/g, "_")}.$1`);
  return rel.replace(/\.([^./]+)$/, `.${disc}.$1`);
}
// `taken` holds the paths given to earlier tasks: one test file shared by two tasks
// would let the first one's test vouch for the second.
function freshTestFile(guess: string, disc: string, targetAbs: string, taken: Set<string>): string {
  // lstat: a dangling symlink occupies the path, and writing it would land elsewhere.
  const used = (rel: string) => taken.has(rel.toLowerCase()) || lstatSync(join(targetAbs, rel), { throwIfNoEntry: false }) !== undefined;
  if (!used(guess)) return guess; // the conventional guess is already new
  let candidate = distinctTestPath(guess, disc);
  for (let n = 2; used(candidate); n++) candidate = distinctTestPath(guess, `${disc}-${n}`);
  return candidate;
}

// A runnable test entrypoint detected from the target's manifest — verify-fix
// replays verify.command verbatim through a shell, so prose must be a last resort.
function detectVerifyCommand(targetAbs: string, conv: TestConvention): string | null {
  if (exists(join(targetAbs, "package.json"))) {
    const pkg = readJson<{ scripts?: Record<string, string> }>(join(targetAbs, "package.json"));
    if (pkg.scripts?.test) {
      if (exists(join(targetAbs, "pnpm-lock.yaml"))) return "pnpm test";
      if (exists(join(targetAbs, "yarn.lock"))) return "yarn test";
      return "npm test";
    }
  }
  if (exists(join(targetAbs, "go.mod"))) return "go test ./...";
  if (exists(join(targetAbs, "Cargo.toml"))) return "cargo test";
  if (exists(join(targetAbs, "pytest.ini")) || exists(join(targetAbs, "pyproject.toml"))) return "pytest";
  if (conv.nodeTest) return "node --test";
  return null;
}

// Directory (target-relative, "" = the root) of the manifest that owns a file.
function nearest(targetAbs: string, file: string, manifest: string): string | null {
  for (let dir = posix.dirname(file); ; dir = posix.dirname(dir)) {
    if (exists(join(targetAbs, dir, manifest))) return dir === "." ? "" : dir;
    if (dir === "." || dir === "/" || dir === posix.dirname(dir)) return null;
  }
}

// `node --test` given no path runs only the files whose name it knows.
const nodeFindsTest = (file: string): boolean =>
  /\.[cm]?js$/.test(file) && (/(^|\/)test\//.test(file) || /(^|\/)(test|test-[^/]+|[^/]+[._-]test)\.[cm]?js$/.test(file));
const BARE_NODE_TEST_RE = /^node\s(?:[^&|;]*\s)?--test(?:\s+--\S+)*$/;

// The bare `node --test` behind a verify command when it would skip this test file,
// and so exit 0 whatever the test says. Also read by verify-fix, for older backlogs.
export function nodeRunnerSkipping(targetAbs: string, command: string, testFile: string): string | null {
  let runner = command.trim();
  if (/^(npm|pnpm|yarn) (run )?test$/.test(runner)) {
    try {
      runner = readJson<{ scripts?: Record<string, string> }>(join(targetAbs, "package.json")).scripts?.test?.trim() ?? "";
    } catch {
      return null;
    }
  }
  return BARE_NODE_TEST_RE.test(runner) && !nodeFindsTest(testFile) ? runner : null;
}

const shellQuote = (s: string): string => (/^[\w./@-]+$/.test(s) ? s : process.platform === "win32" ? `"${s}"` : `'${s.replace(/'/g, "'\\''")}'`);

const PROSE_COMMAND = "run the new test (must pass) + the full suite (nothing regresses)";

// The suite command plus, when it would not reach this task's test, the command that
// does. Prose when nothing detected can run it: it fails in a shell, and a suite that
// never saw the new test must not vouch for the task.
function verifyCommandFor(testFile: string, suite: string | null, targetAbs: string, conv: TestConvention): string {
  if (!suite) return PROSE_COMMAND;
  const file = shellQuote(testFile);
  if (testFile.endsWith(".rs")) {
    const crate = nearest(targetAbs, testFile, "Cargo.toml");
    if (crate === null) return PROSE_COMMAND;
    return suite === "cargo test" && !crate ? suite : `${suite} && cargo test --manifest-path ${shellQuote(posix.join(crate, "Cargo.toml"))}`;
  }
  if (testFile.endsWith(".go")) {
    const mod = nearest(targetAbs, testFile, "go.mod");
    if (mod === null) return PROSE_COMMAND;
    return suite === "go test ./..." && !mod ? suite : `${suite} && cd ${shellQuote(mod || ".")} && go test ./...`;
  }
  if (testFile.endsWith(".py")) {
    const narrowed = ["pytest.ini", "pyproject.toml"].some(
      (f) => exists(join(targetAbs, f)) && /\b(testpaths|python_files)\b/.test(readText(join(targetAbs, f))),
    );
    return suite === "pytest" && !narrowed ? suite : `${suite} && pytest ${file}`;
  }
  if (!/\.[cm]?[jt]sx?$/.test(testFile)) return PROSE_COMMAND;
  if (suite === "node --test") {
    const extra = [...conv.unlisted.map(shellQuote), ...(nodeFindsTest(testFile) ? [] : [file])];
    return extra.length ? `${suite} && node --test ${extra.join(" ")}` : suite;
  }
  if (/^(cargo|go|pytest)\b/.test(suite)) return conv.nodeTest ? `${suite} && node --test ${file}` : PROSE_COMMAND;
  const runner = nodeRunnerSkipping(targetAbs, suite, testFile);
  return runner ? `${suite} && ${runner} ${file}` : suite;
}

// The tasks verify-fix closed, by finding: the ids are positions, and a finding
// recorded since moves them. One whose test is gone is open again.
function closedTasks(runDir: string, targetAbs: string): Map<string, FixTask> {
  let tasks: FixTask[];
  try {
    tasks = readJson<Backlog>(join(runDir, "BACKLOG.json")).tasks;
  } catch {
    return new Map(); // no earlier backlog, or one that says nothing
  }
  return new Map((tasks ?? []).filter((t) => t.status === "done" && exists(resolve(targetAbs, t.red.testFile))).map((t) => [t.findingId, t]));
}

export function buildBacklog(runDir: string, opts: BacklogOpts = {}): Backlog {
  const cfg = readJson<EvalConfig>(join(runDir, "eval.config.json"));
  const findingsPath = join(runDir, "findings.json");
  if (!exists(findingsPath)) throw new Error("no findings.json — record findings first (see agents/findings.md), then re-run backlog");
  const doc = readFindings(runDir);
  const failed = new Set<string>();
  const vpath = join(runDir, "VERIFY.json");
  if (exists(vpath)) {
    const v = readJson<VerifyResult>(vpath);
    for (const id of v.failures ?? []) failed.add(id);
  }
  const targetAbs = resolveTargetAbs(cfg.targetAbs, cfg.target, runDir);
  // Detect the target's test convention + runnable verify command ONCE — both
  // depend only on the target, so recomputing them per finding walked the test
  // tree and re-read the manifest O(findings) times for identical results.
  const conv = detectTestConvention(targetAbs);
  const verifyCommand = detectVerifyCommand(targetAbs, conv);
  const prio = (f: Finding): Severity => (f.kind === "opportunity" ? opportunityPriority(f.impact) : f.severity);
  const confirmed = (doc.findings ?? [])
    .filter((f) => f.status !== "dismissed" && !failed.has(f.id))
    .sort((a, b) => {
      const pa = SEV_ORDER[prio(a)] ?? 9;
      const pb = SEV_ORDER[prio(b)] ?? 9;
      if (pa !== pb) return pa - pb;
      // within a band, rank opportunities by value (impact/effort); defects keep order
      const va = a.kind === "opportunity" ? opportunityValue(a.impact, a.effort) : 0;
      const vb = b.kind === "opportunity" ? opportunityValue(b.impact, b.effort) : 0;
      return vb - va;
    });

  const closed = closedTasks(runDir, targetAbs);
  const taken = new Set<string>();
  const tasks: FixTask[] = confirmed.map((f, i) => {
    const targets = targetsOf(f);
    const isOpp = f.kind === "opportunity";
    const id = `FIX-${String(i + 1).padStart(3, "0")}`;
    const rationale = f.failureScenario || f.statement;
    // A finding written anew under the same id is new work.
    const before = closed.get(f.id);
    const done = before && before.title === f.title && before.rationale === rationale ? before : undefined;
    // Never point the RED test at a file the target already ships — pick a fresh,
    // task-specific path and record that the agent is expected to AUTHOR it, so
    // verify-fix can fail closed unless a genuine failing-test-first was written.
    const testFile = done?.red.testFile ?? freshTestFile(guessTestFile(targets, f, conv, targetAbs), id, targetAbs, taken);
    taken.add(testFile.toLowerCase());
    return {
      id,
      findingId: f.id,
      kind: f.kind ?? "defect",
      priority: prio(f),
      title: f.title,
      rationale,
      targets,
      red: {
        testFile,
        expectedNew: done ? done.red.expectedNew : !exists(join(targetAbs, testFile)),
        description: isOpp
          ? `Write a spec/characterization test that pins the desired behavior: ${f.recommendation || f.statement}`
          : f.failureScenario
            ? `Write a failing test that reproduces: ${f.failureScenario}`
            : `Write a failing test asserting the correct behavior for: ${f.statement}`,
      },
      green: {
        change:
          f.recommendation ||
          (isOpp
            ? "Implement the improvement so the spec test passes."
            : "Make the minimal change that turns the RED test green — without weakening any gate."),
      },
      verify: {
        // Prefer the runner detected from the target's own manifest/lockfile —
        // verify-fix replays this verbatim through a shell, so a hardcoded pnpm
        // string misleads an npm/yarn/bun target. Prose is only a last resort.
        command: verifyCommandFor(testFile, verifyCommand, targetAbs, conv),
      },
      dependsOn: [],
      ...(done ? { status: "done" as const, verifiedAt: done.verifiedAt } : {}),
    };
  });

  // Two tasks touching the same file must not run in parallel: chain each task
  // to the previous holder of each of its target files. Backward-only edges in
  // priority order — a cycle is impossible by construction.
  const lastByFile = new Map<string, string>();
  for (const t of tasks) {
    const deps = new Set<string>();
    for (const file of t.targets) {
      const prev = lastByFile.get(file);
      if (prev) deps.add(prev);
    }
    t.dependsOn = [...deps];
    for (const file of t.targets) lastByFile.set(file, t.id);
  }

  const out = opts.out ?? runDir;
  const backlog: Backlog = { target: cfg.targetAbs, generatedFrom: runDir, tasks };
  writeJson(join(out, "BACKLOG.json"), backlog);
  writeText(join(out, "REMEDIATION.md"), renderRemediation(backlog, cfg));
  if (opts.tdd) {
    const byId = new Map(doc.findings.map((f) => [f.id, f]));
    for (const t of tasks) writeText(join(out, "fixes", `${t.id}-${slug(t.title)}.md`), renderFixCard(t, byId.get(t.findingId)));
  }
  return backlog;
}

function renderRemediation(bl: Backlog, cfg: EvalConfig): string {
  const groups: Record<string, FixTask[]> = { P0: [], P1: [], P2: [] };
  for (const t of bl.tasks) (groups[t.priority] ?? (groups[t.priority] = [])).push(t);
  const section = (sev: string, label: string) => {
    const items = groups[sev] ?? [];
    if (!items.length) return "";
    return `\n## ${label} (${items.length})\n\n${items.map((t) => `- **${t.id}** ${t.title} — ${t.rationale}\n  - fix: ${t.green.change}\n  - targets: ${t.targets.join(", ") || "—"}`).join("\n")}\n`;
  };
  return `# Remediation plan — ${cfg.target}

Target: \`${bl.target}\` · ${bl.tasks.length} fix task(s), most impactful first.
Each task has a matching TDD card under \`fixes/\` (RED failing test → GREEN change → VERIFY).
${(["P0", "P1", "P2"] as const).map((s) => section(s, `${s} — ${SEVERITY_DEFS[s].label}: ${SEVERITY_DEFS[s].meaning}`)).join("")}`;
}

function renderFixCard(t: FixTask, f?: Finding): string {
  const evidence = (f?.evidence ?? []).map((e) => `\`${e.ref}\``).join(", ") || "—";
  const tag = t.kind === "opportunity" ? `OPPORTUNITY · impact ${f?.impact ?? "?"} · effort ${f?.effort ?? "?"}` : "DEFECT";
  return `# ${t.id} — ${t.title}  (${t.priority} · ${tag})

**${t.kind === "opportunity" ? "Opportunity" : "Finding"} ${t.findingId}:** ${f?.statement ?? t.rationale}
**Evidence:** ${evidence}
**Why it matters:** ${t.rationale}

## RED — write this test first
${t.red.description}

Suggested test file: \`${t.red.testFile}\`
Run it and watch it FAIL before you touch the implementation.

## GREEN — make it pass
${t.green.change}

Touch only: ${t.targets.map((x) => `\`${x}\``).join(", ") || "the relevant module"}

## VERIFY
\`${t.verify.command}\`
The RED test now passes and no existing test regresses.
`;
}
