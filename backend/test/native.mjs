import { execute } from "../worker.js";
import { reports } from "../runtime.js";
import { own } from "../policy.js";
import assert from "node:assert/strict";
const c = { id: "SITE-1", check: "title", expected: "Mission Control" };
const signal = AbortSignal.timeout(95000);
const start = Date.now();
let observed;
await execute(
  new URL(own),
  [c],
  (e) => {
    console.log(e.message);
    if (e.status) observed = e;
  },
  signal,
  "java",
);
assert.equal(observed?.status, "Passed");
const names = [];
await reports(
  [
    {
      id: c.id,
      status: observed.status,
      message: observed.message,
      engine: "Selenium TestNG",
      start,
      stop: Date.now(),
      history: "site-check",
    },
  ],
  (e) => {
    console.log(e.message, e.artifact?.data.length);
    if (e.artifact) names.push(e.artifact.name);
  },
  signal,
);
assert.ok(
  names.includes("extent.html") &&
    names.includes("allure.html") &&
    names.some((n) => n.endsWith("-result.json")),
);
