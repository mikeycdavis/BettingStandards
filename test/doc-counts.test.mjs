/**
 * Documentation must not hard-code a test count (issue #36, criterion 3).
 *
 * A literal count in README.md, PROJECT.md or docs/architecture.md goes stale the first time a test is added (README said 248 and
 * PROJECT.md said 159 when the suite ran 301). Each file points at `npm test` instead. If a count is ever
 * wanted again it must be generated, not typed; this test then needs the generator to be the single source.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const f of ["README.md", "PROJECT.md", "docs/architecture.md"]) {
  test(`${f} states no literal test count`, async () => {
    const text = await readFile(path.join(ROOT, f), "utf8");
    const hits = [...text.matchAll(/\b\d{2,4} tests\b/g)].map((m) => m[0]);
    assert.deepEqual(hits, [], `${f} hard-codes a count that drifts: ${hits.join(", ")}`);
  });
}
