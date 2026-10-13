console.log("Gradeway loaded");

// =============================================
// PERFORMANCE OPTIMIZATION: Debouncing & Caching
// =============================================

let classesCache = null;
let gpaCacheTime = 0;
let gpaCacheData = null;
const CACHE_DURATION = 1000; // 1 second

// Load classes from localStorage with error handling
function loadClasses() {
    if (classesCache === null) {
        try {
            classesCache = JSON.parse(localStorage.getItem("classes")) || [];
        } catch (e) {
            console.error("Error loading classes from localStorage:", e);
            classesCache = [];
        }
    }
    return classesCache;
}

// Save classes to localStorage with error handling
function saveClasses() {
    try {
        localStorage.setItem("classes", JSON.stringify(classesCache));
        gpaCacheTime = 0; // Invalidate GPA cache
    } catch (e) {
        console.error("Error saving classes to localStorage:", e);
        alert("Failed to save. Please check your storage.");
    }
}

// =============================================
// GPA CALCULATION (Optimized)
// =============================================

// Katy ISD's official grade-point brackets by course type. Each type
// maxes out at 90+, drops by 1 per bracket, and floors at 0 below 70.
const GPA_SCALE = {
    academic: 4,
    dual: 4.5,
    kap: 5
};

function averageToPoints(average, type) {
    const max = GPA_SCALE[type] ?? GPA_SCALE.academic;
    if (average >= 90) return max;
    if (average >= 80) return max - 1;
    if (average >= 70) return max - 2;
    return 0;
}

function getCategoryAverage(course, category) {
    const filteredAssignments = course.assignments.filter(
        assignment => assignment.category === category
    );

    if (filteredAssignments.length === 0) {
        return null;
    }

    const total = filteredAssignments.reduce((sum, a) => sum + a.grade, 0);
    return total / filteredAssignments.length;
}

function calculateAverage(course) {
    const majorAverage = getCategoryAverage(course, "major");
    const minorAverage = getCategoryAverage(course, "minor");
    const otherAverage = getCategoryAverage(course, "other");

    let weightedTotal = 0;
    let weightSum = 0;

    if (majorAverage !== null) {
        weightedTotal += majorAverage * course.weights.major;
        weightSum += course.weights.major;
    }

    if (minorAverage !== null) {
        weightedTotal += minorAverage * course.weights.minor;
        weightSum += course.weights.minor;
    }

    if (otherAverage !== null) {
        weightedTotal += otherAverage * course.weights.other;
        weightSum += course.weights.other;
    }

    return weightSum === 0 ? null : weightedTotal / weightSum;
}

function calculateGPA() {
    const classes = loadClasses();
    const now = Date.now();

    // Return cached GPA if still valid
    if (gpaCacheTime && now - gpaCacheTime < CACHE_DURATION) {
        return gpaCacheData;
    }

    let totalPoints = 0;
    let classCount = 0;

    classes.forEach(course => {
        const average = calculateAverage(course);

        if (average === null) return;

        const points = averageToPoints(average, course.type);

        totalPoints += points;
        classCount++;
    });

    const gpa = classCount === 0 ? 0 : totalPoints / classCount;

    // Cache the result
    gpaCacheData = gpa;
    gpaCacheTime = now;

    // Update GPA display if element exists
    const resultElement = document.getElementById("result");
    if (resultElement) {
        resultElement.innerText = `Current GPA: ${gpa.toFixed(2)}`;
    }

    return gpa;
}

// =============================================
// CLASS MANAGEMENT
// =============================================

function createClass() {
    const className = document.getElementById("className").value.trim();
    const classType = document.getElementById("classType").value;

    if (className === "") {
        alert("Please enter a class name");
        return;
    }

    classesCache = loadClasses();
    const newClass = {
        name: className,
        type: classType,
        weights: {
            major: 60,
            minor: 30,
            other: 10
        },
        assignments: []
    };

    classesCache.push(newClass);
    saveClasses();

    displayClasses();
    calculateGPA();

    document.getElementById("className").value = "";
    toggleClassForm();
}

