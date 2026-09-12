// services/parseSchedule.js
//
// Parses the Classes.aspx schedule table into structured rows. Each
// row is one distinct (course, period, marking-period block) slot —
// most courses appear twice, once for each half of the year's block
// schedule (e.g. M1-M3 vs M4-M6).

const cheerio = require("cheerio");

function parseSchedule(html) {
  const $ = cheerio.load(html);
  const rows = [];

  $("#plnMain_dgSchedule tr")
    .slice(1) // skip header row
    .each((_, row) => {
      const cells = $(row)
        .find("td")
        .map((_, el) => $(el).text().trim().replace(/\s+/g, " "))
        .get();

      if (cells.length >= 9 && cells.some(Boolean)) {
        rows.push({
          courseCode: cells[0],
          courseName: cells[1],
          period: cells[2],
          teacher: cells[3],
          room: cells[4],
          days: cells[5],
          markingPeriods: cells[6],
          building: cells[7],
          status: cells[8],
        });
      }
    });

  return rows;
}

module.exports = { parseSchedule };