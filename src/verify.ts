import { readdirSync, renameSync, rmSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { CAPS, VALID_VERDICTS } from "./types.js";
import type { EvalConfig, Finding, FindingsDoc, Verdict, VerdictItem, VerdictsFile, VerifyPair, VerifyResult, VerifyTodo } from "./types.js";
import {
  exists,
  extractContext,
  parseEvidenceRef,
  readFindings,
  readJson,
  resolveEvidence,
  resolveTargetAbs,
  SEV_ORDER,
  writeJson,
  writeText,
} from "./util.js";

export interface VerifyOpts {
  maxVerify?: number;
  shards?: number;
  shard?: number;
  honeypots?: number;
}

// Deterministic PRNG — honeypot planting must reproduce byte-identically from
// the run's provenance (no Math.random: a re-run is a re-audit, not a reshuffle).
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Phase A — build the claim<->evidence worklist a skeptic fills in.
export function buildWorklist(runDir: string, maxVerify: number = CAPS.maxVerify): VerifyTodo {
  const cfg = readJson<EvalConfig>(join(runDir, "eval.config.json"));
  const doc = readFindings(runDir);
  const findings = (doc.findings ?? []).filter((f) => f.status !== "dismissed").sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9));
  const pairs: VerifyPair[] = [];
  let beyondCap = 0;
  // One run-scoped read cache shared by resolveEvidence (range-check) and
  // extractContext (digest) so each cited file is read once per worklist build.
  const resolveOpts = { targetAbs: resolveTargetAbs(cfg.targetAbs, cfg.target, runDir), runDir, lineCache: new Map() };
  for (const f of findings) {
    for (const e of f.evidence ?? []) {
      if (pairs.length >= maxVerify) {
        if (parseEvidenceRef(e.ref).gradeable) beyondCap++;
        continue;
      }
      const r = resolveEvidence(e.ref, resolveOpts);
      if (r.kind === "url") continue; // an external URL cannot be graded offline
      // A path ref the engine REFUSES to read (it escapes the target/run dir,
      // lexically or through a symlink) is not silently dropped: the skeptic
      // gets the diagnostic where the digest would be, so an uncheckable
      // citation stays visible in the gate instead of disappearing from it.
      const digest = r.resolved && r.absPath ? extractContext(r.absPath, r.lineStart, r.lineEnd, 2, resolveOpts.lineCache) : `(unresolved: ${r.reason})`;
      pairs.push({ claimId: f.id, evidenceRef: e.ref, claim: f.statement, digest, verdict: null, note: "" });
    }
  }
  return { run: runDir, pairs, ...(beyondCap ? { beyondCap } : {}) };
}

const pairKey = (v: { claimId: string; evidenceRef?: string }) => `${v.claimId}␟${v.evidenceRef ?? ""}`;

// The cited pairs no verdict answers, within the default cap and beyond it. A row
// without evidenceRef stands for a finding that cites one place, never for several;
// a row stamped with the claim it graded says nothing about a claim edited since.
export function ungradedPairs(runDir: string, verdicts: VerdictItem[]): { required: VerifyPair[]; beyondCap: VerifyPair[]; total: number } {
  const all = buildWorklist(runDir, Number.POSITIVE_INFINITY).pairs;
  const refs = new Map<string, Set<string>>();
  for (const p of all) refs.set(p.claimId, (refs.get(p.claimId) ?? new Set()).add(p.evidenceRef));
  const rows = new Map((verdicts ?? []).filter((v) => v && VALID_VERDICTS.includes(v.verdict)).map((v) => [pairKey(v), v]));
  const ungraded = (p: VerifyPair) => {
    const row = rows.get(pairKey(p)) ?? (refs.get(p.claimId)?.size === 1 ? rows.get(pairKey({ claimId: p.claimId })) : undefined);
    return !row || (row.gradedClaim !== undefined && row.gradedClaim !== p.claim);
  };
  return { required: all.slice(0, CAPS.maxVerify).filter(ungraded), beyondCap: all.slice(CAPS.maxVerify).filter(ungraded), total: all.length };
}

