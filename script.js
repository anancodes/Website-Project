console.log("Gradeway loaded");


function calculateGPA() {

    let totalPoints = 0;
    let classCount = 0;

    classes.forEach(course => {

        const average =
            calculateAverage(course);

        if (average === null) {
            return;
        }

        let points = 0;

        if (course.type === "academic") {

            if (average >= 90) points = 4;
            else if (average >= 80) points = 3;
            else if (average >= 70) points = 2;
            else points = 0;

        }

        else {

            if (average >= 90) points = 5;
            else if (average >= 80) points = 4;
            else if (average >= 70) points = 3;
            else points = 0;

        }

        totalPoints += points;
        classCount++;

    });

    const gpa =
        classCount === 0
            ? 0
            : totalPoints / classCount;

    document.getElementById("result").innerText =
        `Current GPA: ${gpa.toFixed(2)}`;

}

const classes =
    JSON.parse(localStorage.getItem("classes")) || [];

function createClass() {

    const className =
        document.getElementById("className").value.trim();

    const classType =
        document.getElementById("classType").value;

    if (className === "") {
        alert("Please enter a class name");
        return;
    }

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

    classes.push(newClass);

    localStorage.setItem(
        "classes",
        JSON.stringify(classes)
    );

    displayClasses();
    calculateGPA();

    document.getElementById("className").value = "";
    toggleClassForm();
}

function getCategoryAverage(course, category) {

    const filteredAssignments =
        course.assignments.filter(
            assignment => assignment.category === category
        );

    if (filteredAssignments.length === 0) {
        return null;
    }

    let total = 0;

    filteredAssignments.forEach(assignment => {

        total += assignment.grade;

    });

    return total / filteredAssignments.length;

}

function toggleClassForm() {

    const form =
        document.getElementById("classForm");

    form.classList.toggle("show");

}

function calculateAverage(course) {

    const majorAverage =
        getCategoryAverage(course, "major");

    const minorAverage =
        getCategoryAverage(course, "minor");

    const otherAverage =
        getCategoryAverage(course, "other");

    let weightedTotal = 0;
    let weightSum = 0;

    if (majorAverage !== null) {

        weightedTotal +=
            majorAverage * course.weights.major;

        weightSum +=
            course.weights.major;

    }

    if (minorAverage !== null) {

        weightedTotal +=
            minorAverage * course.weights.minor;

        weightSum +=
            course.weights.minor;

    }

    if (otherAverage !== null) {

        weightedTotal +=
            otherAverage * course.weights.other;

        weightSum +=
            course.weights.other;

    }

    if (weightSum === 0) {

        return null;

    }

    return weightedTotal / weightSum

}

