
const records = $input.all().map(item => item.json);

// ======================================================
// 1. DATE CONTEXT
// ======================================================

const dateContext = $("Calculate Week Dates").first().json;

const context = {
    timezone: dateContext.timezone,
    currentDate: dateContext.current_date,
    completedWeek: dateContext.completed_week,
    planningWeek: dateContext.planning_week
};

if (!context.completedWeek || !context.planningWeek) {
    throw new Error("Missing weekly date context.");
}

// ======================================================
// 2. HELPER FUNCTIONS
// ======================================================

function getDate(value) {
    if (!value) return null;

    if (typeof value === "string") {
        return value.slice(0, 10);
    }

    if (typeof value === "object") {
        const date = value.start || value.date?.start;
        return date ? String(date).slice(0, 10) : null;
    }

    return null;
}

function getNumber(value, fallback = null) {
    if (value === null || value === undefined || value === "") {
        return fallback;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : fallback;
}

function getBoolean(value) {
    return value === true || value === 1 || value === "true";
}

function getText(value) {
    if (value === null || value === undefined) return null;

    if (typeof value === "string" || typeof value === "number") {
        return String(value);
    }

    if (typeof value === "object") {
        return value.name || value.title || value.plain_text || null;
    }

    return null;
}

// Handles Notion relation output as arrays of IDs,
// objects containing IDs, or indexed relation objects.
function getRelationIds(value) {
    const ids = [];

    function collect(item) {
        if (!item) return;

        if (typeof item === "string") {
            const id = item.includes(":")
                ? item.split(":").pop()
                : item;

            if (id) ids.push(id);
            return;
        }

        if (Array.isArray(item)) {
            item.forEach(collect);
            return;
        }

        if (typeof item === "object") {
            if (item.id) {
                ids.push(String(item.id));
            } else if (item.pageId) {
                ids.push(String(item.pageId));
            } else {
                Object.values(item).forEach(collect);
            }
        }
    }

    collect(value);

    return [...new Set(ids)];
}

function isWithinWeek(date, week) {
    return date !== null &&
        date >= week.week_starting &&
        date <= week.week_ending;
}

// ======================================================
// 3. CLASSIFY THE FOUR DATABASES
// ======================================================

const raw = {
    logs: [],
    topics: [],
    blueprint: [],
    weekPlan: []
};

for (const record of records) {

    if (Object.hasOwn(record, "property_status")) {
        raw.topics.push(record);
    }

    else if (Object.hasOwn(record, "property_gate_h")) {
        raw.blueprint.push(record);
    }

    else if (
        Object.hasOwn(record, "property_parent_item") ||
        Object.hasOwn(record, "property_sub_item") ||
        Object.hasOwn(record, "property_session")
    ) {
        raw.weekPlan.push(record);
    }

    else if (
        Object.hasOwn(record, "property_task_key") ||
        Object.hasOwn(record, "property_task")
    ) {
        raw.logs.push(record);
    }

    else {
        throw new Error(
            "Unknown Notion record: " + String(record.name || record.id)
        );
    }
}

// ======================================================
// 4. NORMALIZE SYLLABUS TRACKER
// ======================================================

const topics = raw.topics.map(record => ({
    id: String(record.id),
    name: record.name || record.property_topic || "",

    section: getText(record.property_section),

    status: getText(record.property_status) || "To assess",

    lastReviewed: getDate(record.property_last_reviewed),

    targetDate: getDate(record.property_target_date)
}));

const topicIds = new Set(topics.map(topic => topic.id));

if (topics.length === 0) {
    throw new Error("No syllabus topics received.");
}

if (topicIds.size !== topics.length) {
    throw new Error("Duplicate syllabus topic IDs detected.");
}

// ======================================================
// 5. NORMALIZE WEEK BLUEPRINT
// ======================================================

const blueprint = raw.blueprint.map(record => ({
    id: String(record.id),

    day: getText(record.property_day) || record.name,

    dayOrder: getNumber(record.property_day_order),

    gateHours: getNumber(record.property_gate_h, 0),

    collegeHours: getNumber(record.property_college_h, 0),

    researchHours: getNumber(record.property_research_h, 0)
}));

blueprint.sort((a, b) => a.dayOrder - b.dayOrder);

const expectedDays = [
    "Monday", "Tuesday", "Wednesday",
    "Thursday", "Friday", "Saturday", "Sunday"
];

if (blueprint.length !== 7) {
    throw new Error(
        `Expected 7 blueprint days, received ${blueprint.length}.`
    );
}

for (let i = 0; i < 7; i++) {
    const day = blueprint[i];

    if (day.day !== expectedDays[i] || day.dayOrder !== i + 1) {
        throw new Error(
            `Invalid Week Blueprint record at position ${i + 1}.`
        );
    }

    for (const field of [
        "gateHours", "collegeHours", "researchHours"
    ]) {
        if (!Number.isFinite(day[field]) || day[field] < 0) {
            throw new Error(`Invalid ${field} for ${day.day}.`);
        }
    }
}

// ======================================================
// 6. NORMALIZE WEEK PLAN RECORDS
// ======================================================

const weekPlan = raw.weekPlan.map(record => {

    const parentIds = getRelationIds(
        record.property_parent_item
    );

    const childIds = getRelationIds(
        record.property_sub_item
    );

    const topicRelationIds = getRelationIds(
        record.property_topic
    );

    const score = getNumber(record.property_score_5);

    if (score !== null && (score < 0 || score > 5)) {
        throw new Error(
            `Invalid Score /5 on Week Plan record ${record.id}.`
        );
    }

    return {
        id: String(record.id),

        session:
            getText(record.property_session) ||
            record.name ||
            "",

        recordType: parentIds.length > 0 ? "child" : "parent",

        parentIds,
        childIds,
        topicIds: topicRelationIds,

        day: getText(record.property_day),

        category: getText(record.property_category),

        priority: getText(record.property_priority),

        hours: getNumber(record.property_hours),

        completed: getBoolean(record.property_completed),

        enteredScore: score,

        effectiveScore: null,

        scoreSource: null,

        plannedWork: getText(record.property_planned_work),

        notes: getText(record.property_notes),

        scheduleKey: getText(record.property_schedule_key),

        scheduledDate: getDate(record.property_scheduled_date),

        completionDate: getDate(record.property_completion_date)
    };
});

// ======================================================
// 7. SEPARATE PARENTS AND CHILDREN
// ======================================================

const parents = weekPlan.filter(
    record => record.recordType === "parent"
);

const children = weekPlan.filter(
    record => record.recordType === "child"
);

const parentById = new Map(
    parents.map(parent => [parent.id, parent])
);

const warnings = [];

// ======================================================
// 8. ATTACH CHILDREN TO THEIR PARENT SESSIONS
// ======================================================

// ======================================================
// 8. ATTACH CHILD-LEVEL ASSESSMENTS TO PARENT SESSIONS
// ======================================================

const childAssessments = [];

for (const child of children) {

    // Every child must belong to exactly one parent.
    if (child.parentIds.length !== 1) {
        warnings.push(
            `Child ${child.session} must have exactly one Parent item relation.`
        );
        continue;
    }

    const parentId = child.parentIds[0];
    const parent = parentById.get(parentId);

    if (!parent) {
        warnings.push(
            `Parent not found for child: ${child.session}`
        );
        continue;
    }

    // Every child must link to exactly one syllabus topic.
    if (child.topicIds.length !== 1) {
        warnings.push(
            `Child ${child.session} must have exactly one Topic relation.`
        );
        continue;
    }

    const topicId = child.topicIds[0];

    if (!topicIds.has(topicId)) {
        warnings.push(
            `Syllabus topic not found: ${topicId}`
        );
        continue;
    }

    // Determine Study or Test using the parent session title.
    let sessionType = null;

    if (/^study\b/i.test(parent.session)) {
        sessionType = "Study";
    }

    else if (/^test\b/i.test(parent.session)) {
        sessionType = "Test";
    }

    // Research and College records do not contribute to
    // syllabus topic assessments.
    if (!sessionType) continue;

    // --------------------------------------------------
    // CHILD-LEVEL COMPLETION AND SCORE
    // --------------------------------------------------

    const childCompleted = child.completed === true;

    const childScore = child.enteredScore;

    let effectiveScore = null;
    let scoreSource = null;
    let proposedStatus = null;

    if (childCompleted) {

        if (childScore !== null) {
            effectiveScore = childScore;
            scoreSource = "entered_child_score";
        }

        else {
            // Completed child with no entered score.
            // Preserve the existing default of 3.
            effectiveScore = 3;
            scoreSource = "default_completed_no_score";
        }

        // Derive status from this child's own score.
        if (effectiveScore >= 4 && sessionType === "Study") {
            proposedStatus = "Practiced";
        }

        else if (effectiveScore >= 4 && sessionType === "Test") {
            proposedStatus = "Confident";
        }

        else {
            proposedStatus = "Needs revision";
        }
    }

    // Incomplete children receive no assessment result.
    // Their parent checkbox and score are deliberately ignored.

    const eventDate = child.completionDate || child.scheduledDate;

    if (childCompleted && !child.completionDate) {
        warnings.push(
            `Missing child Completion date: ${parent.session} / ${child.session}`
        );
    }

    const assessment = {

        childPageId: child.id,

        parentPageId: parent.id,

        session: parent.session,

        sessionType,

        topicId,

        topicName: topics.find(t => t.id === topicId).name,

        // All progress dates come from the child.
        scheduledDate: child.scheduledDate,

        completionDate: child.completionDate,

        childCompleted,

        childScore,

        effectiveScore,

        scoreSource,

        proposedStatus,

        // Only completed children can update syllabus status.
        updateStatus: childCompleted,

        // Only an actual child completion date updates Last reviewed.
        updateLastReviewed:
            childCompleted && child.completionDate !== null,

        belongsToCompletedWeek: isWithinWeek(
            eventDate,
            context.completedWeek
        )
    };

    child.effectiveScore = effectiveScore;
    child.scoreSource = scoreSource;

    childAssessments.push(assessment);
}

// ======================================================
// 9. ATTACH CHILDREN TO PARENT RECORDS
// ======================================================

const sessions = parents.map(parent => {

    const sessionChildren = children.filter(
        child => child.parentIds.includes(parent.id)
    );

    return {
        ...parent,
        children: sessionChildren.map(child => {

            const assessment = childAssessments.find(
                item => item.childPageId === child.id
            );

            return {
                ...child,
                assessment: assessment || null
            };
        })
    };
});

// ======================================================
// 10. NORMALIZE LEGACY LOGS
// ======================================================

const legacyLogs = raw.logs.map(record => ({
    id: String(record.id),

    task: getText(record.property_task) || record.name,

    track: getText(record.property_track),

    completed: getBoolean(record.property_completed),

    activity: getText(record.property_activity),

    score: getNumber(record.property_score_1_5),

    topicIds: getRelationIds(record.property_topic),

    taskKey: getText(record.property_task_key),

    plannedHours: getNumber(record.property_planned_hours),

    actualHours: getNumber(record.property_actual_hours),

    scheduledDate: getDate(record.property_date),

    weekStarting: getDate(record.property_week_starting),

    notes: getText(record.property_notes),

    source: "legacy_logs",
    usedForFuturePlanning: false
}));

// ======================================================
// 11. FINAL OUTPUT
// ======================================================

const summary = {
    syllabusTopics: topics.length,

    blueprintDays: blueprint.length,

    weekPlanRecords: weekPlan.length,

    parentSessions: parents.length,

    childRecords: children.length,

    validTopicAssessments: childAssessments.length,

    completedChildAssessments: childAssessments.filter(
        a => a.childCompleted
    ).length,

    incompleteChildAssessments: childAssessments.filter(
        a => !a.childCompleted
    ).length,

    // Parent completion is retained only for information.
    // It does not affect syllabus progress.
    uncompletedSessions: parents.filter(
        parent => !parent.completed
    ).length,

    legacyLogRecords: legacyLogs.length,

    gateHoursPerWeek: blueprint.reduce(
        (sum, day) => sum + day.gateHours, 0
    ),

    researchHoursPerWeek: blueprint.reduce(
        (sum, day) => sum + day.researchHours, 0
    ),

    collegeHoursPerWeek: blueprint.reduce(
        (sum, day) => sum + day.collegeHours, 0
    )
};

return [{
    json: {
        context,

        topics,

        blueprint,

        sessions,

        childAssessments,

        legacyLogs,

        summary,

        warnings
    }
}];