// Regenerating a worklist must not erase the verdicts someone wrote in it.
function setFilledAside(path: string): string | undefined {
  if (!exists(path)) return undefined;
  let filled = true; // unreadable = edited by hand: keep it
  try {
    const data = readJson<VerdictsFile | VerdictItem[]>(path);
    const rows = Array.isArray(data) ? data : data?.pairs;
    // Rows under another name are what `--apply` refuses: they are to be moved, not lost.
    filled = !Array.isArray(rows) || rows.some((p) => p?.verdict || p?.note);
  } catch {}
  if (!filled) return undefined;
  let n = 1;
  const saved = () => path.replace(/\.json$/, `.saved-${n}.json`);
  while (exists(saved())) n++;
  renameSync(path, saved());
  return saved();
}

export function runVerify(runDir: string, opts: VerifyOpts = {}): VerifyTodo {
  // --shard and --shards are one knob in two halves. Half of it used to be
  // ignored in silence AND fall through to the UNSHARDED filenames, so a
  // skeptic told to grade slice i would overwrite the whole worklist with its
  // slice — the pairs it never saw simply vanished from the gate. Refuse.
  if (opts.shard !== undefined && !opts.shards) throw new Error("--shard requires --shards <n> (a shard index alone would overwrite the full worklist)");
  if (opts.shards !== undefined && opts.shard === undefined) throw new Error("--shards requires --shard <i> (which slice should this skeptic grade?)");
  if (opts.shards !== undefined && opts.shard !== undefined && (opts.shard < 0 || opts.shard >= opts.shards))
    throw new Error(`--shard ${opts.shard} is out of range for --shards ${opts.shards} (expected 0..${opts.shards - 1})`);
  const full = buildWorklist(runDir, opts.maxVerify);
  let pairs = full.pairs;
  if (opts.shards && opts.shard !== undefined) pairs = pairs.filter((_, i) => i % (opts.shards as number) === opts.shard);
  const sh = opts.shards !== undefined && opts.shard !== undefined;
  let planted: number | undefined;
  dropReplacedTruth(runDir, sh ? opts.shards : undefined, opts.shard);
  if (opts.honeypots && opts.honeypots > 0) {
    const h = plantHoneypots(runDir, pairs, opts.honeypots, opts.shard);
    pairs = h.pairs;
    planted = h.planted; // may be < requested (or 0) when the run is too small to cross-pair
  }
  const out: VerifyTodo = { run: runDir, pairs };
  const todoPath = join(runDir, sh ? `VERIFY.todo.${opts.shard}.json` : "VERIFY.todo.json");
  const saved = setFilledAside(todoPath);
  writeJson(todoPath, out);
  writeText(join(runDir, sh ? `VERIFY.${opts.shard}.md` : "VERIFY.md"), renderWorklistMd(out));
  // Surface the honeypot count to the caller AFTER writing — the on-disk
  // worklist stays a clean { run, pairs } the skeptic fills in.
  if (planted !== undefined) out.planted = planted;
  if (full.beyondCap) out.beyondCap = full.beyondCap;
  if (saved) out.saved = saved;
  return out;
}

// The traps of a worklist this one replaces are gone with it: their ids are the next
// free ones, so a finding recorded since takes one of them, and its verdict would be
// read as a trap's. A slice replaces its own index and whatever is not a slice of N.
function dropReplacedTruth(runDir: string, shards?: number, shard?: number): void {
  for (const e of readdirSync(runDir)) {
    const m = /^VERIFY\.honeypots(?:\.(\d+))?\.json$/.exec(e);
    if (!m) continue;
    const i = m[1] === undefined ? undefined : Number(m[1]);
    if (shards === undefined || i === undefined || i === shard || i >= shards) rmSync(join(runDir, e), { force: true });
  }
}

