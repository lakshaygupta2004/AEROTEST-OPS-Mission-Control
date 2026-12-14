import {
  labels,
  guide,
  levels,
  impacts,
  extract,
  eligible,
  matches,
  scope,
  answer,
  javaSource,
} from "./engine.js";
import { hash, health, call, store, fingerprint } from "./device.js";
import { files, pack, download, log } from "./reports.js";
const $ = (s) => document.querySelector(s);
const escape = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const main = $("main"),
  mode = () => $("#mode").value;
let integrations = {};
const own = "https://aerotest-mission-ui.vercel.app/";
let rows = [],
  url = own,
  issue = "",
  source = "",
  jiraPriority = "",
  method = "Rules",
  filters = {},
  view = {},
  run = null,
  operator = false,
  busy = false,
  controller,
  stage,
  notice = "",
  fallback = true;
const btn = (name, action, cls = "") =>
  `<button class="${cls}" data-action="${action}">${name}</button>`;
const link = (name, page, cls = "btn") =>
  `<a class="${cls}" href="#${page}">${name}</a>`;
const options = (values, v) =>
  values
    .map((x) => `<option ${v === x ? "selected" : ""}>${escape(x)}</option>`)
    .join("");
const stats = (items) =>
  '<div class="stats">' +
  items
    .map(
      ([k, v]) =>
        `<div class="stat"><small>${k}</small><strong>${v}</strong></div>`,
    )
    .join("") +
  "</div>";
const tile = (title, content) =>
  '<section class="box"><h2>' + title + "</h2>" + content + "</section>";
const plan = () => scope(rows, filters);
const visible = () => rows.filter((c) => matches(c, view));
const titles = {
  home: "Mission Control",
  history: "Run history",
  settings: "Device & integrations",
};
let timeout;
function toast(s) {
  clearTimeout(timeout);
  $("#toast").hidden = false;
  $("#toast").textContent = s;
  timeout = setTimeout(() => ($("#toast").hidden = true), 5500);
}
$("#nav").innerHTML =
  '<a href="#home"><b>◫</b> Overview</a><small>AGENT PIPELINE</small>' +
  labels.map((l, i) => `<a href="#${i + 1}"><b>0${i + 1}</b>${l}</a>`).join("");