// Syncs classes from HAC via the backend's /api/sync endpoint. Any
// class the response includes has a sectionKey (HAC's unique course
// ID) — those replace matching local classes (or get added if new).
// Classes without a sectionKey (added manually in the UI) are never
// touched by a sync.
//
// The backend caches sessions server-side, so most calls need no
// credentials at all. If it responds with auth_required (no cached
// session, or the cached one expired), we show a login form and
// retry with what the user enters there.
async function syncFromHAC(credentials) {
    const button = document.getElementById("syncButton");
    const originalText = button ? button.textContent : "";
    if (button) {
        button.textContent = "Syncing...";
        button.disabled = true;
    }

    try {
        const response = await fetch("/api/sync", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(credentials || {})
        });

        if (response.status === 401) {
            openHacLoginForm();
            return;
        }

        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.message || `Server responded with ${response.status}`);
        }

        const hacClasses = await response.json();

        classesCache = loadClasses();
        const manualClasses = classesCache.filter(c => !c.sectionKey);
        classesCache = [...hacClasses, ...manualClasses];

        saveClasses();
        displayClasses();
        calculateGPA();
        closeHacLoginForm();
    } catch (e) {
        console.error("Sync failed:", e);
        alert(e.message || "Couldn't sync with HAC. Check your connection and try again.");
    } finally {
        if (button) {
            button.textContent = originalText;
            button.disabled = false;
        }
    }
}

function openHacLoginForm() {
    const form = document.getElementById("hacLoginForm");
    if (form) form.classList.add("show");
}

function closeHacLoginForm() {
    const form = document.getElementById("hacLoginForm");
    if (form) form.classList.remove("show");
}

function submitHacLogin() {
    const username = document.getElementById("hacUsername").value.trim();
    const password = document.getElementById("hacPassword").value;

    if (!username || !password) {
        alert("Enter your HAC username and password.");
        return;
    }

    syncFromHAC({ username, password });
}

function deleteClass(index) {
    if (!confirm("Delete this class? This will remove all its assignments too.")) {
        return;
    }

    classesCache = loadClasses();
    classesCache.splice(index, 1);
    saveClasses();

    displayClasses();
    calculateGPA();
}

function toggleClassForm() {
    const form = document.getElementById("classForm");
    if (form) {
        form.classList.toggle("show");
    }
}

// =============================================
// ASSIGNMENT MANAGEMENT
// =============================================

function addAssignment(index) {
    const name = document.getElementById(`name-${index}`).value.trim();
    const grade = Number(document.getElementById(`grade-${index}`).value);
    const category = document.getElementById(`category-${index}`).value;

    if (name === "") {
        alert("Enter an assignment name");
        return;
    }

    if (grade < 0 || grade > 100 || isNaN(grade)) {
        alert("Enter a valid grade (0-100)");
        return;
    }

    classesCache = loadClasses();
    classesCache[index].assignments.push({
        name: name,
        grade: grade,
        category: category
    });

    saveClasses();

    // Clear inputs
    document.getElementById(`name-${index}`).value = "";
    document.getElementById(`grade-${index}`).value = "";
    document.getElementById(`category-${index}`).value = "major";

    displayClasses();
    calculateGPA();
}

function deleteAssignment(classIndex, assignmentIndex) {
    if (!confirm("Delete this assignment?")) {
        return;
    }

    classesCache = loadClasses();
    classesCache[classIndex].assignments.splice(assignmentIndex, 1);
    saveClasses();

    displayClasses();
    calculateGPA();
}

function editAssignment(classIndex, assignmentIndex) {
    classesCache = loadClasses();
    const assignment = classesCache[classIndex].assignments[assignmentIndex];

    const newName = prompt("Assignment name:", assignment.name);
    if (newName === null) return;

    const newGrade = Number(prompt("Grade (0-100):", assignment.grade));
    if (isNaN(newGrade) || newGrade < 0 || newGrade > 100) {
        alert("Enter a valid grade.");
        return;
    }

    const newCategory = prompt(
        "Category (major/minor/other):",
        assignment.category
    );

    if (["major", "minor", "other"].indexOf(newCategory) === -1) {
        alert("Invalid category.");
        return;
    }

    assignment.name = newName.trim();
    assignment.grade = newGrade;
    assignment.category = newCategory;

    saveClasses();
    displayClasses();
    calculateGPA();
}

// =============================================
// WEIGHTS MANAGEMENT
// =============================================

function saveWeights(index) {
    const major = Number(document.getElementById(`major-${index}`).value);
    const minor = Number(document.getElementById(`minor-${index}`).value);
    const other = Number(document.getElementById(`other-${index}`).value);

    if (isNaN(major) || isNaN(minor) || isNaN(other)) {
        alert("Enter valid weights.");
        return;
    }

    if (major < 0 || minor < 0 || other < 0) {
        alert("Weights cannot be negative.");
        return;
    }

    if (major + minor + other !== 100) {
        alert("Weights must add up to 100.");
        return;
    }

    classesCache = loadClasses();
    classesCache[index].weights.major = major;
    classesCache[index].weights.minor = minor;
    classesCache[index].weights.other = other;

    saveClasses();
    displayClasses();
    calculateGPA();
}

