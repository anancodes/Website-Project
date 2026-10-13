// services/parseAttendance.js
// Robust parser for HAC MonthlyView calendar table (id="plnMain_cldAttendance").
// Returns only abnormal attendance codes as:
//   { monthLabel, day, period, code, description }

const cheerio = require("cheerio");

// Edit this set to match your district's "abnormal" codes.
const ABNORMAL_LETTERS = new Set(["A", "T", "U", "I", "E", "H", "S"]);
// Additional keywords that should flag a cell as abnormal if present
const ABNORMAL_KEYWORDS = ["absent", "tard", "late", "unexc", "susp", "early depart"];

function extractDayFromText(text) {
  if (!text) return null;
  const m = text.match(/\b([1-9]|[12][0-9]|3[01])\b/);
  return m ? parseInt(m[1], 10) : null;
}

// Prefer title/alt/aria attributes for a precise description/code,
// otherwise search the cell's visible text for patterns like "7 A" or "7 - A".
function findCodeAndDescriptionForCell(td$) {
  const inner = td$.find("[title], img[alt], img[title], [aria-label]").first();
  const rawHint = (inner.attr("title") || inner.attr("alt") || inner.attr("aria-label") || "").trim();

  const cellText = td$.text().replace(/\s+/g, " ").trim();
  // Remove the leading day number if present to make description extraction easier
  const withoutDay = cellText.replace(/^[\s\n\r]*\d{1,2}\b[^\d]*/, "").trim();

  // Helper to normalize a candidate token
  const norm = (s) => (s ? String(s).trim().toUpperCase() : "");

  // 1) If rawHint contains a letter-like token (example: "4b" or "A" or "Tardy")
  if (rawHint) {
    // Extract a short token (letter(s) or number+letter) if present
    const tokenMatch = rawHint.match(/([A-Za-z]{1,2}|\d+[A-Za-z]{0,2})/);
    const token = tokenMatch ? norm(tokenMatch[1]) : null;
    // Determine a description: prefer a human readable phrase inside rawHint or fallback to cellText without day
    const description = rawHint.length > 0 ? rawHint : withoutDay;

    return { token, description };
  }

  // 2) Try to find a short code adjacent to the day number in the visible text:
  // Examples matched: "7 A", "7 - A", "7\nA", "7 A (Tardy)" or "7 4b"
  const adjacentMatch = cellText.match(/\b(\d{1,2})\b[^\dA-Za-z]{0,8}([A-Za-z]{1,2}|\d+[A-Za-z]{1,2})\b/);
  if (adjacentMatch) {
    const token = norm(adjacentMatch[2]);
    const description = withoutDay || token;
    return { token, description };
  }

  // 3) Last resort: scan for known keyword words in the cell text that signal abnormality
  const lower = cellText.toLowerCase();
  for (const kw of ABNORMAL_KEYWORDS) {
    if (lower.includes(kw)) {
      // Use the keyword as description and leave token null (will be filtered later)
      return { token: null, description: cellText };
    }
  }

  return { token: null, description: null };
}

function isAbnormalToken(token, description) {
  if (!token && !description) return false;
  if (token) {
    // If token contains a letter, check if it's in the abnormal set
    const letterMatch = token.match(/[A-Z]/i);
    if (letterMatch && ABNORMAL_LETTERS.has(letterMatch[0].toUpperCase())) return true;
    // Special case: token like "4B" sometimes means code "B" — try to pick the letter part
    const trailingLetter = token.match(/[A-Z]$/i);
    if (trailingLetter && ABNORMAL_LETTERS.has(trailingLetter[0].toUpperCase())) return true;
  }
  if (description) {
    const d = description.toLowerCase();
    for (const kw of ABNORMAL_KEYWORDS) if (d.includes(kw)) return true;
  }
  return false;
}

function guessMonthLabel($) {
  const bodyText = $("body").text();
  const m = bodyText.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}/i);
  return m ? m[0].replace(/\s+/g, " ") : "";
}

// parse html for a single month and return array of abnormal items for that month
function parseMonthlyHtml(html) {
  const $ = cheerio.load(html);
  const monthLabel = guessMonthLabel($);
  const results = [];

  // Target the calendar table if present
  const table = $("#plnMain_cldAttendance").first();
  const tds = table && table.length ? table.find("td") : $("td");

  tds.each((_, td) => {
    const td$ = $(td);
    const text = td$.text().replace(/\s+/g, " ").trim();
    const day = extractDayFromText(text);
    if (!day) return;

    const { token, description } = findCodeAndDescriptionForCell(td$);

    // Only consider as abnormal when we detect an abnormal token or keyword
    if (!isAbnormalToken(token, description)) return;

    // Normalize code: prefer a single letter if present, otherwise use token
    let code = null;
    if (token) {
      const letter = (token.match(/[A-Z]/i) || []).shift();
      code = letter ? letter.toUpperCase() : token;
    }

    const desc = (description || "").trim() || code || "";
    results.push({
      monthLabel,
      day,
      period: "N/A", // extracted period logic can be added if we see it in your HTML
      code,
      description: desc,
    });
  });

  // dedupe by month|day|code and sort
  const keyed = new Map();
  for (const r of results) {
    const key = `${r.monthLabel}|${r.day}|${r.code || ""}`;
    if (!keyed.has(key)) keyed.set(key, r);
  }
  return Array.from(keyed.values()).sort((a, b) => a.day - b.day);
}

module.exports = { parseMonthlyHtml };