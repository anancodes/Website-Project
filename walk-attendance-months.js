// walk-attendance-months.js
//
// Walks backward through every month of attendance data, one WebForms
// postback at a time, saving each month's raw HTML to its own file.
// Stops automatically once there's no "previous month" link anymore
// (should land on August — the start of the school year).
//
// This is old-school ASP.NET WebForms: each request must carry the
// __VIEWSTATE from the PREVIOUS response, plus a __EVENTARGUMENT code
// (like "V9709") that changes every time. We can't skip ahead or
// guess these — each step has to come from the one before it.
//
// Run: node walk-attendance-months.js

require("dotenv").config();
const fs = require("fs");
const cheerio = require("cheerio");
const { HacSession, BASE_URL } = require("./hac-client");

const MAX_MONTHS = 15; // safety cap, in case something loops forever
const OUTPUT_DIR = "attendance-months";

// Pulls every hidden WebForms field generically (same philosophy as
// login() in hac-client.js) — don't hardcode names, since they can
// vary or change.
function extractHiddenFields(html) {
  const $ = cheerio.load(html);
  const fields = {};
  $('input[type="hidden"]').each((_, el) => {
    const name = $(el).attr("name");
    if (name) fields[name] = $(el).attr("value") || "";
  });
  return fields;
}

// Finds the "previous month" postback link and pulls out its
// __EVENTARGUMENT value (the "V9709" part).
function findPreviousMonthArg(html) {
  const $ = cheerio.load(html);
  const link = $('a[title*="previous month" i]').first();
  if (!link.length) return null;
  const href = link.attr("href") || "";
  const match = href.match(/__doPostBack\('([^']+)','([^']*)'\)/);
  return match ? { target: match[1], argument: match[2] } : null;
}

// Best-effort guess at the displayed month/year label, just for
// naming saved files sensibly — not used for any real logic.
function guessMonthLabel(html, fallbackIndex) {
  const text = cheerio.load(html)("body").text();
  const match = text.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}/);
  return match ? match[0].replace(/\s+/g, "-") : `month-${fallbackIndex}`;
}

async function main() {
  const session = new HacSession();
  await session.login(process.env.HAC_USERNAME, process.env.HAC_PASSWORD);
  console.log("✅ Logged in.\n");

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Step 1: visit the parent shell page for session context (same
  // pattern that worked for Classwork and Schedule).
  const parentRes = await session.fetch("/Attendance/MonthView");
  if (parentRes.url.toLowerCase().includes("logon")) {
    console.log("❌ Got bounced to login visiting the shell page.");
    return;
  }

  // Step 2: fetch the current month's calendar directly.
  let currentUrl = "/Content/Attendance/MonthlyView.aspx";
  let res = await session.fetch(currentUrl, {
    headers: { Referer: `${BASE_URL}/Attendance/MonthView` },
  });
  if (res.url.toLowerCase().includes("logon")) {
    console.log("❌ Got bounced to login fetching MonthlyView.aspx.");
    return;
  }
  let html = await res.text();

  let count = 0;
  while (count < MAX_MONTHS) {
    const label = guessMonthLabel(html, count);
    const filename = `${OUTPUT_DIR}/${label}.html`;
    fs.writeFileSync(filename, html);
    console.log(`[${count}] Saved "${label}" -> ${filename} (${html.length} bytes)`);

    const prev = findPreviousMonthArg(html);
    if (!prev) {
      console.log("\nNo more 'previous month' link found — stopping here.");
      break;
    }

    // Build the postback: every hidden field from the current page,
    // plus the event target/argument telling it which month to show.
    const fields = extractHiddenFields(html);
    const form = new URLSearchParams(fields);
    form.set("__EVENTTARGET", prev.target);
    form.set("__EVENTARGUMENT", prev.argument);

    res = await session.fetch(currentUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Referer: `${BASE_URL}${currentUrl}`,
      },
      body: form.toString(),
    });

    if (res.url.toLowerCase().includes("logon")) {
      console.log("❌ Got bounced to login mid-walk — session likely expired.");
      break;
    }

    html = await res.text();
    count++;
  }

  console.log(`\nDone. Saved ${count + 1} month(s) to ./${OUTPUT_DIR}/`);
  console.log("Open them in VS Code and look for one with real attendance");
  console.log("codes (tardies/absences) — tell me which file, and we'll");
  console.log("design the parser against that one.");
}

main().catch((err) => {
  console.error("❌", err.message);
});