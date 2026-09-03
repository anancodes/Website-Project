// services/parseClasswork.js
//
// Parses the legacy Assignments.aspx HTML into structured course data.
// This is the same logic proven out in parse-classwork.js, just
// wrapped as an importable function instead of a standalone script.

const cheerio = require("cheerio");

function parseClasswork(html) {
  const $ = cheerio.load(html);
  const courses = [];

  $(".AssignmentClass").each((_, block) => {
    const $block = $(block);

    const headerLink = $block.find("a.sg-header-heading").first();
    const name = headerLink.text().trim().replace(/\s+/g, " ");

    const onclick = headerLink.attr("onclick") || "";
    const sectionKeyMatch = onclick.match(/OpenClassPopUpWithMarkingPeriod\('(\d+)'/);
    const sectionKey = sectionKeyMatch ? sectionKeyMatch[1] : null;

    const avgText = $block.find('[id*="lblHdrAverage"]').first().text().trim();
    const avgMatch = avgText.match(/([\d.]+)/);
    const average = avgMatch ? parseFloat(avgMatch[1]) : null;

    // --- Assignments table ---
    const assignmentsTable = $block.find('table[id*="dgCourseAssignments"]').first();
    const assignments = [];
    assignmentsTable
      .find("tr")
      .slice(1)
      .each((_, row) => {
        const cells = $(row)
          .find("td")
          .map((_, td) => $(td).text().trim())
          .get();
        if (cells.length >= 10 && cells[2]) {
          assignments.push({
            dateDue: cells[0],
            dateAssigned: cells[1],
            name: cells[2].trim().replace(/\s+/g, " "),
            category: cells[3],
            score: cells[4],
            totalPoints: cells[5],
            weight: cells[6],
            weightedScore: cells[7],
            weightedTotalPoints: cells[8],
            percentage: cells[9],
          });
        }
      });

    // --- Categories table ---
    const categoriesTable = $block.find('table[id*="dgCourseCategories"]').first();
    const categories = [];
    categoriesTable
      .find("tr")
      .slice(1)
      .each((_, row) => {
        const cells = $(row)
          .find("td")
          .map((_, td) => $(td).text().trim())
          .get();
        if (cells.length >= 6 && cells[0] && cells[0] !== "Total Points:") {
          categories.push({
            category: cells[0],
            studentPoints: cells[1],
            maxPoints: cells[2],
            percent: cells[3],
            categoryWeight: cells[4],
            categoryPoints: cells[5],
          });
        }
      });

    courses.push({ name, sectionKey, average, categories, assignments });
  });

  return courses;
}

module.exports = { parseClasswork };
