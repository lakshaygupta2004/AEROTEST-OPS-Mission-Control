// Opt-in production smoke checks. Only service names and outcomes enter the build log.
const env = process.env;
async function verify(service, request) {
  try {
    const r = await request();
    if (!r.ok) {
      console.log(service + " verification HTTP " + r.status);
      return;
    }
    const body = await r.json();
    const valid =
      service === "Jira"
        ? body.key === env.JIRA_PROJECT_KEY
        : !!body.choices?.[0]?.message?.content?.trim();
    console.log(
      service + " verification " + (valid ? "PASS" : "unexpected response"),
    );
  } catch {
    console.log(service + " verification unavailable");
  }
}
if (env.VERCEL_ENV === "production" && env.MC_VERIFY_INTEGRATIONS === "once") {
  const opts = { redirect: "error", signal: AbortSignal.timeout(18000) };
  if (
    env.JIRA_API_TOKEN &&
    env.JIRA_EMAIL &&
    env.JIRA_PROJECT_KEY &&
    env.JIRA_URL
  ) {
    const base = new URL(env.JIRA_URL);
    if (
      base.protocol === "https:" &&
      base.hostname.endsWith(".atlassian.net")
    ) {
      await verify("Jira", () =>
        fetch(
          base.origin +
            "/rest/api/3/project/" +
            encodeURIComponent(env.JIRA_PROJECT_KEY),
          {
            ...opts,
            headers: {
              Authorization:
                "Basic " +
                Buffer.from(
                  env.JIRA_EMAIL.trim() + ":" + env.JIRA_API_TOKEN.trim(),
                ).toString("base64"),
            },
          },
        ),
      );
    }
  }
  if (env.OPENAI_API_KEY && env.AEROTEST_LIVE_OPENAI_ENABLED === "true") {
    await verify("OpenAI", () =>
      fetch("https://api.openai.com/v1/chat/completions", {
        redirect: "error",
        signal: AbortSignal.timeout(18000),
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.OPENAI_API_KEY.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-4o-mini",
          messages: [{ role: "user", content: "Reply OK" }],
          max_completion_tokens: 8,
        }),
      }),
    );
  }
}
