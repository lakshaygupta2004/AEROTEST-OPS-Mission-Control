// Fixed, reviewed public journey. No credentials, passenger details or checkout.
export async function flight(page, observe, guard) {
  const at = (s) => page.locator(s);
  await at("#stationFrom").waitFor();
  await guard();
  if (!(await at('[id="One-Way"]').isChecked()))
    await at('label[for="One-Way"]').click();
  if (!(await at('[id="One-Way"]').isChecked()))
    throw Error("Trip type unconfirmed");
  for (const [field, city, code] of [
    ["stationFrom", "Mumbai", "BOM"],
    ["stationTo", "Delhi", "DEL"],
  ]) {
    await guard();
    const input = at("#" + field);
    await input.fill("");
    await input.pressSequentially(city, { delay: 120 });
    await at("li.ui-menu-item:visible")
      .filter({ hasText: "(" + code + ")" })
      .first()
      .click();
    if (!(await input.inputValue()).includes(code))
      throw Error("Airport not committed");
    await observe("Airport confirmed · " + code);
  }
  const date = new Date(Date.now() + 7 * 86400000);
  const [day, month, year] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(date)
    .split("/");
  const name = date.toLocaleString("en-US", {
    month: "long",
    timeZone: "Asia/Kolkata",
  });
  await at("#originDate").click();
  const cal = at(".datepicker.datepicker-dropdown:visible");
  const row = cal
    .locator(".date-table-right tr")
    .filter({ hasText: name })
    .filter({ hasText: year })
    .first();
  if (!/\bactive\b/.test((await row.getAttribute("class")) || ""))
    await row.click();
  const days = cal.locator(
    ".datepicker-days td.date > span:not(.dimmed):visible",
  );
  const i = (await days.allInnerTexts()).findIndex(
    (t) => t.trim().split("\n")[0] === String(+day),
  );
  if (i < 0) throw Error("Date unavailable");
  await days.nth(i).click();
  if ((await at("#originDate").inputValue()) !== [day, month, year].join("-"))
    throw Error("Date not confirmed");
  await at("#noOfpaxEtc").click();
  const counts = await at(
    ".room_guest-wrap-in:visible .years-wrap span",
  ).allInnerTexts();
  if (counts.map(Number).join(",") !== "1,0,0")
    throw Error("Party size unconfirmed");
  await at("#Traveller-Economy select").selectOption({ label: "Economy" });
  await at("#noOfpaxEtc").click();
  await observe(
    "One way · BOM → DEL · " +
      [day, month, year].join("-") +
      " · 1 adult · Economy",
  );
  await guard();
  await page.locator("button:visible").filter({hasText:/^\s*Search\s*$/i}).click();
  await page.waitForURL((u) => u.pathname === "/onewaytrip", {
    timeout: 22000,
  });
  const card = at("div.right-searchbarbtm:visible")
    .filter({ hasText: /\(BOM\)/i })
    .filter({ hasText: /\(DEL\)/i })
    .filter({ hasText: /VIEW PRICES/i })
    .first();
  await card.waitFor({ timeout: 20000 });
  const route = await card.innerText();
  await observe("Search results displayed");
  if (!/Mumbai|BOM/i.test(route) || !/Delhi|DEL/i.test(route))
    throw Error("Route unconfirmed");
  await observe("Results · matched BOM and DEL");
  await guard();
  await card
    .getByRole("button", { name: "View Prices", exact: true })
    .or(card.locator("button").filter({ hasText: /^\s*view prices\s*$/i }))
    .first()
    .click();
  const fare = at(".modal-content .cardFare:visible")
    .filter({ hasText: /book now/i })
    .first();
  const text = await fare.innerText();
  if (
    !/(?:₹|INR|Rs\.?)\s*[1-9][\d,]*/i.test(text) ||
    /unavailable|sold out/i.test(text)
  )
    throw Error("Available price unconfirmed");
  await observe("Available fare displayed");
  await guard();
  if (new URL(page.url()).pathname !== "/onewaytrip")
    throw Error("Unexpected page");
  await fare
    .locator("button:visible,a:visible")
    .filter({ hasText: /^\s*book now\s*$/i })
    .click();
  const popup = at(
    "[role=dialog]:visible,.modal.show:visible,.modal.in:visible,[class*=login-popup]:visible",
  )
    .filter({ hasText: /login/i })
    .filter({ has: at("input[type=password]") })
    .first();
  await popup.waitFor({timeout:20000});
  await popup.locator("input[placeholder='Enter User ID']:visible").waitFor();
  if (!(await popup.getByRole("button",{name:"Login",exact:true}).isEnabled())) throw Error("Login unavailable");
  const inputs = popup.locator(
    "input:visible:not([type=checkbox]):not([type=radio])",
  );
  if (
    (await inputs.count()) < 2 ||
    (await inputs.evaluateAll((xs) => xs.some((x) => x.value)))
  )
    throw Error("Blank credentials unconfirmed");
  await observe("Blank login popup verified · stopped");
}
