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

if(env.VERCEL_ENV==="production" && env.MC_VERIFY_INTEGRATIONS==="verify-issues"){
 const base=new URL(env.JIRA_URL)
 if(base.protocol==="https:" && base.hostname.endsWith(".atlassian.net")){
 for (const key of (env.MC_ISSUES||'').split(',').slice(0,7)){
 if(!/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(key)||key.split('-')[0]!==env.JIRA_PROJECT_KEY)continue
 try{
 const res=await fetch(base.origin+'/rest/api/3/issue/'+key+'?fields=summary,description,priority',{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Basic '+Buffer.from(env.JIRA_EMAIL.trim()+':'+env.JIRA_API_TOKEN.trim()).toString('base64')}})
 const data=res.ok?await res.json():null
 console.log(key+' verification '+(data?.key===key&&data?.fields?.summary?'PASS':'HTTP '+res.status))
 }catch{console.log(key+' verification unavailable')}
 }
 }
}

if (env.VERCEL_ENV === "production" && env.MYSQL_HOST) {
  try {
    const {diagnose}=await import("./evidence.js");
    console.log("MySQL verification",await diagnose());
  } catch (error) {
    const code=String(error.code || "");
    console.log("MySQL verification unavailable",/^[A-Z0-9_]{1,60}$/.test(code)?code:"connection or schema");
  }
}