// =============================================
// UI RENDERING (Optimized)
// =============================================

function getGradeClass(average) {
    if (average === null) return "";
    if (average >= 90) return "grade-a";
    if (average >= 80) return "grade-b";
    if (average >= 70) return "grade-c";
    return "grade-f";
}

function displayClasses() {
    const grid = document.getElementById("gradesGrid");
    if (!grid) return;

    classesCache = loadClasses();
    grid.innerHTML = "";

    classesCache.forEach((course, index) => {
        const average = calculateAverage(course);
        const gradeClass = getGradeClass(average);

        // Create card
        const card = document.createElement("div");
        card.className = "grade-card";

        // Create header
        const header = document.createElement("div");
        header.className = "class-header";
        header.onclick = () => toggleClass(index);

        // Class info
        const info = document.createElement("div");
        info.className = "class-info";
        info.innerHTML = `
            <h3>${escapeHtml(course.name)}</h3>
            <p>${course.type.toUpperCase()}</p>
        `;

        // Grade summary
        const summary = document.createElement("div");
        summary.className = `class-summary ${gradeClass}`;
        summary.innerHTML = `
            <span class="grade-value ${gradeClass}" title="${average === null ? "No grades yet" : `${average.toFixed(2)}%`}">
                ${average === null ? "N/A" : `${Math.round(average)}%`}
            </span>
            <span class="expand-icon">▼</span>
        `;

        header.appendChild(info);
        header.appendChild(summary);

        // Create content (expanded section)
        const content = document.createElement("div");
        content.className = "class-content";
        content.id = `class-content-${index}`;

        // Assignments section
        const assignmentsSection = document.createElement("div");
        assignmentsSection.className = "section-title";
        assignmentsSection.innerHTML = "<h4>Assignments</h4>";

        const assignmentsList = document.createElement("div");
        assignmentsList.className = "assignments-list";
        assignmentsList.id = `assignments-${index}`;

        // Render assignments
        course.assignments.forEach((assignment, assignmentIndex) => {
            const assignmentEl = document.createElement("div");
            assignmentEl.className = "assignment";

            const info = document.createElement("div");
            info.className = "assignment-info";
            info.innerHTML = `
                <span class="assignment-name">${escapeHtml(assignment.name)}</span>
                <span class="assignment-category">${escapeHtml(assignment.category)}</span>
            `;

            const gradeClass = getGradeClass(assignment.grade);
            const gradeEl = document.createElement("span");
            gradeEl.className = `assignment-grade ${gradeClass}`;
            gradeEl.textContent = `${assignment.grade}%`;

            const actionsDiv = document.createElement("div");
            actionsDiv.className = "assignment-actions";

            const editBtn = document.createElement("button");
            editBtn.textContent = "Edit";
            editBtn.onclick = () => editAssignment(index, assignmentIndex);

            const deleteBtn = document.createElement("button");
            deleteBtn.textContent = "Delete";
            deleteBtn.onclick = () => deleteAssignment(index, assignmentIndex);

            actionsDiv.appendChild(editBtn);
            actionsDiv.appendChild(deleteBtn);

            assignmentEl.appendChild(info);
            assignmentEl.appendChild(gradeEl);
            assignmentEl.appendChild(actionsDiv);
            assignmentsList.appendChild(assignmentEl);
        });

        assignmentsSection.appendChild(assignmentsList);

        // Add assignment form
        const addAssignmentSection = document.createElement("div");
        addAssignmentSection.className = "add-assignment";
        addAssignmentSection.innerHTML = `
            <input
                type="text"
                placeholder="Assignment Name"
                id="name-${index}"
            >
            <input
                type="number"
                placeholder="Grade"
                id="grade-${index}"
                min="0"
                max="100"
            >
            <select id="category-${index}">
                <option value="major">Major</option>
                <option value="minor">Minor</option>
                <option value="other">Other</option>
            </select>
            <button onclick="addAssignment(${index})">+ Add Grade</button>
        `;

        // Weights section
        const weightsSection = document.createElement("div");
        weightsSection.className = "weights-section";
        weightsSection.innerHTML = `
            <h4>Grade Weights</h4>
            <div class="weights">
                <div>
                    <label>Major</label>
                    <input
                        type="number"
                        id="major-${index}"
                        value="${course.weights.major}"
                        min="0"
                        max="100"
                    >
                </div>
                <div>
                    <label>Minor</label>
                    <input
                        type="number"
                        id="minor-${index}"
                        value="${course.weights.minor}"
                        min="0"
                        max="100"
                    >
                </div>
                <div>
                    <label>Other</label>
                    <input
                        type="number"
                        id="other-${index}"
                        value="${course.weights.other}"
                        min="0"
                        max="100"
                    >
                </div>
            </div>
            <button class="save-weights-button" onclick="saveWeights(${index})">
                Save Weights
            </button>
            <button class="delete-class-button" onclick="deleteClass(${index})">
                Delete Class
            </button>
        `;

        content.appendChild(assignmentsSection);
        content.appendChild(addAssignmentSection);
        content.appendChild(weightsSection);

        card.appendChild(header);
        card.appendChild(content);
        grid.appendChild(card);
    });
}

