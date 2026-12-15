import { workbook } from "./workbook.js";
import { zipSync, strToU8 } from "./zip.js";
import { hash } from "./device.js";
import { javaSource } from "./engine.js";
export function download(name, data) {
  const href = URL.createObjectURL(new Blob([data]));
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export function log(e) {
  return [e.at, e.id, e.status, e.message].filter(Boolean).join("  ");
}
export function files(run) {
  const { events, rows, ...meta } = run;
  const out = { "workflow.xlsx": workbook(run) };
  const add = (n, v) =>
    (out[n] = strToU8(typeof v === "string" ? v : JSON.stringify(v, null, 2)));
  add("report.json", {
    ...meta,
    rows,
    events: events.map(({ frame, artifact, ...e }) =>
      artifact ? { ...e, file: artifact.name, sha256: artifact.sha256 } : e,
    ),
  });
  const receipt = events.find(e=>e.mysql)?.mysql;
  if (receipt) add("mysql-readback.json",receipt);
  add("execution.txt", events.map(log).join("\n"));
  add(
    "requirements.json",
    rows.map(({ id, line, source, priority, severity }) => ({
      id,
      line,
      source,
      priority,
      severity,
    })),
  );
  add(
    "scenarios.json",
    rows.map(({ id, kind, source, requirement }) => ({
      id,
      kind,
      scenario: requirement || source,
    })),
  );
  add("test-cases.json", rows);
  add(
    "traceability.csv",
    "Requirement,Scenario,Case,Priority,Severity,Outcome\n" +
      rows
        .map((c) =>
          [
            c.id,
            "TS-" + c.id,
            "TC-" + c.id,
            c.priority,
            c.severity,
            c.status || "Unexecuted",
          ].join(","),
        )
        .join("\n"),
  );
  add("MissionTest.java", javaSource(run.url, run.plan));
  const xml = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  add(
    "junit.xml",
    '<testsuite name="' +
      run.id +
      '" tests="' +
      rows.length +
      '">' +
      rows
        .map(
          (c) =>
            '<testcase name="' +
            xml(c.id) +
            '">' +
            (c.status === "Passed"
              ? ""
              : c.status === "Failed"
                ? "<failure>" + xml(c.reason) + "</failure>"
                : '<skipped message="' +
                  xml(c.status || "Unexecuted") +
                  '"/>') +
            "</testcase>",
        )
        .join("") +
      "</testsuite>",
  );
  add(
    "report.html",
    "<!doctype html><meta charset=utf-8><title>Execution report</title><h1>" +
      run.id +
      "</h1><p>" +
      xml(run.url) +
      "</p><table><tr><th>Case</th><th>Source</th><th>Result</th></tr>" +
      rows
        .map(
          (c) =>
            "<tr><td>" +
            xml(c.id) +
            "</td><td>" +
            xml(c.source) +
            "</td><td>" +
            xml(c.status || "Unexecuted") +
            "</td></tr>",
        )
        .join("") +
      "</table>",
  );
  events.forEach((e, i) => {
    if (e.artifact)
      out[e.artifact.name] = Uint8Array.from(atob(e.artifact.data), (x) =>
        x.charCodeAt(0),
      );
    if (e.frame)
      out["frame-" + i + ".png"] = Uint8Array.from(atob(e.frame), (c) =>
        c.charCodeAt(0),
      );
  });
  return out;
}
export async function pack(run, pictures = false) {
  const out = files(run),
    manifest = {};
  for (const [n, b] of Object.entries(out)) {
    if (pictures && !n.endsWith(".png")) {
      delete out[n];
      continue;
    }
    manifest[n] = { bytes: b.length, sha256: await hash(b) };
  }
  out["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  download(
    run.id + (pictures ? "-screenshots" : "") + ".zip",
    zipSync(out, { level: 1 }),
  );
}
