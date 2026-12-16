import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, join, relative, isAbsolute } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const outputRoot = join(root, "evaluation", "results");
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const digest = (data) => createHash("sha256").update(data).digest("hex");
const exec = promisify(execFile);
async function save(path, data, exclusive = false) {
  await writeFile(path, JSON.stringify(data, null, 2) + "\n", exclusive ? { flag: "wx" } : undefined);
}
function collect(suites) {
  return suites.flatMap((suite) => [...(suite.specs || []).map((spec) => ({ id: spec.id, file: spec.file || suite.file, title: spec.title, ok: spec.ok, statuses: (spec.tests || []).flatMap((test) => test.results.map((result) => result.status)) })), ...collect(suite.suites || [])]);
}
await mkdir(outputRoot, { recursive: true });
if (args[0] === "baseline") {
  const repetitions = Number(option("--repeats", "3"));
  const environment = option("--environment", "local");
  if (!Number.isInteger(repetitions) || repetitions < 2 || repetitions > 10 || !["local", "staging"].includes(environment)) throw Error("Choose 2–10 repeats and local/staging.");
  const id = "baseline-" + environment + "-" + new Date().toISOString().replace(/[:.]/g, "-");
  const folder = join(outputRoot, id);
  await mkdir(folder);
  const runs = [];
  for (let index = 1; index <= repetitions; index++) {
    const runFolder = join(folder, "run-" + index);
    await mkdir(runFolder);
    const start = Date.now();
    let exitCode = 0, stdout = "", stderr = "";
    try {
      ({ stdout, stderr } = await exec(process.execPath, [join(root, "node_modules", "@playwright", "test", "cli.js"), "test", "tests/baseline"], {
        cwd: root, timeout: 240000, maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, QE_ENV: environment, QE_OUTPUT_DIR: runFolder, QE_INCLUDE_FAULTS: "false", QE_INCLUDE_GENERATED: "false", QE_INJECT_FAILURE: "", OPENAI_API_KEY: "", QE_ENV_FILE: "" },
      }));
    } catch (error) { exitCode = typeof error.code === "number" ? error.code : 1; stdout = error.stdout || ""; stderr = error.stderr || error.message; }
    await writeFile(join(runFolder, "runner.log"), stdout + "\n" + stderr);
    let report;
    try { report = JSON.parse(await readFile(join(runFolder, "report.json"), "utf8")); } catch {}
    const item = { repetition: index, environment, durationMs: Date.now() - start, exitCode, stats: report?.stats || null, tests: report ? collect(report.suites || []) : [], report: relative(root, join(runFolder, "report.json")) };
    runs.push(item);
    console.log(JSON.stringify({ repetition: index, exitCode, stats: item.stats }));
    await save(join(folder, "measurements.json"), { id, runs, complete: false });
  }
  const total = runs.reduce((sum, run) => sum + run.tests.length, 0);
  const passed = runs.reduce((sum, run) => sum + run.tests.filter((test) => test.ok && test.statuses.every((status) => status === "passed")).length, 0);
  const identities = [...new Set(runs.flatMap((run) => run.tests.map((test) => test.id)))];
  const stable = identities.filter((id) => runs.every((run) => run.tests.some((test) => test.id === id && test.ok && test.statuses.every((status) => status === "passed")))).length;
  const data = { id, complete: true, aiIndependent: true, retries: 0, runs, measurements: { executions: total, passed, passRate: total ? passed / total : null, distinctTests: identities.length, passedEveryRepeat: stable, repeatedRunStability: identities.length ? stable / identities.length : null }, limitations: "Measured local runs only; no production reliability inference." };
  await save(join(folder, "measurements.json"), data);
  console.log("Measured evaluation: " + join(folder, "measurements.json"));
  if (runs.some((run) => run.exitCode !== 0)) process.exitCode = 1;
} else if (args[0] === "start") {
  const tasks = JSON.parse(await readFile(new URL("tasks.json", import.meta.url), "utf8"));
  const task = option("--task");
  const mode = option("--mode");
  if (!tasks[task] || !["manual", "ai-assisted"].includes(mode)) throw Error("Choose a task from evaluation/tasks.json and --mode manual|ai-assisted.");
  const id = randomUUID();
  await save(join(outputRoot, "authoring-" + id + ".json"), { id, mode, task, taskSha256: digest(JSON.stringify(tasks[task])), definition: tasks[task], startedAt: new Date().toISOString(), startedMs: Date.now(), status: "in-progress" }, true);
  console.log(JSON.stringify({ id, mode, task, next: "Perform the task yourself, then stop with the artifact and passing report. Do not invent elapsed time." }));
} else if (args[0] === "stop") {
  const id = option("--id", "");
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error("Invalid measurement ID.");
  const path = join(outputRoot, "authoring-" + id + ".json");
  const data = JSON.parse(await readFile(path, "utf8"));
  if (data.status !== "in-progress") throw Error("Measurement is already finished.");
  const artifact = resolve(root, option("--artifact", ""));
  const artifactRel = relative(root, artifact);
  if (isAbsolute(artifactRel) || artifactRel.startsWith("..") || !artifactRel.endsWith(".spec.js")) throw Error("Provide the test spec under qe; never a credential file.");
  const reportPath = resolve(root, option("--report", ""));
  const reportRel = relative(root, reportPath);
  if (isAbsolute(reportRel) || reportRel.startsWith("..") || !reportRel.endsWith("report.json")) throw Error("Provide its actual local Playwright JSON report.");
  const report = JSON.parse(await readFile(reportPath, "utf8"));
  if (!report.stats || report.stats.expected < 1 || report.stats.unexpected || report.stats.flaky) throw Error("The supplied report does not show a successful test run.");
  if (!Number.isFinite(Date.parse(report.stats.startTime)) || Date.parse(report.stats.startTime) < data.startedMs)
    throw Error("The test report predates this timed exercise.");
  const matchingTests = collect(report.suites || []).filter((test) => test.file &&
    [resolve(root, test.file), resolve(root, "tests", test.file)].includes(artifact));
  if (!matchingTests.length || !matchingTests.every((test) => test.ok && test.statuses.length && test.statuses.every((status) => status === "passed")))
    throw Error("The supplied report must contain passing executions of this exact test artifact.");
  const source = await readFile(artifact);
  Object.assign(data, { endedAt: new Date().toISOString(), elapsedMs: Date.now() - data.startedMs, status: "completed", artifact: artifactRel, artifactSha256: digest(source), report: reportRel, verification: "User-timed wall-clock measurement with supplied passing report; manual independence requires reviewer confirmation." });
  await save(path, data);
  console.log(JSON.stringify(data, null, 2));
} else if (args[0] === "summary") {
  const entries = await readdir(outputRoot, { withFileTypes: true });
  const baselines = [], authoring = [];
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.startsWith("baseline-")) {
      try { const data = JSON.parse(await readFile(join(outputRoot, entry.name, "measurements.json"), "utf8")); baselines.push({ id: data.id, complete: data.complete, ...data.measurements }); } catch {}
    } else if (entry.isFile() && /^authoring-.*\.json$/.test(entry.name)) authoring.push(JSON.parse(await readFile(join(outputRoot, entry.name), "utf8")));
  }
  const comparisons = [];
  for (const manual of authoring.filter((item) => item.mode === "manual" && item.status === "completed")) {
    for (const ai of authoring.filter((item) => item.mode === "ai-assisted" && item.status === "completed" && item.taskSha256 === manual.taskSha256)) {
      comparisons.push({ task: manual.task, manualMs: manual.elapsedMs, aiAssistedMs: ai.elapsedMs, measuredReduction: (manual.elapsedMs - ai.elapsedMs) / manual.elapsedMs, manualId: manual.id, assistedId: ai.id });
    }
  }
  const summary = { at: new Date().toISOString(), baselines, authoringComparisons: comparisons, manualComparisonStatus: comparisons.length ? "Recorded; confirm independence and comparable scope" : "Pending actual user-timed manual and AI-assisted tasks; no speedup claimed" };
  await save(join(outputRoot, "summary.json"), summary);
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log("node evaluation/measure.mjs baseline --repeats 3 --environment local\nnode evaluation/measure.mjs start --mode manual|ai-assisted --task shop-login-cart\nnode evaluation/measure.mjs stop --id ID --artifact tests/manual/example.spec.js --report artifacts/local/report.json\nnode evaluation/measure.mjs summary");
}