function toggleClass(index) {
    const content = document.getElementById(`class-content-${index}`);
    const card = content.closest(".grade-card");

    if (content) {
        content.classList.toggle("expanded");
        card.classList.toggle("expanded");
    }
}

// =============================================
// UTILITY FUNCTIONS
// =============================================

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

// =============================================
// SCHEDULE PAGE
// =============================================

function loadSchedule() {
    try {
        return JSON.parse(localStorage.getItem("schedule")) || [];
    } catch (e) {
        console.error("Error loading schedule from localStorage:", e);
        return [];
    }
}

function saveSchedule(schedule) {
    try {
        localStorage.setItem("schedule", JSON.stringify(schedule));
    } catch (e) {
        console.error("Error saving schedule to localStorage:", e);
        alert("Failed to save schedule. Please check your storage.");
    }
}

async function syncSchedule(credentials) {
    const button = document.getElementById("syncScheduleButton");
    const originalText = button ? button.textContent : "";
    if (button) {
        button.textContent = "Syncing...";
        button.disabled = true;
    }

    try {
        const response = await fetch("/api/sync-schedule", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(credentials || {})
        });

        if (response.status === 401) {
            openScheduleLoginForm("schedule");
            return;
        }

        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.message || `Server responded with ${response.status}`);
        }

        const schedule = await response.json();
        saveSchedule(schedule);
        displaySchedule();
        closeScheduleLoginForm();
    } catch (e) {
        console.error("Schedule sync failed:", e);
        alert(e.message || "Couldn't sync your schedule. Check your connection and try again.");
    } finally {
        if (button) {
            button.textContent = originalText;
            button.disabled = false;
        }
    }
}

// Which sync (schedule vs attendance) triggered the shared login form,
// so submitting it retries the right one.
let pendingSyncAction = "schedule";

function openScheduleLoginForm(action) {
    pendingSyncAction = action || "schedule";
    const form = document.getElementById("scheduleLoginForm");
    if (form) form.classList.add("show");
}

function closeScheduleLoginForm() {
    const form = document.getElementById("scheduleLoginForm");
    if (form) form.classList.remove("show");
}

function submitScheduleLogin() {
    const username = document.getElementById("scheduleHacUsername").value.trim();
    const password = document.getElementById("scheduleHacPassword").value;

    if (!username || !password) {
        alert("Enter your HAC username and password.");
        return;
    }

    if (pendingSyncAction === "attendance") {
        syncAttendance({ username, password });
    } else {
        syncSchedule({ username, password });
    }
}

// =============================================
// ATTENDANCE
// =============================================

function loadAttendance() {
    try {
        return JSON.parse(localStorage.getItem("attendance")) || [];
    } catch (e) {
        console.error("Error loading attendance from localStorage:", e);
        return [];
    }
}

function saveAttendance(flaggedDays) {
    try {
        localStorage.setItem("attendance", JSON.stringify(flaggedDays));
    } catch (e) {
        console.error("Error saving attendance to localStorage:", e);
        alert("Failed to save attendance. Please check your storage.");
    }
}

async function syncAttendance(credentials) {
    const button = document.getElementById("syncAttendanceButton");
    const originalText = button ? button.textContent : "";
    if (button) {
        button.textContent = "Syncing...";
        button.disabled = true;
    }

    try {
        const response = await fetch("/api/sync-attendance", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(credentials || {})
        });

        if (response.status === 401) {
            openScheduleLoginForm("attendance");
            return;
        }

        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            throw new Error(body.message || `Server responded with ${response.status}`);
        }

        const flaggedDays = await response.json();
        saveAttendance(flaggedDays);
        displayAttendance();
        closeScheduleLoginForm();
    } catch (e) {
        console.error("Attendance sync failed:", e);
        alert(e.message || "Couldn't sync attendance. Check your connection and try again.");
    } finally {
        if (button) {
            button.textContent = originalText;
            button.disabled = false;
        }
    }
}