function displayClasses() {
    const grid = document.getElementById("gradesGrid");

    if (!grid) {
        return;
    }

    grid.innerHTML = "";

    classes.forEach((course, index) => {
        const card = document.createElement("div");

        card.className = "grade-card";

        const average = calculateAverage(course);
        
        let gradeClass = "";

        if (average !== null) {

            if (average >= 90) {
                gradeClass = "grade-a";
            }

            else if (average >= 80) {
                gradeClass = "grade-b";
            }

            else if (average >= 70) {
                gradeClass = "grade-c";
            }

            else {
                gradeClass = "grade-f";
            }
        }

        card.innerHTML = `
            <div class="class-header"
                 onclick="toggleClass(${index})">

                <div class="class-info">
                    <h3>${course.name}</h3>
                    <p>${course.type.toUpperCase()}</p>
                </div>

                <div class="class-summary ${gradeClass}">
                    <span class="grade-value ${gradeClass}" >
                    ${
                        average === null
                        ? "N/A"
                        : `${average.toFixed(2)}%`
                    }
                    </span>

                    <span class="expand-icon">
                        ▼
                    </span>
                </div>

            </div>

            <div
                class="class-content"
                id="class-content-${index}"
            >

                <div class="section-title">
                    <h4>Assignments</h4>
                </div>

                <div
                    class="assignments-list"
                    id="assignments-${index}"
                >
                </div>

                <div class="add-assignment">

                    <input
                        type="text"
                        placeholder="Assignment Name"
                        id="name-${index}"
                    >

                    <input
                        type="number"
                        placeholder="Grade"
                        id="grade-${index}"
                    >

                    <select id="category-${index}">
                        <option value="major">Major</option>
                        <option value="minor">Minor</option>
                        <option value="other">Other</option>
                    </select>

                    <button onclick="addAssignment(${index})">
                        + Add Grade
                    </button>

                </div>

                <div class="weights-section">

                    <h4>Grade Weights</h4>

                    <div class="weights">

                        <div>
                            <label>Major</label>
                            <input
                                type="number"
                                id="major-${index}"
                                value="${course.weights.major}"
                            >
                        </div>

                        <div>
                            <label>Minor</label>
                            <input
                                type="number"
                                id="minor-${index}"
                                value="${course.weights.minor}"
                            >
                        </div>

                        <div>
                            <label>Other</label>
                            <input
                                type="number"
                                id="other-${index}"
                                value="${course.weights.other}"
                            >
                        </div>

                    </div>

                    <button
                        class="save-weights-button"
                        onclick="saveWeights(${index})"
                    >
                        Save Weights
                    </button>

                </div>

            </div>
        `;

        grid.appendChild(card);

        const assignmentDiv =
            card.querySelector(`#assignments-${index}`);

        course.assignments.forEach(
            (assignment, assignmentIndex) => {

                const assignmentDivItem =
                    document.createElement("div");

                assignmentDivItem.className =
                    "assignment";

                assignmentDivItem.innerHTML = `
                    <span>
                        ${assignment.name} -
                        ${assignment.grade}% -
                        ${assignment.category}
                    </span>

                    <button
                        onclick="editAssignment(
                            ${index},
                            ${assignmentIndex}
                        )"
                    >
                        Edit
                    </button>

                    <button
                        onclick="deleteAssignment(
                            ${index},
                            ${assignmentIndex}
                        )"
                    >
                        Delete
                    </button>
                `;

                assignmentDiv.appendChild(
                    assignmentDivItem
                );
            }
        );
    });
}
function toggleClass(index) {

    const content =
        document.getElementById(
            `class-content-${index}`
        );

    content.classList.toggle("expanded");

}
function addAssignment(index) {

    const name =
        document.getElementById(`name-${index}`).value;

    const grade =
        Number(
            document.getElementById(`grade-${index}`).value
        );

    const category =
        document.getElementById(`category-${index}`).value;

    if (name === "") {
        alert("Enter an assignment name");
        return;
    }

    if (grade < 0 || grade > 100 || isNaN(grade)) {
        alert("Enter a valid grade");
        return;
    }

    classes[index].assignments.push({
        name: name,
        grade: grade,
        category: category
    });

    localStorage.setItem(
        "classes",
        JSON.stringify(classes)
    );

    displayClasses();
    calculateGPA();
}

function deleteAssignment(classIndex, assignmentIndex) {

    const confirmed =
        confirm("Delete this assignment?");

    if (!confirmed) {
        return;
    }

    classes[classIndex].assignments.splice(
        assignmentIndex,
        1
    );

    localStorage.setItem(
        "classes",
        JSON.stringify(classes)
    );

    displayClasses();
}

function editAssignment(classIndex, assignmentIndex) {

    const assignment =
        classes[classIndex].assignments[assignmentIndex];

    const newName =
        prompt("Assignment name:", assignment.name);

    if (newName === null) {
        return;
    }

    const newGrade =
        Number(
            prompt("Grade:", assignment.grade)
        );

    if (
        isNaN(newGrade) ||
        newGrade < 0 ||
        newGrade > 100
    ) {
        alert("Enter a valid grade.");
        return;
    }

    const newCategory =
        prompt(
            "Category (major, minor, other):",
            assignment.category
        );

    if (
        newCategory !== "major" &&
        newCategory !== "minor" &&
        newCategory !== "other"
    ) {
        alert("Invalid category.");
        return;
    }

    assignment.name = newName.trim();
    assignment.grade = newGrade;
    assignment.category = newCategory;

    localStorage.setItem(
        "classes",
        JSON.stringify(classes)
    );

    displayClasses();
}

function saveWeights(index) {

    const major =
        Number(document.getElementById(`major-${index}`).value);

    const minor =
        Number(document.getElementById(`minor-${index}`).value);

    const other =
        Number(document.getElementById(`other-${index}`).value);

    if (
        isNaN(major) ||
        isNaN(minor) ||
        isNaN(other)
    ) {
        alert("Enter valid weights.");
        return;
    }

    if (
        major < 0 ||
        minor < 0 ||
        other < 0
    ) {
        alert("Weights cannot be negative.");
        return;
    }

    if (major + minor + other !== 100) {
        alert("Weights must add up to 100.");
        return;
    }

    classes[index].weights.major = major;
    classes[index].weights.minor = minor;
    classes[index].weights.other = other;

    localStorage.setItem(
        "classes",
        JSON.stringify(classes)
    );

    displayClasses();
    calculateGPA();
}

displayClasses();
calculateGPA();