
const input = $input.first().json;

// ======================================================
// 1. PARSE LLM OUTPUT
// ======================================================

let raw = input.text ?? input.output ?? input.response ?? input;

let plan;

if (typeof raw === "string") {
    try {
        plan = JSON.parse(
            raw.trim()
                .replace(/^```(?:json)?\s*/i, "")
                .replace(/\s*```$/, "")
        );
    } catch (error) {
        throw new Error("Invalid LLM JSON: " + error.message);
    }
} else {
    plan = raw;
}

// ======================================================
// 2. GET ORIGINAL INPUT DATA
// ======================================================

const prepared = $("Prepare LLM Input").first().json.agentPayload;

const candidates = prepared.candidateTopics;
const schedule = prepared.weeklySchedule;
const planningWeek = prepared.planningWeek;

if (!Array.isArray(candidates) || !Array.isArray(schedule)) {
    throw new Error("Original candidate topics or schedule missing.");
}

// ======================================================
// 3. VALIDATION HELPERS
// ======================================================

const errors = [];

function check(condition, message) {
    if (!condition) errors.push(message);
}

function validDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) return false;

    const date = new Date(`${value}T00:00:00.000Z`);

    return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function sameSet(a, b) {
    if (a.size !== b.size) return false;

    return [...a].every(id => b.has(id));
}

const tolerance = 0.001;

// ======================================================
// 4. VALIDATE TOP-LEVEL STRUCTURE
// ======================================================

check(
    plan && typeof plan === "object" && !Array.isArray(plan),
    "Output must be a JSON object."
);

if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    return [{
        json: {
            valid: false,
            errors,
            plan: null
        }
    }];
}

check(
    plan.week_starting === planningWeek.week_starting,
    "Incorrect week_starting."
);

check(
    plan.week_ending === planningWeek.week_ending,
    "Incorrect week_ending."
);

check(
    Array.isArray(plan.tasks),
    "Missing tasks array."
);

check(
    Array.isArray(plan.planning_notes),
    "planning_notes must be an array."
);

check(
    Array.isArray(plan.warnings),
    "warnings must be an array."
);

const modelWarnings = Array.isArray(plan.warnings)
    ? plan.warnings
    : [];

if (modelWarnings.length > 0) {
    errors.push(
        "LLM reported unresolved warnings: " +
        modelWarnings.join("; ")
    );
}

if (!Array.isArray(plan.tasks)) {
    return [{
        json: {
            valid: false,
            errors,
            plan
        }
    }];
}

// ======================================================
// 5. VALIDATE ORIGINAL CANDIDATE TOPICS
// ======================================================

const candidateIds = candidates.map(t => String(t.id));

const candidateSet = new Set(candidateIds);

check(
    candidateIds.length === candidateSet.size,
    "Duplicate IDs in original candidate list."
);

// ======================================================
// 6. BUILD DAILY SCHEDULE MAP
// ======================================================

const scheduleByDate = new Map();

for (const day of schedule) {

    if (!validDate(day.date)) {
        errors.push(`Invalid Blueprint date: ${day.date}`);
        continue;
    }

    if (scheduleByDate.has(day.date)) {
        errors.push(`Duplicate Blueprint date: ${day.date}`);
        continue;
    }

    const hours = Number(day.gateHours);

    if (!Number.isFinite(hours) || hours < 0) {
        errors.push(`Invalid GATE hours for ${day.day}.`);
        continue;
    }

    scheduleByDate.set(day.date, {
        day: day.day,
        hours
    });
}

check(
    scheduleByDate.size === 7,
    "Blueprint must contain seven unique dates."
);

// ======================================================
// 7. VALIDATE EACH TASK
// ======================================================

const studyTopicIds = new Set();
const testTopicIds = new Set();

const dailyHours = {};

let calculatedWeeklyHours = 0;

