import { execute } from "../worker.js";
import { air } from "../policy.js";
import { writeFileSync } from "node:fs";
const events = [];
await execute(
  new URL(air),
  [{ id: "AIR-001", check: "title", expected: "IRCTC AIR" }],
  ({ frame, ...event }) => {
    console.log(event);
    events.push(event);
    if (frame && process.env.CAPTURE_PATH)
      writeFileSync(process.env.CAPTURE_PATH, Buffer.from(frame, "base64"));
  },
  new AbortController().signal,
);
if (!events.some((e) => e.status === "Passed")) process.exitCode = 1;