function radar() {
  return `<svg viewBox="0 0 520 360" aria-hidden="true"><defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#356576" stroke-width=".5"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/><g fill="none" stroke="#376476">${[60, 106, 152, 198].map((r) => '<circle cx="290" cy="185" r="' + r + '"/>').join("")}<path d="M0 185H520M290 0V360M120 355 460 15M120 15 460 355" stroke-dasharray="4 6"/><path d="M38 292 120 244 192 244 290 146 372 146 460 58" stroke="#67e3e6" stroke-width="2"/>${[
    [38, 292],
    [120, 244],
    [192, 244],
    [290, 146],
    [372, 146],
    [460, 58],
  ]
    .map(
      ([x, y], i) =>
        `<circle cx="${x}" cy="${y}" r="7" fill="#123746" stroke="#67e3e6" stroke-width="2"/><text x="${x - 10}" y="${y + 29}" fill="#ace9ec" stroke="none" font-family="monospace" font-size="13">0${i + 1}</text>`,
    )
    .join(
      "",
    )}<path d="m332 78 7 23 26 10v5l-27-4-2 15 8 5v3h-23v-3l8-5-2-15-27 4v-5l26-10z" transform="rotate(45 332 110)" fill="#edfcff" stroke="none"/></g></svg>`;
}
function home() {
  return (
    `<section class="hero">${radar()}<span class="tag">Aerotest Ops &nbsp; / &nbsp; Mission Control</span><h1>From criteria<br>to <em>evidence.</em></h1><p>Turn a Jira story into browser checks. Review the scope, watch each step and inspect the results.</p><div class="tools">${link("Start a run →", 1, "btn primary")}${btn("Check this site", "self")}</div></section>` +
    stats([
      ["REQUIREMENTS", rows.length],
      ["IN SCOPE", plan().length],
      ["OBSERVED", run?.rows.filter((c) => c.status).length || 0],
      ["SCREENSHOTS", run?.events.filter((e) => e.frame).length || 0],
    ]) +
    '<div class="row"><h2>Agent pipeline</h2><small>06 STAGES</small></div><div class="stages">' +
    labels
      .map(
        (l, i) =>
          `<a class="stage" href="#${i + 1}"><span class="tag">0${i + 1} ↗</span><h2>${l}</h2><p>${["Connect Jira or write acceptance criteria.", "Trace behavior to the original story.", "Set assertions, priority and potential impact.", "Review selected checks and export Java.", "Watch Chromium and the event terminal.", "Inspect screenshots and export evidence."][i]}</p></a>`,
      )
      .join("") +
    "</div>"
  );
}
function intake() {
  return `<div class="split">${tile(
    "Source",
    `<form id="jira"><input id="issue" aria-label="Jira issue key" value="${escape(issue)}" placeholder="Jira issue · KEY-25" required pattern="[A-Za-z][A-Za-z0-9_]*-[1-9][0-9]*"><button>Fetch Jira</button></form>
 <label>Authorized website URL<input type="url" id="url" value="${escape(url)}"></label>
 <label>Acceptance criteria · one per line<textarea id="source" maxlength="12000" placeholder='P0 S1 Page loads&#10;P1 S2 Show "Search"'>${escape(source)}</textarea></label>
 <div class="tools">${btn("Analyze criteria", "analyze", "primary")}${btn("Clear", "reset")}</div>`,
  )}
 ${tile("Source rules", `<p>Use Jira or paste criteria manually. Include P0–P4 and S1–S5 where known. Missing values use editable defaults.</p><p>Quote visible text for a text assertion. Unclear steps stay manual until mapped.</p><p>${operator ? "Device paired" : "Public execution checks this deployed homepage only. Pair a device for Jira, AI and approved external origins."}</p>${link("Integration settings", "settings")}`)}</div>`;
}
const dimensions = {
  priority: levels,
  severity: impacts,
  kind: ["Functional", "Negative", "Boundary"],
  status: ["Unexecuted", "Passed", "Failed", "Blocked", "Cancelled"],
};
function filterbar() {
  return tile(
    "Filter cases",
    Object.entries(dimensions)
      .map(
        ([k, vs]) =>
          `<div class="tools"><small>${k.toUpperCase()}</small>${vs.map((v) => `<button class="chip" data-filter="${k}" aria-pressed="${!!view[k]?.includes(v)}">${v}</button>`).join("")}</div>`,
      )
      .join("") +
      `<div class="tools">${btn("Apply to workflow", "apply", "primary")}${btn("Clear view", "clear")}${btn("Reset scope", "all")}${btn("Failed only", "failed")}</div><p>Showing ${visible().length} / ${rows.length} · Workflow filters: ${escape(Object.values(filters).flat().join(", ") || "All")} · ${plan().length} scheduled</p><small>S1 critical · S2 high · S3 medium · S4 low · S5 cosmetic</small>`,
  );
}
function table(data, edit = false) {
  return `<div class="scroll"><table><thead><tr><th>Case</th><th>Source / observation</th><th>Priority</th><th>Impact</th><th>Result</th></tr></thead><tbody>${data
    .map((c) => {
      const select = (k, vs) =>
        `<select aria-label="${k} ${c.id}" data-id="${c.id}" data-field="${k}">${options(vs, c[k])}</select>`;
      return `<tr><td><code>${c.id}</code>${edit ? `<label><input type="checkbox" data-id="${c.id}" data-field="selected" ${c.selected ? "checked" : ""}> Include</label>` : ""}<small>Line ${c.line}</small></td><td>${escape(c.source)}<p>${escape(c.requirement || "")}</p>
 ${stage === "2" ? `<small>${c.id} → TS-${c.id} → TC-${c.id}</small><p>${c.kind} · Verify ${escape(c.requirement || c.source)}</p>` : ""}
 ${edit ? `<label>Assertion ${select("check", ["manual", "load", "title", "text", ...(url === "https://www.air.irctc.co.in/" ? ["flight"] : [])])}</label>${["text", "title"].includes(c.check) ? `<input aria-label="Expected ${c.id}" data-field="expected" data-id="${c.id}" value="${escape(c.expected)}" maxlength="240">` : ""}` : ""}
 <small>${eligible(c) ? escape(c.check + " " + c.expected) : "Manual review"} · ${c.kind}</small><p>${escape(c.reason)}</p></td>
 <td>${edit ? select("priority", levels) : c.priority}</td><td>${edit ? select("severity", impacts) : c.severity}</td><td class="${c.status || ""}">${c.status || "Unexecuted"}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function review() {
  const checks = plan();
  return (
    stats([
      ["TOTAL", rows.length],
      ["MATCHING", rows.filter((c) => matches(c, filters)).length],
      [
        "MANUAL",
        rows.filter((c) => matches(c, filters) && !eligible(c)).length,
      ],
      ["SCHEDULED", checks.length],
    ]) +
    tile(
      "Execution scope",
      `<code>${escape(url)}</code><p>Choose Chromium or Java 21 Selenium on the execution screen. The worker runs a fixed TestNG harness using your approved assertions. Flight inspection uses the controlled browser workflow only.</p>${table(checks)}<details><summary>Java 21 · Selenium / TestNG</summary><pre>${escape(javaSource(url, checks))}</pre>${btn("Download MissionTest.java", "java")}</details>`,
    )
  );
}
function execution() {
  const active = run?.events || [],
    last = active.filter((e) => e.frame).at(-1);
  return (
    (busy ? "" : review()) +
    `<div class="box">${
      busy
        ? btn("Stop execution", "stop", "danger")
        : `
 <label>Execution engine <select id="engine"><option value="chromium">Chromium · Playwright</option><option value="java" ${plan().some((c) => c.check === "flight") ? "disabled" : ""}>Java 21 · Selenium · TestNG</option></select></label>
 <label><input id="native" type="checkbox" checked> Generate ExtentReports and Allure</label>
 ${plan().some((c) => c.check === "flight") ? '<label><input type="checkbox" id="prebook"> Approve BOM to DEL, one way, seven days ahead, one adult, Economy. Inspect first available prices and stop at blank login popup.</label>' : ""}
 <label><input type="checkbox" id="approve"> I am authorized to run these ${plan().length} checks on ${escape(url)}.</label>
 ${btn("Run selected", "execute", "primary")}`
    } ${link("Open reports →", 6)}</div>
 <div class="flight"><section class="box"><div class="row"><h2>Browser · Chromium</h2>${btn("Fullscreen", "full")}</div><p id="location">${escape(last?.url || run?.url || "No session")}</p><div class="screen" id="screen">${last ? `<img alt="Last captured browser state" src="data:image/png;base64,${last.frame}">` : "Waiting for the first browser observation"}</div><small>Captured step frames · ${escape(run?.id || "No run")}</small></section>
 ${tile("Execution plan", '<div id="plan">' + stepList() + "</div>")}</div>
 ${tile("Terminal · event stream", '<pre role="log" id="terminal">' + escape(active.map(log).join("\n") || "No execution events yet.") + "</pre>" + btn("Download log", "log"))}`
  );
}
const stepList = () =>
  (run?.plan || plan())
    .map(
      (c) =>
        `<p><strong>${c.id}</strong><br>${escape(c.check)} · ${run?.rows.find((x) => x.id === c.id)?.status || "Unexecuted"}</p>`,
    )
    .join("") || "Select cases in Agent 3.";
function reports() {
  if (!run) return tile("No execution recorded", link("Go to Agent 5", 5));
  const artifacts = files(run),
    list = run.rows,
    names = Object.keys(artifacts),
    pics = names.filter((n) => n.endsWith(".png"));
  return (
    `<p>${escape(run.id)} · ${escape(run.url)} · ${escape(run.method)}</p>` +
    stats(
      ["Passed", "Failed", "Blocked", "Unexecuted"].map((k) => [
        k.toUpperCase(),
        list.filter((c) => (c.status || "Unexecuted") === k).length,
      ]),
    ) +
    tile(
      "Native reports · " +
        (run.engine === "java"
          ? "Java Selenium / TestNG"
          : "Playwright Chromium"),
      ["extent.html", "allure.html"]
        .map((n) => {
          const label = n === "extent.html" ? "ExtentReports" : "Allure";
          const raw = names.filter((x) => x.endsWith("-result.json"));
          if (!artifacts[n])
            return (
              "<p>" +
              label +
              " · " +
              (run.nativeReports ? "Not generated" : "Not requested") +
              "</p>"
            );
          const tests = raw.map((x) =>
            JSON.parse(new TextDecoder().decode(artifacts[x])),
          );
          const summary =
            n === "allure.html"
              ? tests
                  .map(
                    (t) =>
                      "<p>" +
                      escape(t.name) +
                      " · " +
                      escape(t.status) +
                      " · " +
                      (t.stop - t.start) +
                      " ms</p>",
                  )
                  .join("")
              : table(list.filter((c) => c.status));
          return (
            "<details><summary>" +
            label +
            " · " +
            Math.round(artifacts[n].length / 1024) +
            " KB</summary>" +
            summary +
            btn("Download " + label + " HTML", "file:" + n) +
            "</details>"
          );
        })
        .join(""),
    ) +
    tile(
      "Traceability & results",
      table(list) +
        `<div class="tools">${btn("Download complete ZIP", "zip", "primary")}${btn("Print / PDF", "print")}${pics.length ? btn("Screenshots ZIP", "pics") : ""}</div>`,
    ) +
    tile(
      "Reports & downloads",
      names
        .filter(
          (n) =>
            !pics.includes(n) && !["extent.html", "allure.html"].includes(n),
        )
        .map(
          (n) =>
            `<details><summary>${n}</summary><pre>${n.endsWith(".xlsx") ? "Six sheets · requirements, scenarios, cases, automation, execution and traceability" : escape(new TextDecoder().decode(artifacts[n]))}</pre>${btn("Download", "file:" + n)}</details>`,
        )
        .join(""),
    ) +
    '<h2>Screenshot gallery</h2><div class="grid">' +
    run.events
      .map((e, i) =>
        e.frame
          ? `<section class="box"><code>${escape(e.id)} · ${escape(e.at)}</code><img loading="lazy" src="data:image/png;base64,${e.frame}" alt="Observed state for ${e.id}"><p>${escape(e.message)}</p>${btn("Fullscreen", "zoom")} ${btn("Download PNG", "file:frame-" + i + ".png")}</section>`
          : "",
      )
      .join("") +
    "</div>"
  );
}
async function render() {
  stage = location.hash.slice(1) || "home";
  if (busy && stage !== "5") {
    location.hash = "5";
    return;
  }
  const title = titles[stage] || labels[Number(stage) - 1] || titles.home;
  $("#crumb").textContent = title;
  document.querySelectorAll("aside a").forEach((a) => {
    if (a.hash === "#" + stage) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  let html =
    stage === "home"
      ? home()
      : `<span class="tag">${labels.includes(title) ? "Agent 0" + stage + " / " + method : "Mission Control"}</span><h1>${title}</h1>`;
  if (notice && stage !== "home")
    html += '<div class="note">' + escape(notice) + "</div>";
  if (stage === "1") html += intake();
  if (["1", "2", "3", "4"].includes(stage)) {
    if (rows.length) {
      html += filterbar();
      html +=
        stage === "4"
          ? review()
          : tile("Source-linked cases", table(visible(), true));
      html += link(
        "Continue to " + labels[+stage] + " →",
        +stage + 1,
        "btn primary",
      );
    } else if (stage !== "1")
      html += tile("Start with a requirement", link("Open intake", 1));
  }
  if (stage === "5") html += execution();
  if (stage === "6") html += reports();
  if (stage === "settings") {
    html +=
      tile(
        "Integration readiness",
        operator
          ? Object.entries(integrations)
              .map(
                ([name, ok]) =>
                  "<p>" +
                  escape(name) +
                  " · " +
                  (ok
                    ? "Configured, awaiting live verification"
                    : "Missing configuration") +
                  "</p>",
              )
              .join("")
          : "Pair this browser to inspect server configuration.",
      ) +
      tile(
        "Processing mode",
        '<p>Rules works without AI. Hybrid adds optional AI interpretation. AI uses source-linked model suggestions. Rules handle selection and execution in all modes.</p><label><input type="checkbox" id="fallback" ' +
          (fallback ? "checked" : "") +
          "> Fall back to rules if the model fails</label>",
      ) +
      tile(
        "Device pairing",
        "<p>This browser signs private requests locally. Configure the following public fingerprint as DEVICE_SHA256 on the backend and redeploy. Set ALLOWED_ORIGINS to reviewed HTTPS origins. Server credentials must stay out of this workspace.</p><code>" +
          (await fingerprint()) +
          "</code><p>" +
          (operator ? "Paired" : "Unpaired · public homepage checks only") +
          "</p>" +
          btn("Check pairing", "pair"),
      );
  }
  if (stage === "history") {
    const keys = (await store("getAllKeys"))
      .filter((k) => k.startsWith("RUN-"))
      .reverse();
    html += tile(
      "Local run archive",
      "<p>Stored in this browser only. Export before clearing site data.</p>" +
        keys
          .map(
            (k) =>
              '<div class="tools">' +
              btn(escape(k), "history:" + k) +
              btn("Delete", "remove:" + k, "danger") +
              "</div>",
          )
          .join("") +
        (keys.length ? "" : "No saved runs."),
    );
  }
  main.innerHTML = html;
}
function go(n) {
  if (stage === String(n)) render();
  else location.hash = String(n);
}
function reset() {
  rows = [];
  issue = "";
  jiraPriority = "";
  source = "";
  method = "Rules";
  filters = {};
  view = {};
  run = null;
  notice = "";
  url = own;
}
async function analyze() {
  const target = new URL(url);
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.hash ||
    target.search
  )
    throw Error("Use an HTTPS URL without credentials, query or fragment.");
  url = target.href;
  const next = extract(source, issue || "LOCAL", jiraPriority);
  if (!next.length || next.length > 100)
    throw Error("Supply 1–100 source lines.");
  method = "Rules";
  notice = "";
  if (mode() !== "Rules") {
    try {
      const response = await call({
        action: "analyze",
        mode: mode(),
        context: JSON.stringify(
          next.map(({ line, source }) => ({ line, source })),
        ),
      });
      const ai = JSON.parse(response.text).lines;
      let count = 0;
      for (const c of next) {
        const v = ai.find((v) => v.line === c.line)?.requirement;
        if (typeof v === "string" && v.trim()) {
          c.requirement = v.slice(0, 600);
          count++;
        }
      }
      if (!count) throw Error("No source-linked suggestions");
      method = mode();
      notice =
        "Review " +
        count +
        " AI suggestions against their original source lines.";
    } catch (e) {
      if (!fallback) throw e;
      notice = e.message + " · Used rules instead.";
    }
  }
  rows = next;
  filters = {};
  view = {};
  run = null;
  await render();
}
function event(e) {
  run.events.push(e);
  if (e.id && e.status) {
    for (const list of [rows, run.rows]) {
      const c = list.find((x) => x.id === e.id);
      if (c) {
        c.status = e.status;
        c.reason = e.message;
      }
    }
  }
  if ($("#terminal")) {
    $("#terminal").textContent = run.events.map(log).join("\n");
    $("#terminal").scrollTop = $("#terminal").scrollHeight;
    $("#plan").innerHTML = stepList();
    if (e.frame) {
      const img = new Image();
      img.alt = "Browser frame for " + e.id;
      img.src = "data:image/png;base64," + e.frame;
      $("#screen").replaceChildren(img);
      $("#location").textContent = e.url;
    }
  }
}
async function execute() {
  if (busy) return;
  const selected = structuredClone(plan());
  if (!selected.length || selected.length > 12 || !$("#approve")?.checked)
    throw Error("Approve a scope of 1–12 mapped checks.");
  const flightApproval = !!$("#prebook")?.checked;
  if (selected.some((c) => c.check === "flight") && !flightApproval)
    throw Error("Review the pre-booking scope.");
  const body = {
    action: "execute",
    engine: $("#engine").value,
    nativeReports: $("#native").checked,
    approved: true,
    flightApproval,
    url,
    cases: selected,
    filters,
  };
  const snapshot = structuredClone(rows);
  for (const c of snapshot) {
    delete c.status;
    delete c.reason;
  }
  controller = new AbortController();
  busy = true;
  run = {
    id: "RUN-" + new Date().toISOString().replace(/[:.]/g, "-"),
    url,
    method,
    rows: snapshot,
    plan: selected,
    engine: body.engine,
    nativeReports: body.nativeReports,
    filters: structuredClone(filters),
    events: [],
    approval: { at: new Date().toISOString(), flightApproval },
  };
  await render();
  try {
    const r = await call(body, controller.signal);
    let buf = "",
      done = false;
    for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
      buf += part;
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const e = JSON.parse(line);
        if (e.artifact) {
          const { name, data, sha256 } = e.artifact;
          if (
            !/^(?:allure[.]html|extent[.]html|[0-9a-f-]+-result[.]json)$/.test(
              name,
            ) ||
            (await hash(
              Uint8Array.from(atob(data), (x) => x.charCodeAt(0)),
            )) !== sha256
          )
            throw Error("Report integrity check failed");
        }
        event(e);
        if (e.done) done = true;
      }
    }
    if (!done) throw Error("Stream ended before worker completion");
  } catch (e) {
    const cancelled = controller.signal.aborted;
    event({
      at: new Date().toISOString(),
      message: cancelled
        ? "Cancellation requested · worker closure unconfirmed"
        : e.message,
    });
    for (const c of selected)
      if (!run.rows.find((x) => x.id === c.id).status)
        event({
          id: c.id,
          at: new Date().toISOString(),
          status: cancelled ? "Cancelled" : "Blocked",
          message: cancelled ? "Cancelled" : e.message,
        });
  } finally {
    busy = false;
    rows = structuredClone(run.rows);
    try {
      await store("put", run, run.id);
    } catch {
      toast("Storage unavailable. Download this run now.");
    }
    await render();
  }
}
async function pair() {
  const state = await call({ action: "session" });
  operator = state.operator;
  integrations = state.integrations || {};
  if (stage === "settings") await render();
}
main.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "source" || el.id === "url") {
    if (el.id === "source") {
      source = el.value;
      issue = "";
      jiraPriority = "";
    } else url = el.value;
    if (rows.length) {
      rows = [];
      run = null;
      notice = "Source changed. Analyze again.";
      main
        .querySelectorAll(":scope > .box,:scope > .btn")
        .forEach((x) => x.remove());
    }
  }
});
main.addEventListener("change", (e) => {
  const el = e.target;
  if (el.id === "fallback") fallback = el.checked;
  if (el.dataset.field) {
    const c = rows.find((c) => c.id === el.dataset.id);
    c[el.dataset.field] = el.type === "checkbox" ? el.checked : el.value;
    delete c.status;
    delete c.reason;
    render();
  }
});
main.addEventListener("submit", async (e) => {
  e.preventDefault();
  const key = $("#issue").value.toUpperCase();
  try {
    const result = await call({ action: "jira", key });
    reset();
    issue = key;
    source = result.text;
    jiraPriority = result.priority;
    url = source.match(/https:\/\/[^\s<>"']+/)?.[0] || "";
    await render();
  } catch (err) {
    toast(err.message);
  }
});
main.addEventListener("click", async (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  const [a, n] = (el.dataset.action || "").split(":");
  try {
    if (el.dataset.filter) {
      const k = el.dataset.filter,
        v = el.textContent,
        values = view[k] || [];
      view[k] = values.includes(v)
        ? values.filter((x) => x !== v)
        : [...values, v];
      await render();
      [...main.querySelectorAll("[data-filter]")]
        .find((x) => x.textContent === v)
        ?.focus();
      return;
    }
    if (a === "self") {
      reset();
      source = 'P0 S1 Page loads\nP1 S2 Title contains "Mission Control"';
      rows = extract(source);
      go(1);
    }
    if (a === "analyze") await analyze();
    if (a === "reset") {
      reset();
      render();
    }
    if (a === "apply") {
      filters = structuredClone(view);
      render();
    }
    if (a === "all") {
      filters = {};
      view = {};
      render();
    }
    if (a === "clear") {
      view = {};
      render();
    }
    if (a === "failed") {
      view = { status: ["Failed"] };
      render();
    }
    if (a === "java") download("MissionTest.java", javaSource(url, plan()));
    if (a === "execute") await execute();
    if (a === "stop") controller.abort();
    if (a === "full") await $("#screen").requestFullscreen();
    if (a === "zoom")
      await el.parentNode.querySelector("img").requestFullscreen();
    if (a === "zip" || a === "pics") await pack(run, a === "pics");
    if (a === "log")
      download("execution.txt", (run?.events || []).map(log).join("\n"));
    if (a === "file") download(n, files(run)[n]);
    if (a === "print") window.print();
    if (a === "history") {
      run = await store("get", n);
      rows = structuredClone(run.rows);
      url = run.url;
      method = run.method;
      filters = structuredClone(run.filters);
      view = {};
      source = rows.map((c) => c.source).join("\n");
      issue = "";
      notice = "Viewing a saved run. Changes affect only the next execution.";
      go(6);
    }
    if (a === "remove" && confirm("Remove this locally archived run?")) {
      await store("delete", n);
      if (run?.id === n) run = null;
      render();
    }
    if (a === "pair") await pair();
  } catch (err) {
    toast(err.message);
  }
});
$("#assistant").onclick = () => {
  $("#chat").showModal();
  $("#question input").focus();
};
$("#close").onclick = () => $("#chat").close();
$("#question").onsubmit = async (e) => {
  e.preventDefault();
  const input = $("#question input"),
    q = input.value.trim();
  if (!q) return;
  input.value = "";
  const data = stage === "6" && run ? run.rows : rows,
    events = run?.events || [];
  const messages = $("#messages");
  messages.append("\n\nYou · " + q + "\n");
  let reply = answer(q, data, events);
  if (mode() !== "Rules") {
    try {
      reply = (
        await call({
          action: "chat",
          mode: mode(),
          context: JSON.stringify({
            guide,
            cases: data,
            events: events.slice(-15).map(log),
            q,
          }),
        })
      ).text;
    } catch (err) {
      reply = err.message + (fallback ? " · Rules\n" + reply : "");
    }
  }
  messages.append("Aero · " + reply);
  messages.scrollTop = messages.scrollHeight;
};
window.onhashchange = () => {
  render();
  main.focus();
  scrollTo(0, 0);
};
render();
health()
  .then((ok) => {
    $("#service").textContent = ok ? "● API online" : "API offline";
    return pair();
  })
  .catch(() => ($("#service").textContent = "API unavailable"));