// Fabricate N trap pairs — one finding's claim glued to ANOTHER finding's
// evidence digest (preferring a different file). The correct verdict is always
// unsupported/refuted; a skeptic who grades one `supported` is rubber-stamping.
// Ground truth goes to VERIFY.honeypots(.<shard>).json — NEVER into a prompt.
function plantHoneypots(runDir: string, pairs: VerifyPair[], n: number, shard?: number): { pairs: VerifyPair[]; planted: number } {
  if (pairs.length < 2) return { pairs, planted: 0 }; // nothing to cross-pair against
  const cfg = readJson<EvalConfig>(join(runDir, "eval.config.json"));
  const doc = readJson<FindingsDoc>(join(runDir, "findings.json"));
  const seedHex = cfg.provenance?.dimensionsHash ?? "0";
  const rng = mulberry32((Number.parseInt(seedHex.slice(0, 8), 16) || 1) + (shard ?? 0));
  let maxN = 0;
  for (const f of doc.findings ?? []) {
    const m = /^F(\d+)$/.exec(f.id);
    if (m?.[1]) maxN = Math.max(maxN, Number(m[1]));
  }
  const offset = (shard ?? 0) * n;
  // Whole-ref path key (scheme intact, :line stripped) — two pairs share a file
  // when these match; a trap prefers a different file. See parseEvidenceRef.
  const pathOf = (ref: string) => parseEvidenceRef(ref).rawPath;
  const real = [...pairs];
  const traps: VerifyPair[] = [];
  for (let k = 0; k < n; k++) {
    const a = real[Math.floor(rng() * real.length)] as VerifyPair;
    // Cross-finding ONLY: a trap must never borrow the claim's own sibling
    // evidence (a multi-file finding's other ref genuinely supports the claim).
    const others = real.filter((p) => p.claimId !== a.claimId);
    const elsewhere = others.filter((p) => pathOf(p.evidenceRef) !== pathOf(a.evidenceRef));
    const pool = elsewhere.length ? elsewhere : others;
    if (!pool.length) break;
    const b = pool[Math.floor(rng() * pool.length)] as VerifyPair;
    traps.push({ claimId: `F${maxN + offset + k + 1}`, evidenceRef: b.evidenceRef, claim: a.claim, digest: b.digest, verdict: null, note: "" });
  }
  const mixed = [...pairs];
  for (const t of traps) mixed.splice(Math.floor(rng() * (mixed.length + 1)), 0, t);
  // Only stamp ground truth when traps were actually planted — an empty file
  // would masquerade as skeptic-QC coverage that never ran.
  if (traps.length) {
    const truthName = shard !== undefined ? `VERIFY.honeypots.${shard}.json` : "VERIFY.honeypots.json";
    writeJson(join(runDir, truthName), {
      note: "ground truth for planted honeypot pairs — never paste this file into a skeptic prompt",
      claimIds: traps.map((t) => t.claimId),
    });
  }
  return { pairs: mixed, planted: traps.length };
}

// Union of the unsharded + sharded ground-truth files.
function loadHoneypotIds(runDir: string): Set<string> {
  const ids = new Set<string>();
  const files = [join(runDir, "VERIFY.honeypots.json")];
  if (exists(runDir)) for (const e of readdirSync(runDir)) if (/^VERIFY\.honeypots\.\d+\.json$/.test(e)) files.push(join(runDir, e));
  for (const f of files) {
    if (!exists(f)) continue;
    for (const id of readJson<{ claimIds?: string[] }>(f).claimIds ?? []) ids.add(id);
  }
  return ids;
}

function renderWorklistMd(todo: VerifyTodo): string {
  const lines = [
    "# Verification worklist",
    "",
    "For each pair: read the digest, judge whether it SUPPORTS the finding, write a verdict.",
    "Verdicts: `supported` · `partial` · `refuted` · `unsupported`.",
    "",
  ];
  for (const p of todo.pairs) {
    lines.push(`## ${p.claimId} · ${p.evidenceRef}`);
    lines.push(`**Finding:** ${p.claim}`);
    lines.push("```", p.digest, "```");
    lines.push("**Verdict:** ______  ·  **Note:** ______", "");
  }
  return `${lines.join("\n")}\n`;
}

