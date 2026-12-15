import { fileURLToPath } from "node:url";
import { stat, mkdtemp, readFile, readdir, writeFile, rm } from "node:fs/promises";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { extract } from "tar";
import path from "node:path";
import { tmpdir } from "node:os";
const exec = promisify(execFile);
let loading;
async function unpack() {
  const dir = await mkdtemp(path.join(tmpdir(), "mission-jvm-"));
  let file = fileURLToPath(new URL(process.env.VERCEL ? "./mission.bin" : "./runtime.tgz", import.meta.url));
  if (process.env.VERCEL) {
    for(const candidate of [file, path.resolve("mission.bin"), path.resolve("backend/mission.bin")]) {
      if ((await stat(candidate).catch(()=>null))?.size > 1000000) {file = candidate; break;}
    }
  }
  await extract({ cwd: dir, file, strict: true });
  return dir;
}
async function invoke(payload, signal, consume) {
  const root = await (loading ??= unpack());
  const cwd = await mkdtemp(path.join(tmpdir(), "mission-run-"));
  const java = root + "/jre/bin/java";
  const opts = {
    cwd,
    signal,
    timeout: 22000,
    maxBuffer: 1024 * 1024,
    env: {
      PATH: "/usr/bin:/bin",
      HOME: cwd,
      LANG: "C.UTF-8",
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH || "",
    },
  };
  const jvm = [
    "-Xmx224m",
    "-XX:ActiveProcessorCount=2",
    "-Djava.awt.headless=true",
    "-Duser.home=" + cwd,
  ];
  try {
    await writeFile(cwd + "/input.json", JSON.stringify(payload), {
      mode: 0o600,
    });
    await exec(
      java,
      [
        ...jvm,
        "-Ddriver=" + root + "/chromedriver-linux64/chromedriver",
        "-cp",
        root + "/classes:" + root + "/dependency/*",
        "Mission",
      ],
      opts,
    );
    return await consume(cwd, async () =>
      exec(
        java,
        [
          ...jvm,
          "-Dallure.home=" + root + "/allure",
          "-cp",
          root + "/allure/lib/*:" + root + "/allure/lib/config",
          "io.qameta.allure.CommandLine",
          "generate",
          "allure-results",
          "--single-file",
          "-o",
          "allure-report",
        ],
        opts,
      ),
    );
  } catch (e) {
    if (!process.env.VERCEL)
      console.error(String(e.stderr || e.message).slice(-1100));
    throw Error("Java runtime failed: " + (e.code || "interrupted"));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
export async function selenium(profile, page, c, signal) {
  const port = Number(
    (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split(
      "\n",
    )[0],
  );
  if (!Number.isInteger(port) || port < 1)
    throw Error("Browser session unavailable");
  return invoke(
    { hosted: !!process.env.VERCEL || process.env.MC_DEVTOOLS === "yes", port, url: page.url(), check: c.check, expected: c.expected },
    signal,
    async (cwd) => JSON.parse(await readFile(cwd + "/result.json", "utf8")),
  );
}
export async function reports(results, emit, signal) {
  if (!results.length || signal.aborted) return;
  emit({ message: "Generating ExtentReports and Allure" });
  await invoke(results, signal, async (cwd, generate) => {
    async function send(file, name) {
      const bytes = await readFile(path.join(cwd, file));
      if (bytes.length > 8000000) throw Error("Report too large");
      emit({
        message: "Generated " + name,
        artifact: {
          name,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          data: bytes.toString("base64"),
        },
      });
    }
    await send("extent.html", "extent.html");
    for (const name of await readdir(cwd + "/allure-results"))
      if (name.endsWith("-result.json"))
        await send("allure-results/" + name, name);
    await generate();
    await send("allure-report/index.html", "allure.html");
  });
}
