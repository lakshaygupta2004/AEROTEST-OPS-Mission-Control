import sp from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import handler from "../api/control.js";
const base = "http://127.0.0.1:4173";
const api = createServer(async (req, res) => {
  if (req.url === "/api/control") {
    let raw = "";
    for await (const part of req) raw += part;
    req.body = JSON.parse(raw || "{}");
    return handler(req, res);
  }
});
await new Promise((ok) => api.listen(4199, "127.0.0.1", ok));
const server = createServer(async (req, res) => {
  let file = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!/^[a-z]+\.(js|html|css)$/.test(file)) {
    res.writeHead(404);
    return res.end();
  }
  const text = await readFile("../web/dist/" + file, "utf8");
  res.setHeader(
    "content-type",
    file.endsWith("js")
      ? "application/javascript"
      : file.endsWith("css")
        ? "text/css"
        : "text/html",
  );
  res.end(
    text.replace(
      /<meta name="api" content="[^"]+"[^>]*>/,
      '<meta name="api" content="http://127.0.0.1:4199/">',
    ),
  );
});
await new Promise((ok, no) =>
  server.on("error", no).listen(4173, "127.0.0.1", ok),
);
const b = await chromium.launch({
  executablePath: await sp.executablePath(),
  args: sp.args.filter(
    (x) =>
      !["--disable-web-security", "--allow-running-insecure-content"].includes(
        x,
      ),
  ),
});
try {
  const page = await b.newPage({ viewport: { width: 1366, height: 920 } });
  const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(6000);
  await page.goto(base);
  const click = (s) => page.locator(s).first().click();
  await page.waitForSelector(".hero");
  if (process.env.SHOT) await page.screenshot({ path: "/tmp/overview.png" });
  await click("[data-action=self]");
  await click('[data-filter=priority]:has-text("P0")');
  await click("[data-action=apply]");
  await click('nav a[href="#4"]');
  assert.equal(await page.locator("tbody tr").count(), 1);
  await click("#assistant");
  await page.locator("#question input").fill("show P0 cases");
  await click("#question button");
  assert.match(await page.locator("#messages").innerText(), /1 matching/);
  await click("#close");
  for (const width of [1366, 768, 390]) {
    await page.setViewportSize({ width, height: 840 });
    if(width <= 960){
      await click("#menu");
      await page.keyboard.press("Escape");
      assert.equal(await page.evaluate(()=>document.activeElement.id),"menu");
      await click("#menu");
    }
    await click("nav a[href=\"#1\"]");
    await page.fill("#issue","invalid");
    assert.ok(await page.locator("#issue:invalid").count());
    await page.fill("#issue","KEY-1");
    assert.ok(await page.locator("#issue:valid").count()); 
    for (const n of ["home", 1, 2, 3, 4, 5, 6, "settings", "history"]) {
      await page.goto(base + "/#" + n);
      await page.waitForFunction(
        () =>
          document.querySelector("aside [aria-current]")?.hash ===
          location.hash,
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        "overflow " + n + " " + width,
      );
      if(process.env.SHOT && n==="home") await page.screenshot({path:"/tmp/page"+width+".png"});
      if(n===4){
        await click("details summary");
        await page.fill(".codefind","import");
        await page.waitForSelector(".line.match");
      }
    }
  }
  console.log(
    "Navigation, chatbot and filters passed at desktop, tablet and mobile widths",
  );
  await page.setViewportSize({width:1366,height:840});
  if (process.env.LIVE_HOME === "yes") {
    await page.goto(base + "/#settings");
    await page.waitForSelector(".box code");
    process.env.DEVICE_SHA256 = await page
      .locator(".box code")
      .last()
      .innerText();
    process.env.ALLOWED_ORIGINS = "https://www.air.irctc.co.in";
    await click("[data-action=pair]");
    await page.getByText("Paired", { exact: true }).waitFor();
    await page.goto(base + "/#1");
    await page.locator("#url").fill("https://www.air.irctc.co.in/");
    await page.locator("#source").fill(process.env.LIVE_AIR === "yes" ? "P0 S1 Page loads and BOM to DEL fare opens a blank login dialog" : 'P0 S1 Display "One Way"');
    await click("[data-action=analyze]");
    if (process.env.LIVE_AIR === "yes") {
      process.env.AEROTEST_LIVE_SEARCH_ENABLED = "true";
      process.env.AEROTEST_LIVE_LOGIN_POPUP_ENABLED = "true";
      await click('nav a[href="#3"]');
      await page.selectOption("[data-field=check]", "flight");
      await page.check("[data-field=selected]");
    }
    await click('nav a[href="#5"]');
    if (process.env.LIVE_AIR === "yes") await page.check("#prebook");
    if (process.env.LIVE_RETENTION === "yes") {
      await page.check("#retention");
      await page.selectOption("#engine","java");
    }
    await page.check("#native");
    if (process.env.LIVE_MYSQL === "yes") await page.check("#mysql");
    await click("#approve");
    await click("[data-action=execute]");
    await page.waitForFunction(
      () =>
        document
          .querySelector("#terminal")
          ?.textContent.includes("Execution complete"),
      null,
      { timeout: 178000 },
    );
    const log = await page.innerText("#terminal");
    console.log(log);
    await page.locator("#screen img").waitFor();
    await click('nav a[href="#6"]');
    await page.locator("main img").first().waitFor();
    const wait = page.waitForEvent("download");
    await click("[data-action=zip]");
    await (await wait).saveAs("/tmp/mission-live.zip");
    if (process.env.LIVE_RETENTION === "yes") assert.match(log, /Login closed · same flight restored/);
    assert.match(log, /Passed/);
    if (process.env.LIVE_AIR === "yes") assert.match(log, /Blank login popup verified/);
    if (process.env.LIVE_MYSQL === "yes") assert.ok(log.includes("MySQL · 1 / 1 records verified"));
    assert.match(log, /Generated extent.html/);
    assert.match(log, /Generated allure.html/);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  api.closeAllConnections();
  api.close();
  server.closeAllConnections();
  server.close();
}