// Phase B — reduce filled verdicts to a pass/fail ledger.
export function reduceVerdicts(verdicts: VerdictItem[], findings: Finding[]): VerifyResult {
  const nonDismissed = (findings ?? []).filter((f) => f.status !== "dismissed").map((f) => f.id);
  const valid = (verdicts ?? []).filter((v) => v && VALID_VERDICTS.includes(v.verdict as Verdict));
  // Support counts only for a place the finding cites today; a refusal always does.
  const cited = new Map((findings ?? []).map((f) => [f.id, new Set((Array.isArray(f.evidence) ? f.evidence : []).map((e) => e?.ref))]));
  const beside = (v: VerdictItem) => v.evidenceRef !== undefined && cited.get(v.claimId)?.has(v.evidenceRef) === false;
  const clean = valid.filter((v) => !((v.verdict === "supported" || v.verdict === "partial") && beside(v)));
  const byFinding = new Map<string, VerdictItem[]>();
  for (const v of clean) {
    const arr = byFinding.get(v.claimId) ?? [];
    arr.push(v);
    byFinding.set(v.claimId, arr);
  }
  let supported = 0;
  let partial = 0;
  let refuted = 0;
  let unsupported = 0;
  for (const v of clean) {
    if (v.verdict === "supported") supported++;
    else if (v.verdict === "partial") partial++;
    else if (v.verdict === "refuted") refuted++;
    else unsupported++;
  }
  const failures: string[] = [];
  for (const [fid, vs] of byFinding) {
    const anyRefuted = vs.some((v) => v.verdict === "refuted");
    const anySupport = vs.some((v) => v.verdict === "supported" || v.verdict === "partial");
    if (anyRefuted || !anySupport) failures.push(fid);
  }
  const unadjudicated = nonDismissed.filter((id) => !byFinding.has(id));
  // Nothing graded is not a pass: a skeptic that failed returns its worklist
  // unfilled, and that used to print PASS and exit 0.
  return {
    ok: failures.length === 0 && !unadjudicated.length,
    adjudicated: clean.length,
    supported,
    partial,
    refuted,
    unsupported,
    failures,
    unadjudicated,
    verdicts: valid,
  };
}

interface LoadedVerdicts {
  verdicts: VerdictItem[];
  ignored: NonNullable<VerifyResult["ignored"]>;
  overridden: NonNullable<VerifyResult["overridden"]>;
}

function loadVerdicts(runDir: string, spec: string): LoadedVerdicts {
  const files = spec.includes(",") ? spec.split(",").map((s) => s.trim()) : [spec];
  const merged = new Map<string, VerdictItem>();
  const ignored: LoadedVerdicts["ignored"] = [];
  const overridden: LoadedVerdicts["overridden"] = [];
  for (const f of files) {
    // Resolve as given (cwd) first, else relative to the run dir — so `--apply
    // verdicts.json` works whether the file sits in cwd or inside the run.
    const p = exists(f) ? f : isAbsolute(f) ? f : resolve(runDir, f);
    if (!exists(p)) throw new Error(`verdicts file not found: ${p} — pass the filled VERIFY.todo.json or a {"pairs":[...]} file`);
    const data = readJson<VerdictsFile | VerdictItem[]>(p);
    // Fail fast on a wrong-shaped document instead of reducing to an empty set
    // and reporting "PASS 0 adjudicated" — the shape stumble seen in real runs
    // is a {"verdicts":[...]} file where {"pairs":[...]} was expected.
    const items = Array.isArray(data) ? data : Array.isArray(data.pairs) ? data.pairs : null;
    if (items === null) {
      throw new Error(
        `verdicts file ${p} has no "pairs" array — pass the filled VERIFY.todo.json shape: ` +
          `{"pairs":[{"claimId":"F1","evidenceRef":"src/app.ts:42","verdict":"supported|partial|refuted|unsupported","note":"…"}]}`,
      );
    }
    for (const v of items) {
      const at = { claimId: v.claimId, ...(v.evidenceRef ? { evidenceRef: v.evidenceRef } : {}) };
      // An unfilled or misspelled row is not a verdict: it must not erase the one
      // another file carries for the same pair.
      if (!VALID_VERDICTS.includes(v.verdict)) {
        if (v.verdict) ignored.push({ ...at, verdict: String(v.verdict) });
        continue;
      }
      const k = pairKey(v);
      const before = merged.get(k);
      if (before && before.verdict !== v.verdict) overridden.push({ ...at, from: before.verdict, to: v.verdict });
      merged.set(k, v);
    }
  }
  return { verdicts: [...merged.values()], ignored, overridden };
}

