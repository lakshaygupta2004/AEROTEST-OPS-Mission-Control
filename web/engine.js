export const levels = ["P0", "P1", "P2", "P3", "P4"],
  impacts = ["S1", "S2", "S3", "S4", "S5"];
export const labels = [
  "Requirements",
  "Scenarios",
  "Test cases",
  "Automation",
  "Execution",
  "Reports",
];
export const guide = [
  "Agent 1 extracts source lines from Jira or manual criteria. Verify the site and review P0–P4 urgency and S1–S5 impact.",
  "Agent 2 derives a scenario for each criterion. View filters leave the execution scope unchanged.",
  "Agent 3 maps observations to browser checks. Unmapped steps stay manual. Edit the expected value and classification before approval.",
  "Agent 4 exports a Selenium TestNG class and previews the exact scope. The hosted worker runs equivalent bounded Chromium checks, never submitted code.",
  "Agent 5 streams real browser frames, actions and assertion outcomes. Stop ends the stream. Website restrictions are recorded as blockers.",
  "Agent 6 shows actual outcomes, unexecuted cases, logs and screenshots. Export a ZIP before clearing browser data.",
];
export function extract(text, key = "LOCAL", priority = "", severity = "") {
  const lines = text
    .split(/\r?\n/)
    .map((v, i) => [v.trim().replace(/^(?:[-*•]|\d+[.)])\s*/, ""), i + 1]);
  return lines
    .filter(
      ([v]) =>
        v &&
        !/^(?:acceptance criteria|description|requirements?|test data|url|website|application url)\s*:?\s*$/i.test(
          v,
        ) &&
        !/^((application |base )?url|website)\s*:/i.test(v),
    )
    .map(([source, line]) => {
      const id = key + "-" + String(line).padStart(3, "0");
      const negative =
        /\b(not|invalid|reject|prevent|denied|error|blocked)\b/i.test(source);
      const quote = source.match(/["“]([^"”]+)["”]/)?.[1] || "";
      const check = /\btitle\b/i.test(source)
        ? "title"
        : /\b(page|homepage|website) (loads|opens|is accessible)\b/i.test(
              source,
            )
          ? "load"
          : negative
            ? "manual"
            : quote
              ? "text"
              : "manual";
      return {
        id,
        line,
        source,
        priority:
          source.match(/\bP[0-4]\b/i)?.[0].toUpperCase() ||
          priority ||
          (/critical|blocker/i.test(source) ? "P0" : "P2"),
        severity:
          source.match(/\bS[1-5]\b/i)?.[0].toUpperCase() ||
          severity ||
          (/cosmetic/i.test(source)
            ? "S5"
            : /critical/i.test(source)
              ? "S1"
              : "S3"),
        kind: negative
          ? "Negative"
          : /limit|minimum|maximum/i.test(source)
            ? "Boundary"
            : "Functional",
        check: negative || (check === "title" && !quote) ? "manual" : check,
        expected: quote,
        selected: true,
      };
    });
}
export function matches(c, f) {
  return ["priority", "severity", "kind", "status"].every(
    (k) => !f[k]?.length || f[k].includes(c[k] || "Unexecuted"),
  );
}
export function eligible(c) {
  return (
    c.check === "load" ||
    (["text", "title"].includes(c.check) && !!c.expected.trim()) ||
    c.check === "flight"
  );
}
export function scope(rows, f) {
  return rows.filter((c) => c.selected && matches(c, f) && eligible(c));
}
export function javaSource(url, rows) {
  const q = (s) => JSON.stringify(s);
  return `import org.openqa.selenium.*;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.testng.Assert;
import org.testng.annotations.*;
import java.time.Duration;

public class MissionTest {
  WebDriver browser;
  @BeforeMethod public void start() { browser = new ChromeDriver(); }
  @AfterMethod(alwaysRun=true) public void close() { if(browser!=null) browser.quit(); }
${rows
  .filter((c) => ["load", "text", "title"].includes(c.check))
  .map(
    (c) => `  @Test public void test_${c.id.replace(/[^a-zA-Z0-9]/g, "_")}() {
    browser.get(${q(url)});
    new WebDriverWait(browser,Duration.ofSeconds(15)).until(d ->
      ${c.check === "load" ? 'd.findElement(By.tagName("body")).isDisplayed()' : (c.check === "title" ? "d.getTitle()" : 'd.findElement(By.tagName("body")).getText()') + ".contains(" + q(c.expected) + ")"});
  }`,
  )
  .join("\n")}
}`;
}
export function answer(question, rows, events) {
  const q = question.toLowerCase(),
    agent = q.match(/agent\s*([1-6])/);
  if (agent) return guide[Number(agent[1]) - 1];
  if (/workflow|architecture|project|agents/.test(q)) return guide.join("\n\n");
  if (/log|last step|currently/.test(q))
    return (
      events
        .slice(-5)
        .map((e) => e.at + " " + e.message)
        .join("\n") || "No observed events."
    );
  if (/report|download|screenshot/.test(q))
    return (
      guide[5] + " Captured frames: " + events.filter((e) => e.frame).length
    );
  const p = q.match(/\bp[0-4]\b/)?.[0],
    s = q.match(/\bs[1-5]\b/)?.[0] || (/critical/.test(q) ? "s1" : null);
  const statuses = [
    "failed",
    "blocked",
    "passed",
    "cancelled",
    "unexecuted",
  ].filter((k) => q.includes(k));
  if (
    !p &&
    !s &&
    !statuses.length &&
    !/case|result|requirement|summary|scope|test|coverage/.test(q)
  )
    return "Ask about Agent 1–6, workflow, failed tests, P0 cases, critical requirements, logs or reports.";
  const list = rows.filter(
    (c) =>
      (!p || c.priority === p.toUpperCase()) &&
      (!s || c.severity === s.toUpperCase()) &&
      (!statuses.length ||
        statuses.includes((c.status || "Unexecuted").toLowerCase())),
  );
  return (
    list.length +
    " matching cases.\n" +
    list
      .map((c) =>
        [
          c.id,
          c.priority,
          c.severity,
          c.status || "Unexecuted",
          c.source,
          c.reason,
        ]
          .filter(Boolean)
          .join(" · "),
      )
      .join("\n")
  );
}
