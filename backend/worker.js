import { chromium } from "playwright-core";
import sp from "@sparticuz/chromium";
import { flight } from "./flight.js";
import { air } from "./policy.js";

export async function execute(url, cases, emit, signal) {
  let browser, page, current, timer;
  const stop = () => browser?.close().catch(() => {});
  signal.addEventListener("abort", stop);
  try {
    emit({ message: "Starting isolated Chromium" });
    browser = await chromium.launch({
      args: sp.args.filter(
        (x) =>
          ![
            "--disable-web-security",
            "--allow-running-insecure-content",
          ].includes(x),
      ),
      executablePath: await sp.executablePath(),
      timeout: 25000,
    });
    signal.throwIfAborted();
    timer = setTimeout(stop, 90000);
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: false,
      serviceWorkers: "block",
    });
    page = await ctx.newPage();
    page.setDefaultTimeout(9000);
    await ctx.routeWebSocket("**/*", (ws) => ws.close());
    await ctx.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (
        u.origin !== url.origin ||
        u.username ||
        u.password ||
        !["GET", "HEAD"].includes(req.method()) ||
        (u.origin === air &&
          req.isNavigationRequest() &&
          !["/", "/onewaytrip"].includes(u.pathname))
      )
        return route.abort();
      if (!process.env.VERCEL && process.env.CODEX_NETWORK_PROXY_ACTIVE) {
        try {
          const r = await fetch(u, {
            method: req.method(),
            redirect: "manual",
            signal: AbortSignal.timeout(20000),
          });
          const headers = Object.fromEntries(r.headers);
          for (const h of [
            "content-encoding",
            "content-length",
            "transfer-encoding",
          ])
            delete headers[h];
          return await route.fulfill({
            status: r.status,
            headers,
            body: Buffer.from(await r.arrayBuffer()),
          });
        } catch {
          return route.abort();
        }
      }
      return route.continue();
    });
    const guard = async () => {
      signal.throwIfAborted();
      if (
        new URL(page.url()).origin !== url.origin ||
        (await page
          .locator(
            'iframe[src*="captcha" i]:visible,input[name*="captcha" i]:visible',
          )
          .count())
      )
        throw Error("Restricted page");
    };
    async function observe(message, status) {
      await guard();
      const frame = (
        await page.screenshot({ type: "png", timeout: 5000 })
      ).toString("base64");
      emit({
        id: current.id,
        message,
        status,
        frame,
        url: page.url().split(/[?#]/)[0],
      });
    }
    for (const c of cases) {
      current = c;
      signal.throwIfAborted();
      emit({ id: c.id, message: "Opening " + url.origin });
      const r = await page.goto(url.href, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await guard();
      if (!r?.ok() || new URL(page.url()).pathname !== url.pathname)
        throw Error("Target did not return expected page");
      await page.locator("body").waitFor();
      if (url.origin === air)
        await page.locator("#stationFrom").waitFor({ timeout: 20000 });
      await observe("Page ready · HTTP " + r.status());
      if (c.check === "flight") await flight(page, observe, guard);
      if (["text", "title"].includes(c.check)) {
        try {
          await page.waitForFunction(
            ({ type, value }) =>
              (type === "title"
                ? document.title
                : document.body.innerText
              ).includes(value),
            { type: c.check, value: c.expected },
            { timeout: 6000 },
          );
        } catch (e) {
          if (e.name !== "TimeoutError") throw e;
        }
      }
      const actual =
        c.check === "title"
          ? await page.title()
          : await page.locator("body").innerText();
      const passed =
        c.check === "flight" ||
        (c.check === "load"
          ? actual.trim().length > 0
          : actual.includes(c.expected));
      await observe(
        c.check +
          (c.check === "title" ? " · " + actual.slice(0, 160) : "") +
          " · " +
          (passed ? "Assertion passed" : "Expected observation missing"),
        passed ? "Passed" : "Failed",
      );
    }
  } catch (e) {
    if (!signal.aborted) {
      const message =
        e.name === "TimeoutError"
          ? "Browser step timed out"
          : String(e.message)
              .split("\n")[0]
              .slice(0, 140)
              .replace(/https?:\S+/g, "[target]");
      emit({ id: current?.id, message, status: "Blocked" });
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    await stop();
  }
}
