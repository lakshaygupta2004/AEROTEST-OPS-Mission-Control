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
const paths=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6',
'M4 4h6v6H4z M14 14h6v6h-6z M7 10v7h7 M15 5h4v4 M19 5l-6 6',
'M4 6l2 2 4-4 M12 6h9 M4 13l2 2 4-4 M12 13h9 M4 20h17',
'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',
'M4 3h16v18H4z M10 8l6 4-6 4z',
'M4 3v17h17 M8 16v-5 M13 16V5 M18 16V9',
'M3 5v5h5 M3 10a9 9 0 1 1 1 7 M12 7v6l4 2',
'M3 6h4m4 0h10 M3 18h10m4 0h4 M7 3h4v6H7z M13 15h4v6h-4z',
'M13 3h8v8 M21 3L10 14 M10 5H4v15h15v-6']
const icon=i=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" fill="none"><path d="${paths[i]}"/></svg>`
const descriptions=['Bring in a Jira story or enter acceptance criteria.','Trace each scenario to the line that defines it.','Choose assertions, priority and potential impact.','Review the selected scope and inspect the Java source.','Approve the checks and watch browser observations.','Inspect outcomes, screenshots and verified downloads.']
$("#nav").innerHTML='<small>Field notes</small><a href="#home">Overview</a><small>Testing workflow</small>'+labels.map((l,i)=>`<a href="#${i+1}">${l}<b>0${i+1}</b></a>`).join('')
document.querySelectorAll('nav a,.sidefoot a').forEach((a,i)=>a.insertAdjacentHTML('afterbegin',icon(i)))
const compact=matchMedia('(max-width: 960px)')
const side=$('#sidebar'),desk=$('.desk')
function drawer(open=false,restore=false){
 side.inert=compact.matches&&!open
 side.classList.toggle('open',open)
 desk.inert=open
 $('#shade').hidden=!open
 $('#menu').setAttribute('aria-expanded',String(open))
 document.body.classList.toggle('locked',open)
 if(open)$('#dismiss').focus()
 if(restore)$('#menu').focus()
}
drawer()
compact.onchange=()=>drawer()
$('#menu').onclick=()=>drawer(true)
$('#dismiss').onclick=$('#shade').onclick=()=>drawer(false,true)
side.addEventListener('click',e=>{if(compact.matches&&e.target.closest('a'))drawer(false,true)})
document.addEventListener('keydown',e=>{
 if(!side.classList.contains('open'))return
 if(e.key==='Escape'){drawer(false,true);return}
 if(e.key!=='Tab')return
 const focusable=[...side.querySelectorAll('a,button')]
 if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}
 else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}
})
$('.skip').onclick=e=>{e.preventDefault();main.focus();main.scrollIntoView()}
$('#env').textContent=location.hostname==='127.0.0.1'||location.hostname==='localhost'?'Local':'Hosted'
let hit=-1
$('#query').oninput=()=>hit=-1
$('#find').onsubmit=e=>{
 e.preventDefault()
 const q=$('#query').value.trim().toLowerCase()
 const choices=[...main.querySelectorAll('h1,h2,h3,tr,.stage,p,summary,.line,.stat')].filter(n=>q&&n.textContent.toLowerCase().includes(q))
 main.querySelectorAll('.found').forEach(x=>x.classList.remove('found'))
 if(!choices.length)return toast('No matches on this page.')
 hit=(hit+1)%choices.length
 const node=choices[hit];node.closest('details')?.setAttribute('open','')
 node.classList.add('found');node.scrollIntoView({block:'center'});toast((hit+1)+' of '+choices.length)
}
function heading(tag,title,description,actions=''){
 return `<section class="hero"><div><span class="tag">${tag}</span><h1>${title}</h1><p>${description}</p></div>${actions}</section>`
}
function pipeline(){
 return '<ol class="progress" aria-label="Workflow stages">'+labels.map((l,i)=>`<li><a href="#${i+1}" ${stage===String(i+1)?'aria-current="step"':''}><b>0${i+1}</b>${l}</a></li>`).join('')+'</ol>'
}
function home(){
 const observed=run?.rows.filter(c=>['Passed','Failed'].includes(c.status)).length||0
 const summary=[rows.length+' lines',rows.length+' scenarios',plan().length+' selected',plan().length?'Review':'Pending',busy?'Running':run?'Recorded':'Pending',run?'View report':'Pending']
 return heading('Quality engineering / Overview','Mission Control','Plan browser checks, review the scope and follow each result back to its source.',link('＋ New run',1,'btn primary'))+
 `<div class="notice"><b aria-hidden="true">i</b><span>${operator?'Device paired. Review the target and selected cases before starting a run.':'Public checks run on this workspace. Pair a device to use Jira and approved external sites.'}</span>${link(operator?'Settings':'Pair device','settings','plain')}</div>`+
 stats([['Requirements',rows.length],['Selected checks',plan().length],['Assertions observed',observed],['Screenshots',run?.events.filter(e=>e.frame).length||0]])+
 `<div class="ledger"><section class="box"><div class="row"><h2>Workflow register</h2><small>06 stages</small></div>${labels.map((l,i)=>`<a class="stage" href="#${i+1}"><b>0${i+1}</b><span><strong>${l}</strong><span>${descriptions[i]}</span></span><span class="badge">${summary[i]}</span><i aria-hidden="true">→</i></a>`).join('')}</section>
 <div><section class="box record"><div class="row"><small>Current entry</small>${icon(1)}</div><h2>${escape(issue||run?.id|| (rows.length?'Manual criteria':'No active run'))}</h2>
 <dl><dt>Source</dt><dd>${issue?'Jira':rows.length?'Manual':'Unassigned'}</dd><dt>Processing</dt><dd>${escape(mode())}</dd><dt>Execution</dt><dd>${busy?'Running':run?'Recorded':'Not started'}</dd></dl>
 ${btn('Check this site →','self')}</section>
 <section class="box"><small>Field note / 01</small><h2>Choose your scope</h2><p>Filter by priority and impact, then apply your selection to the workflow. Unmapped cases stay in review.</p>${link('Review test cases →',3,'plain')}</section></div></div>`
}
function viewer(code){
 return '<label>Find a line<input type="search" class="codefind" placeholder="Search source"></label><small role="status" class="linecount"></small><pre tabindex="0" class="viewer">'+code.split('\n').map((l,i)=>'<span class="line"><b aria-hidden="true">'+(i+1)+'</b>'+escape(l)+'</span>').join('')+'</pre>'
}
function intake() {
  return `<div class="split">${tile(
    "Source",
    `<label for="issue">Jira issue key</label><form id="jira"><input id="issue" aria-label="Jira issue key" value="${escape(issue)}" placeholder="Enter issue key" required pattern="[A-Za-z][A-Za-z0-9_]*-[1-9][0-9]*" title="Enter a project key followed by a hyphen and issue number"><button>Fetch Jira</button></form>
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
  return `<div class="scroll" tabindex="0" role="region" aria-label="Case register"><table><thead><tr><th>Case</th><th>Source / observation</th><th>Priority</th><th>Impact</th><th>Result</th></tr></thead><tbody>${data
    .map((c) => {
      const select = (k, vs) =>
        `<select aria-label="${k} ${c.id}" data-id="${c.id}" data-field="${k}">${options(vs, c[k])}</select>`;
      return `<tr><td><code>${c.id}</code>${edit ? `<label><input type="checkbox" data-id="${c.id}" data-field="selected" ${c.selected ? "checked" : ""}> Include</label>` : ""}<small>Line ${c.line}</small></td><td>${escape(c.source)}<p>${escape(c.requirement || "")}</p>
 ${stage === "2" ? `<small>${c.id} → TS-${c.id} → TC-${c.id}</small><p>${c.kind} · Verify ${escape(c.requirement || c.source)}</p>` : ""}
 ${edit ? `<label>Assertion ${select("check", ["manual", "load", "title", "text", ...(url === "https://www.air.irctc.co.in/" ? ["flight"] : [])])}</label>${["text", "title"].includes(c.check) ? `<input aria-label="Expected ${c.id}" data-field="expected" data-id="${c.id}" value="${escape(c.expected)}" maxlength="240">` : ""}` : ""}
 <small>${eligible(c) ? escape(c.check + " " + c.expected) : "Manual review"} · ${c.kind}</small><p>${escape(c.reason)}</p></td>
 <td>${edit ? select("priority", levels) : c.priority}</td><td>${edit ? select("severity", impacts) : c.severity}</td><td ><span class="badge ${c.status||""}">${c.status || "Unexecuted"}</span></td></tr>`;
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
      `<code>${escape(url)}</code><p>Choose Chromium or Java 21 Selenium on the execution screen. The worker runs a fixed TestNG harness using your approved assertions. Flight navigation uses Playwright. Java mode adds Selenium checks on fare and login screens.</p>${table(checks)}<details><summary>Java 21 · Selenium / TestNG</summary>${viewer(javaSource(url, checks))}${btn("Download MissionTest.java", "java")}</details>`,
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
 <label>Execution engine <select id="engine"><option value="chromium">Chromium · Playwright</option><option value="java">Java 21 · Selenium · TestNG</option></select></label>
 ${operator && integrations.MySQL ? '<label><input type="checkbox" id="mysql"> Save case IDs, status, browser, screenshot paths and checksums to MySQL and verify readback. Images stay in your evidence ZIP.</label>' : ""}
 <label><input id="native" type="checkbox" checked> Generate ExtentReports and Allure</label>
 ${plan().some((c) => c.check === "flight") ? '<label><input type="checkbox" id="prebook"> Approve BOM to DEL, one way, seven days ahead, one adult, Economy. Inspect first available prices up to the blank login popup.</label><label><input id="retention" type="checkbox"> KEY-7 · close the blank dialog and reopen fares to check retention. No login or payment.</label>' : ""}
 <label><input type="checkbox" id="approve"> I am authorized to run these ${plan().length} checks on ${escape(url)}.</label>
 ${btn("Run selected", "execute", "primary")}`
    } ${link("Open reports →", 6)}</div>
 <div class="flight"><section class="box"><div class="row"><h2>Browser · Chromium</h2>${btn("Fullscreen", "full")}</div><p id="location">${escape(last?.url || run?.url || "No session")}</p><div class="screen" id="screen">${last ? `<img alt="Last captured browser state" src="data:image/png;base64,${last.frame}">` : "Waiting for the first browser observation"}</div><small>Captured step frames · ${escape(run?.id || "No run")}</small></section>
 ${tile("Execution plan", '<div id="plan">' + stepList() + "</div>")}</div>
 ${tile(busy?"Terminal · live events":"Terminal · recorded events", '<pre role="log" id="terminal">' + escape(active.map(log).join("\n") || "No execution events yet.") + "</pre>" + btn("Download log", "log"))}`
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
    (run.approval?.mysql ? tile("MySQL evidence",escape(run.events.find(e=>e.mysql)?.message || "No verified database response.")) : "") +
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
  if(!["home","settings","history","1","2","3","4","5","6"].includes(stage))stage="home";
  if (busy && stage !== "5") {
    location.hash = "5";
    return;
  }
  const title = titles[stage] || labels[Number(stage) - 1] || titles.home;
  $("#crumb").textContent = title;
  $("#folio").textContent = String(+stage||0).padStart(2,'0')
  hit=-1
  $('#query').value=''
  document.title='Aerotest Ops · '+title
  document.querySelectorAll("nav a,.sidefoot a").forEach((a) => {
    if (a.hash === "#" + stage) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  let html=stage==='home'?home():heading(labels.includes(title)?'Agent 0'+stage+' / '+method:'Workspace',title,descriptions[+stage-1]||(stage==='settings'?'Check this browser and its integration access.':'Review results saved on this device.'))+(labels.includes(title)?pipeline():'')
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
              + btn("Check MySQL connection", "database") + '<p id="db-result" role="status"></p>'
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
  if(stage==='6'&&run){
    const shots=run.events.filter(e=>e.frame)
    if(shots.length>1)main.insertAdjacentHTML('beforeend',tile('Before / after · first and last frames','<div class="grid">'+[shots[0],shots.at(-1)].map((e,i)=>'<figure><figcaption>'+(i?'After':'Before')+' · '+escape(e.id)+' · '+escape(e.at)+'</figcaption><img alt="'+(i?'Last':'First')+' captured frame" src="data:image/png;base64,'+e.frame+'"></figure>').join('')+'</div>'))
  }
  for(const field of main.querySelectorAll('.codefind'))field.oninput=()=>{
    const q=field.value.trim().toLowerCase(), lines=[...field.closest('details').querySelectorAll('.line')]
    const matches=lines.filter(l=>{const match=q&&l.textContent.toLowerCase().includes(q);l.classList.toggle('match',!!match);return match})
    field.closest('details').querySelector('.linecount').textContent=q?matches.length+' matching lines':''
    if(matches.length)matches[0].parentElement.scrollTop=matches[0].offsetTop
  }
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
    runId: "RUN-" + new Date().toISOString().replace(/[:.]/g, "-"),
    mysql: !!$("#mysql")?.checked,
    engine: $("#engine").value,
    nativeReports: $("#native").checked,
    approved: true,
    flightApproval,
    retention: flightApproval && !!$("#retention")?.checked,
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
    id: body.runId,
    url,
    method,
    rows: snapshot,
    plan: selected,
    engine: body.engine,
    nativeReports: body.nativeReports,
    filters: structuredClone(filters),
    events: [],
    approval: { at: new Date().toISOString(), flightApproval, retention: body.retention, mysql: body.mysql },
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
  $('#paired').textContent=operator?'Device paired':'Public access';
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
  const key = $("#issue").value.trim().toUpperCase();
  const submit=e.target.querySelector("button");submit.disabled=true;submit.textContent="Fetching…"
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
  } finally {submit.disabled=false;submit.textContent="Fetch Jira"}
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
    if (a === "analyze") {
      el.disabled=true; el.textContent="Analyzing…"
      try{await analyze()}finally{el.disabled=false;el.textContent="Analyze criteria"}
    }
    if (a === "reset") {
      if ((rows.length || $("#source")?.value) && !confirm("Clear the current criteria and selection? Saved runs will remain.")) return;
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
    if (a === "database") {
      const out = $("#db-result");
      el.disabled = true;
      out.textContent = "Checking MySQL…";
      try { out.textContent = (await call({action:"database"})).message; }
      catch { out.textContent = "Connection check unavailable. Check device pairing and retry."; }
      finally { el.disabled = false; }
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
