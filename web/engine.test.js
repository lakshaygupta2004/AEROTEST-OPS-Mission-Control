import test from "node:test";
import assert from "node:assert/strict";
import { extract, matches, scope, answer, javaSource } from "./engine.js";
const rows = extract(
  'P0 S2 Page loads\nP1 S1 Show "Search"\nP1 S2 Do not display "Admin"\nP4 S1 Title contains "Home"',
);
test("multi-select intersection excludes manual and unchecked cases", () => {
  const f = { priority: ["P0", "P1"], severity: ["S1", "S2"] };
  assert.equal(rows.filter((c) => matches(c, f)).length, 3);
  assert.equal(scope(rows, f).length, 2);
  assert.deepEqual(scope(rows, { priority: ["P0"], severity: ["S1"] }), []);
  assert.equal(scope([{ ...rows[0], selected: false }], {}).length, 0);
});
test("rule queries and generated Java use scoped records", () => {
  assert.match(answer("show P1 S1", rows, []), /1 matching/);
  assert.match(answer("agent 5", rows, []), /streams/);
  assert.doesNotMatch(
    javaSource("https://example.org/", scope(rows, {})),
    /Admin/,
  );
});