function toggleAttendanceDetails() {
    const list = document.getElementById("attendanceDetailsList");
    const icon = document.getElementById("attendanceExpandIcon");
    if (!list) return;
    const isOpen = list.style.display === "block";
    list.style.display = isOpen ? "none" : "block";
    if (icon) icon.classList.toggle("expanded", !isOpen);
}

function displayAttendance() {
    const card = document.getElementById("attendanceSummaryCard");
    const countEl = document.getElementById("attendanceSummaryCount");
    const list = document.getElementById("attendanceDetailsList");
    if (!card || !countEl || !list) return;

    const flaggedDays = loadAttendance();

    if (flaggedDays.length === 0) {
        card.style.display = "none";
        return;
    }
    card.style.display = "block";

    countEl.textContent = `${flaggedDays.length} Attendance Code${flaggedDays.length === 1 ? "" : "s"} Found`;

    list.innerHTML = flaggedDays.map(d => `
        <div class="attendance-item">
            <div class="attendance-item-info">
                <span class="attendance-item-date">${escapeHtml(d.monthLabel)} — Day ${escapeHtml(String(d.day))}</span>
                <span class="attendance-item-period">Period ${escapeHtml(d.period)}</span>
            </div>
            <span class="attendance-item-desc">${escapeHtml(d.description)}</span>
        </div>
    `).join("");
}

// Groups schedule rows by their marking-period block (e.g. "M1, M2,
// M3" vs "M4, M5, M6") and renders each group as its own table. We
// don't guess which block is "currently active" — see the note from
// when this was built.
function displaySchedule() {
    const container = document.getElementById("scheduleGroups");
    const emptyState = document.getElementById("scheduleEmptyState");
    if (!container || !emptyState) return;

    const schedule = loadSchedule();
    container.innerHTML = "";

    if (schedule.length === 0) {
        emptyState.style.display = "block";
        return;
    }
    emptyState.style.display = "none";

    const groups = new Map();
    schedule.forEach((row) => {
        const key = row.markingPeriods || "Schedule";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    });

    // Order groups by the earliest marking-period number they contain
    // (e.g. "M1, M2, M3" before "M4, M5, M6"), then label them
    // sequentially as semesters rather than showing the raw codes.
    const sortedKeys = [...groups.keys()].sort((a, b) => {
        const numA = parseInt((a.match(/\d+/) || ["0"])[0], 10);
        const numB = parseInt((b.match(/\d+/) || ["0"])[0], 10);
        return numA - numB;
    });

    sortedKeys.forEach((markingPeriods, i) => {
        const rows = groups.get(markingPeriods);
        const groupEl = document.createElement("div");
        groupEl.className = "schedule-group";

        const title = document.createElement("h3");
        title.className = "schedule-group-title";
        title.innerHTML = `Semester ${i + 1} <span class="schedule-group-subtitle">(${escapeHtml(markingPeriods)})</span>`;
        groupEl.appendChild(title);

        const wrap = document.createElement("div");
        wrap.className = "schedule-table-wrap";

        const table = document.createElement("table");
        table.className = "schedule-table";
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Period</th>
                    <th>Course</th>
                    <th>Teacher</th>
                    <th>Room</th>
                    <th>Days</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(row => `
                    <tr>
                        <td class="schedule-period">${escapeHtml(row.period)}</td>
                        <td class="schedule-course">${escapeHtml(row.courseName)}</td>
                        <td>${escapeHtml(row.teacher)}</td>
                        <td>${escapeHtml(row.room)}</td>
                        <td>${escapeHtml(row.days)}</td>
                    </tr>
                `).join("")}
            </tbody>
        `;

        wrap.appendChild(table);
        groupEl.appendChild(wrap);
        container.appendChild(groupEl);
    });
}

// =============================================
// INITIALIZATION
// =============================================

// Handles the landing page's "Sync with HAC" / "Add Classes Manually"
// buttons, which link here with ?action=sync or ?action=add so the
// first click already does something instead of dropping the user on
// an empty page.
function handleLandingAction() {
    const params = new URLSearchParams(window.location.search);
    const action = params.get("action");
    if (!action) return;

    if (action === "sync" && typeof syncFromHAC === "function") {
        syncFromHAC();
    } else if (action === "add" && typeof toggleClassForm === "function") {
        toggleClassForm();
    }

    // Clean the URL so refreshing doesn't repeat the action
    params.delete("action");
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params}` : "");
    window.history.replaceState({}, "", cleanUrl);
}

// Load and display classes on page load
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
        displayClasses();
        calculateGPA();
        displaySchedule();
        displayAttendance();
        handleLandingAction();
    });
} else {
    displayClasses();
    calculateGPA();
    displaySchedule();
    displayAttendance();
    handleLandingAction();
}