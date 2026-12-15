// Fixed, reviewed public journey. No credentials, passenger details or checkout.
export async function flight(page, observe, guard, retention = false, verify = async () => {}) {
  const at = (s) => page.locator(s);
  await at("#stationFrom").waitFor();
  await guard();
  if (!(await at('[id="One-Way"]').isChecked()))
    await at('label[for="One-Way"]').click();
  if (!(await at('[id="One-Way"]').isChecked()))
    throw Error("Trip type unconfirmed");
  const airports = [
    ["stationFrom", "Mumbai", "BOM"],
    ["stationTo", "Delhi", "DEL"],
  ];
  const hasAirport = async (field, code) =>
    (await at("#" + field).inputValue()).includes("(" + code + ")");
  async function selectAirport(field, city, code) {
    await guard();
    const input = at("#" + field);
    await input.fill("");
    await input.pressSequentially(city, { delay: 120 });
    await at("li.ui-menu-item:visible")
      .filter({ hasText: "(" + code + ")" })
      .first()
      .click();
    if (!(await hasAirport(field, code)))
      throw Error("Airport selection did not commit · " + code);
    await observe("Airport confirmed · " + code);
  }
  for (const airport of airports) await selectAirport(...airport);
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
  for (const [field, city, code] of airports) {
    if (!(await hasAirport(field, code))) {
      await observe("Airport selection cleared · restoring " + code);
      await selectAirport(field, city, code);
    }
  }
  for (const [field, , code] of airports) {
    if (!(await hasAirport(field, code)))
      throw Error("Airport selection missing before Search · " + code);
  }
  if ((await at("#originDate").inputValue()) !== [day, month, year].join("-"))
    throw Error("Departure date changed before Search");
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
  const resultsURL = page.url();
  const original = text.trim();
  await verify("BOOK NOW");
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
  await verify("Login");
  await observe(retention ? "Blank login popup verified" : "Blank login popup verified · stopped");
  if (!retention) return;
  await guard();
  const close = 'button.close:visible,[aria-label="Close"]:visible,.close:visible';
  await popup.locator(close).first().click();
  await popup.waitFor({state:"hidden"});
  await guard();
  if (await fare.isVisible()) {
    await at(".modal-content:visible").filter({has:fare}).locator(close).first().click();
    await fare.waitFor({state:"hidden"});
  }
  if (page.url() !== resultsURL || await card.innerText() !== route)
    throw Error("Original flight and results could not be confirmed");
  await observe("Login closed · same flight restored");
  await card.locator("button").filter({hasText:/^\s*view prices\s*$/i}).first().click();
  await fare.waitFor();
  await guard();
  const cards = at(".modal-content .cardFare:visible");
  const matches = [];
  for (const option of await cards.all()) {
    const marked = await option.evaluate(el => {
      const selector = '[aria-selected=true],[aria-checked=true],[aria-pressed=true],input:checked,.selected';
      return el.matches(selector) || !!el.querySelector(selector);
    });
    if (marked) matches.push(option);
  }
  const count = await cards.count();
  const unchanged = (await cards.allInnerTexts()).filter(t => t.trim() === original).length;
  if (unchanged === 1) await observe("Original fare, price and terms still listed · selection checked separately");
  await observe("Reopened fare panel · " + count + " fares · " + matches.length + " selected markers");
  if(matches.length !== 1)
    throw Error("KEY-7 · no unique selection marker. Fare selection is unobservable.");
  const chosen = matches[0];
  if ((await chosen.innerText()).trim() !== original || !(await chosen.getByText(/^book now$/i).first().isEnabled()))
    throw Error("KEY-7 · reopened fare or availability differs");
  await observe("KEY-7 · selected fare and price retained");

}