for (const task of plan.tasks) {

    const session = String(task.session || "").trim();

    const date = task.date;
    const hours = Number(task.hours);

    if (!session) {
        errors.push("Task has no session title.");
        continue;
    }

    const isStudy = /^Study\s*[–—-]/i.test(session);
    const isTest = /^Test\s*[–—-]/i.test(session);

    if (!isStudy && !isTest) {
        errors.push(`Invalid session prefix: ${session}`);
        continue;
    }

    if (!validDate(date)) {
        errors.push(`Invalid task date: ${date}`);
        continue;
    }

    if (!scheduleByDate.has(date)) {
        errors.push(`Task outside weekly schedule: ${session}`);
        continue;
    }

    const scheduledDay = scheduleByDate.get(date).day;

    // Weekday sessions must be Study.
    if (
        ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
            .includes(scheduledDay) && !isStudy
    ) {
        errors.push(`${scheduledDay} must contain Study sessions only.`);
    }

    // Weekend sessions must be Test.
    if (
        ["Saturday", "Sunday"].includes(scheduledDay) && !isTest
    ) {
        errors.push(`${scheduledDay} must contain Test sessions only.`);
    }

    if (!Number.isFinite(hours) || hours <= 0) {
        errors.push(`Invalid hours for ${session}`);
        continue;
    }

    if (
        typeof task.planned_work !== "string" ||
        !task.planned_work.trim()
    ) {
        errors.push(`Missing planned_work: ${session}`);
    }

    if (!Array.isArray(task.topic_ids) || task.topic_ids.length === 0) {
        errors.push(`Missing topic_ids: ${session}`);
        continue;
    }

    const idsInTask = task.topic_ids.map(String);

    if (new Set(idsInTask).size !== idsInTask.length) {
        errors.push(`Duplicate topic ID inside ${session}`);
    }

    for (const id of idsInTask) {

        if (!candidateSet.has(id)) {
            errors.push(
                `Unknown topic ID ${id} in ${session}`
            );
            continue;
        }

        if (isStudy) studyTopicIds.add(id);
        if (isTest) testTopicIds.add(id);
    }

    dailyHours[date] = (dailyHours[date] || 0) + hours;

    calculatedWeeklyHours += hours;
}

// ======================================================
// 8. VALIDATE DAILY HOURS
// ======================================================

for (const [date, day] of scheduleByDate) {

    const actual = dailyHours[date] || 0;

    if (Math.abs(actual - day.hours) > tolerance) {
        errors.push(
            `${day.day}: generated ${actual}h, expected ${day.hours}h.`
        );
    }
}

// ======================================================
// 9. VALIDATE WEEKLY HOURS
// ======================================================

const expectedWeeklyHours = Number(prepared.gateHoursTotal);

check(
    Math.abs(
        calculatedWeeklyHours - expectedWeeklyHours
    ) <= tolerance,
    `Weekly hours mismatch: generated ${calculatedWeeklyHours}, expected ${expectedWeeklyHours}.`
);

check(
    Math.abs(
        Number(plan.gate_hours_total) - expectedWeeklyHours
    ) <= tolerance,
    "LLM gate_hours_total does not match Blueprint."
);

// ======================================================
// 10. VALIDATE WEEKEND TEST SESSIONS
// ======================================================

for (const dayName of ["Saturday", "Sunday"]) {

    const day = schedule.find(d => d.day === dayName);

    if (!day || day.gateHours <= 0) continue;

    const testCount = plan.tasks.filter(task =>
        task.date === day.date &&
        /^Test\s*[–—-]/i.test(String(task.session || ""))
    ).length;

    if (testCount === 0) {
        errors.push(
            `${dayName} must contain at least one Test session.`
        );
    }
}

// ======================================================
// 11. VALIDATE TOPIC COVERAGE
// ======================================================

// Study and Test topic sets must match.
check(
    sameSet(studyTopicIds, testTopicIds),
    "Study and Test topic coverage do not match."
);

// At least one topic must be selected.
check(
    studyTopicIds.size > 0,
    "No topics selected for the weekly plan."
);

// Every planned topic must be an original candidate.
const selectedIds = new Set(studyTopicIds);

// Deferred candidates are those never selected.
const deferredIds = candidates
    .filter(t => !selectedIds.has(String(t.id)))
    .map(t => String(t.id));

// ======================================================
// 12. BUILD SUMMARY
// ======================================================

const summary = {
    candidateTopics: candidates.length,

    plannedTopics: selectedIds.size,

    testedTopics: testTopicIds.size,

    deferredTopics: deferredIds.length,

    studyTopicCoverage: selectedIds.size,

    testTopicCoverage: testTopicIds.size,

    dailyHours: Object.fromEntries(
        [...scheduleByDate.entries()].map(([date, day]) => [
            day.day,
            {
                expected: day.hours,
                actual: dailyHours[date] || 0
            }
        ])
    ),

    weeklyHours: calculatedWeeklyHours,

    expectedWeeklyHours
};

// ======================================================
// 13. FINAL OUTPUT
// ======================================================

return [{
    json: {
        valid: errors.length === 0,

        errors,

        summary,

        selectedTopicIds: [...selectedIds],

        deferredTopicIds: deferredIds,

        plan,

        warnings: modelWarnings
    }
}];
