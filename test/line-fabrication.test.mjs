/**
 * line.no-fabricated-movement (issue #35, FE-02): the structural impossibilities the evaluator can see.
 * Tests 1-3 each break exactly one thing in a shipped example and assert the specific finding; test 4 is the
 * control that the shipped examples raise none. Red first: on 9e520ff tests 1-3 failed because no check
 * evaluated the rule. This establishes impossibility only, never that movement was observed.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkRecord, decisionDigest } from "../scripts/decisions.mjs";
import { loadBettingPolicy } from "../scripts/policy.mjs";
import { assertSchemaSupported } from "../scripts/jsonschema.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(await readFile(path.join(ROOT, "schemas/decision-record.schema.json"), "utf8"));
assertSchemaSupported(schema);
const policy = await loadBettingPolicy(path.join(ROOT, "betting-policy.yml"));
const load = async (n) => JSON.parse(await readFile(path.join(ROOT, "examples/ledger", n), "utf8"));
const run = (record) => checkRecord(record, { policy, schema, file: "draft", projectPolicyPath: path.join(ROOT, "project-policy.yml") });
const redigest = (r) => { r.integrity.decisionDigest = decisionDigest(r.decision); return r; };
const calendarFinding = (fs) => fs.some((f) => f.id === "line-history-impossible" && /not a real date/.test(f.message));
const fires = (fs) => fs.some((f) => f.id === "line-history-impossible");

test("1. a line history that runs backwards in time is a finding", async () => {
  const r = await load("DEC-20260809-001.json");
  const h = findHistory(r);
  [h[0].capturedAt, h[1].capturedAt] = [h[1].capturedAt, h[0].capturedAt];
  assert.ok(fires(await run(redigest(r))));
});
test("2. a history entry captured after the decision was recorded is a finding", async () => {
  const r = await load("DEC-20260809-001.json");
  findHistory(r)[1].capturedAt = "2026-08-09T18:00:00-04:00";
  assert.ok(fires(await run(redigest(r))));
});
test("3. a closing price captured after the event started is a finding", async () => {
  const r = await load("DEC-20260808-005.json");
  r.outcome.closingCapturedAt = "2026-08-08T22:30:00-04:00";
  assert.ok(fires(await run(r))); // outside the digest, so no redigest
});
test("5. sub-millisecond reversal in the history is a finding", async () => {
  const r = await load("DEC-20260809-001.json");
  const h = findHistory(r);
  h[0].capturedAt = "2026-08-09T13:00:00.0009-04:00";
  h[1].capturedAt = "2026-08-09T13:00:00.0001-04:00";
  assert.ok(fires(await run(redigest(r))));
});
test("6. an impossible calendar date in the history is a finding", async () => {
  const r = await load("DEC-20260809-001.json");
  findHistory(r)[0].capturedAt = "2026-02-30T09:00:00-04:00";
  assert.ok(fires(await run(redigest(r))));
});
test("7. an impossible calendar date in the closing capture is a finding", async () => {
  const r = await load("DEC-20260808-005.json");
  r.outcome.closingCapturedAt = "2026-13-01T10:00:00-04:00";
  assert.ok(fires(await run(r)));
});
test("8. an impossible recordedAt is a finding instead of being compared as a rolled-over date", async () => {
  const r = await load("DEC-20260809-001.json");
  r.decision.recordedAt = "2026-02-30T12:00:00-04:00";
  assert.ok(calendarFinding(await run(redigest(r))));
});
test("9. an impossible eventStartsAt is a finding when a closing capture exists", async () => {
  const r = await load("DEC-20260808-005.json");
  r.decision.event.eventStartsAt = "2026-04-31T22:00:00-04:00";
  assert.ok(calendarFinding(await run(redigest(r))));
});
test("10. a valid leap day is not a finding", async () => {
  const r = await load("DEC-20260809-001.json");
  findHistory(r)[0].capturedAt = "2024-02-29T09:00:00-04:00";
  assert.ok(!calendarFinding(await run(redigest(r))));
});
test("11. valid Z-suffixed timestamps and a year-0 leap day are not calendar findings", async () => {
  const r = await load("DEC-20260809-001.json");
  const h = findHistory(r);
  h[0].capturedAt = "2026-08-09T13:00:00Z";
  assert.ok(!calendarFinding(await run(redigest(r))));
  h[0].capturedAt = "0000-02-29T12:00:00+00:00";
  assert.ok(!calendarFinding(await run(redigest(r))));
});
test("4. CONTROL: the shipped examples raise no such finding", async () => {
  for (const n of ["DEC-20260809-001.json", "DEC-20260808-005.json"]) assert.ok(!fires(await run(await load(n))));
});
function findHistory(r) {
  const seen = (o) => (o && typeof o === "object") ? (Array.isArray(o.lineHistory) ? o.lineHistory : Object.values(o).map(seen).find(Boolean)) : undefined;
  return seen(r.decision);
}