export function applyVerdicts(runDir: string, spec: string): VerifyResult {
  const doc = readFindings(runDir);
  const { verdicts: all, ignored, overridden } = loadVerdicts(runDir, spec);
  const trapIds = loadHoneypotIds(runDir);
  // Honeypot verdicts never reach the findings ledger — they grade the skeptic.
  const statements = new Map(doc.findings.map((f) => [f.id, f.statement]));
  const result = reduceVerdicts(
    // A worklist row says which claim was graded: an old file applied again must not
    // vouch for the claim as it reads today.
    all.filter((v) => !trapIds.has(v.claimId)).map((v) => ({ ...v, gradedClaim: v.claim ?? statements.get(v.claimId) })),
    doc.findings,
  );
  // The same coverage `check --require-verify` asks for: one graded citation does
  // not adjudicate the others.
  const ungraded = ungradedPairs(runDir, result.verdicts).required;
  if (ungraded.length) {
    result.ok = false;
    result.ungraded = ungraded.map((p) => ({ claimId: p.claimId, evidenceRef: p.evidenceRef }));
    result.unadjudicated = [...new Set([...result.unadjudicated, ...ungraded.map((p) => p.claimId)])];
  }
  if (ignored.length) result.ignored = ignored;
  if (overridden.length) result.overridden = overridden;
  if (trapIds.size) {
    const graded = all.filter((v) => trapIds.has(v.claimId) && VALID_VERDICTS.includes(v.verdict as Verdict));
    const failed = [...new Set(graded.filter((v) => v.verdict === "supported" || v.verdict === "partial").map((v) => v.claimId))];
    const caught = new Set(graded.filter((v) => v.verdict === "refuted" || v.verdict === "unsupported").map((v) => v.claimId));
    for (const id of failed) caught.delete(id); // any supported grade on a trap is a failure
    result.honeypots = { planted: trapIds.size, caught: caught.size, failed };
    // Left blank, or taken out of the file: a trap nobody answered proves nothing.
    const untouched = [...trapIds].filter((id) => !graded.some((v) => v.claimId === id));
    if (untouched.length) result.honeypots.ungraded = untouched;
    if (failed.length || untouched.length) result.ok = false;
  }
  writeJson(join(runDir, "VERIFY.json"), result);
  return result;
}

export function formatVerifyReport(r: VerifyResult): string {
  const head = r.ok ? "PASS" : r.failures.length || r.honeypots?.failed.length ? "FAIL" : "INCOMPLETE";
  return [
    `${head}  ${r.adjudicated} adjudicated · ${r.supported} supported · ${r.partial} partial · ${r.refuted} refuted · ${r.unsupported} unsupported`,
    ...(r.honeypots ? [`  honeypots: ${r.honeypots.caught}/${r.honeypots.planted} caught`] : []),
    ...(r.honeypots?.failed ?? []).map((f) => `  ✗ honeypot ${f} graded supported — the skeptic is rubber-stamping; re-verify with a fresh skeptic`),
    ...(r.honeypots?.ungraded ?? []).map((f) => `  ! ${f} is a pair of the worklist and still has no verdict`),
    ...r.failures.map((f) => `  ✗ ${f} not supported by its evidence`),
    ...(r.ignored ?? []).map(
      (v) => `  ! ${v.claimId}${v.evidenceRef ? ` @ ${v.evidenceRef}` : ""}: "${v.verdict}" is not a verdict (supported|partial|refuted|unsupported) — ignored`,
    ),
    ...(r.overridden ?? []).map((v) => `  ! ${v.claimId}${v.evidenceRef ? ` @ ${v.evidenceRef}` : ""}: ${v.from} replaced by ${v.to} from a later file`),
    ...r.unadjudicated.map((f) => {
      const refs = (r.ungraded ?? []).filter((p) => p.claimId === f).map((p) => p.evidenceRef);
      return `  ! ${f} still unadjudicated${refs.length ? ` — no verdict @ ${refs.join(", ")}` : ""}`;
    }),
  ].join("\n");
}
