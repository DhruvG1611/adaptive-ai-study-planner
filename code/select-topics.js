
const data = $input.first().json;

const topics = data.updatedTopics || [];
const context = data.context;

// ======================================================
// CONFIGURATION — CHANGE THESE WHEN NEEDED
// ======================================================

// Maximum number of topics sent to the LLM.
const MAX_TOPICS = 25;

// Add extra points to sections you want to prioritize.
// Section names must match Notion's Section values.
// Unlisted sections receive 0 bonus.


// ======================================================
//BBBBBBBBBBBBBBBBBBBBBBB Bonus BBBBBBBBBBBBBBBBBBBBBBBBB
const SECTION_BONUS = {
    
};

// Base priority by status.
const STATUS_POINTS = {
    "Needs revision": 60,
    "Test": 50,
    "To assess": 40
};

// ======================================================
// 1. VALIDATE INPUT
// ======================================================

if (!context || !Array.isArray(topics)) {
    throw new Error("Missing topic data or date context.");
}

if (!context.currentDate || !context.planningWeek?.week_starting) {
    throw new Error("Missing current date or planning week.");
}

if (!Number.isInteger(MAX_TOPICS) || MAX_TOPICS < 1) {
    throw new Error("MAX_TOPICS must be a positive integer.");
}

// Validate date strings.
function parseDate(value, label) {
    if (!value) return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error(`Invalid ${label}: ${value}`);
    }

    const timestamp = Date.parse(`${value}T00:00:00Z`);

    if (
        !Number.isFinite(timestamp) ||
        new Date(timestamp).toISOString().slice(0, 10) !== value
    ) {
        throw new Error(`Invalid calendar date for ${label}: ${value}`);
    }

    return timestamp;
}

const currentDate = parseDate(
    context.currentDate,
    "currentDate"
);

const planningStart = parseDate(
    context.planningWeek.week_starting,
    "planningWeek.week_starting"
);

// ======================================================
// 2. HELPER FUNCTIONS
// ======================================================

function daysBetween(later, earlier) {
    return Math.floor(
        (later - earlier) / 86400000
    );
}

function getSectionBonus(section) {
    if (!section) return 0;

    const matchingKey = Object.keys(SECTION_BONUS).find(
        key => key.trim().toLowerCase() ===
            String(section).trim().toLowerCase()
    );

    if (!matchingKey) return 0;

    const bonus = Number(SECTION_BONUS[matchingKey]);

    if (!Number.isFinite(bonus) || bonus < 0) {
        throw new Error(
            `Invalid section bonus for ${matchingKey}.`
        );
    }

    return bonus;
}

// ======================================================
// 3. FILTER ELIGIBLE TOPICS AND CALCULATE SCORES
// ======================================================

const eligibleTopics = [];
const warnings = [...(data.warnings || [])];

const excludedCounts = {
    "Practiced": 0,
    "Confident": 0,
    "Other": 0
};

for (const topic of topics) {

    const status = String(topic.status || "").trim();

    // Only these three statuses are eligible.
    if (!Object.hasOwn(STATUS_POINTS, status)) {

        if (excludedCounts[status] !== undefined) {
            excludedCounts[status]++;
        } else {
            excludedCounts.Other++;
            warnings.push(
                `Unrecognized or ineligible status "${status}" for ${topic.name}.`
            );
        }

        continue;
    }

    if (!topic.id || !topic.name) {
        throw new Error("An eligible topic has no ID or name.");
    }

    // --------------------------------------------------
    // A. STATUS POINTS
    // --------------------------------------------------

    const statusPoints = STATUS_POINTS[status];

    // --------------------------------------------------
    // B. TARGET DATE POINTS
    // Use planning Monday as the deadline reference.
    // --------------------------------------------------

    let targetPoints = 0;
    let targetReason = "No target-date urgency";

    const targetTimestamp = parseDate(
        topic.targetDate,
        `targetDate for ${topic.name}`
    );

    if (targetTimestamp !== null) {

        const daysUntilTarget = daysBetween(
            targetTimestamp,
            planningStart
        );

        if (daysUntilTarget < 0) {
            targetPoints = 30;
            targetReason =
                `Target date overdue by ${Math.abs(daysUntilTarget)} days`;
        }

        else if (daysUntilTarget <= 7) {
            targetPoints = 25;
            targetReason = "Target date within 7 days";
        }

        else if (daysUntilTarget <= 14) {
            targetPoints = 20;
            targetReason = "Target date within 14 days";
        }

        else if (daysUntilTarget <= 30) {
            targetPoints = 10;
            targetReason = "Target date within 30 days";
        }
    }

    // --------------------------------------------------
    // C. REVIEW AGE POINTS
    // Use current execution date.
    // --------------------------------------------------

    let reviewPoints = 0;
    let reviewReason = "No review-age bonus";

    const lastReviewedTimestamp = parseDate(
        topic.lastReviewed,
        `lastReviewed for ${topic.name}`
    );

    if (lastReviewedTimestamp === null) {

        if (status === "To assess") {
            reviewPoints = 10;
            reviewReason = "Never reviewed";
        }
    }

    else {

        const reviewAge = daysBetween(
            currentDate,
            lastReviewedTimestamp
        );

        if (reviewAge < 0) {
            warnings.push(
                `Future Last reviewed date for ${topic.name}.`
            );
        }

        else if (reviewAge >= 30) {
            reviewPoints = 15;
            reviewReason = `Not reviewed for ${reviewAge} days`;
        }

        else if (reviewAge >= 14) {
            reviewPoints = 10;
            reviewReason = `Not reviewed for ${reviewAge} days`;
        }

        else {
            reviewPoints = 5;
            reviewReason = `Reviewed ${reviewAge} days ago`;
        }
    }

    // --------------------------------------------------
    // D. OPTIONAL SECTION BONUS
    // --------------------------------------------------

    const sectionBonus = getSectionBonus(topic.section);

    // --------------------------------------------------
    // E. FINAL SELECTION SCORE
    // --------------------------------------------------

    const totalScore =
        statusPoints +
        targetPoints +
        reviewPoints +
        sectionBonus;

    const selectionReasons = [
        `Status: ${status} (+${statusPoints})`,
        `${targetReason} (+${targetPoints})`,
        `${reviewReason} (+${reviewPoints})`
    ];

    if (sectionBonus > 0) {
        selectionReasons.push(
            `Section focus: ${topic.section} (+${sectionBonus})`
        );
    }

    eligibleTopics.push({
        id: String(topic.id),
        name: topic.name,
        section: topic.section || null,
        status,

        targetDate: topic.targetDate || null,
        lastReviewed: topic.lastReviewed || null,

        selectionScore: totalScore,

        scoreBreakdown: {
            status: statusPoints,
            targetDate: targetPoints,
            reviewAge: reviewPoints,
            sectionBonus
        },

        selectionReason: selectionReasons.join("; ")
    });
}

// ======================================================
// 4. GLOBAL RANKING — NO SECTION RESTRICTIONS
// ======================================================

eligibleTopics.sort((a, b) => {

    // Highest selection score first.
    if (b.selectionScore !== a.selectionScore) {
        return b.selectionScore - a.selectionScore;
    }

    // Earlier target date first.
    if (a.targetDate && b.targetDate) {
        if (a.targetDate !== b.targetDate) {
            return a.targetDate.localeCompare(b.targetDate);
        }
    }

    else if (a.targetDate) {
        return -1;
    }

    else if (b.targetDate) {
        return 1;
    }

    // Older review date first.
    // Never-reviewed topics come first in a tie.
    if (a.lastReviewed && b.lastReviewed) {
        if (a.lastReviewed !== b.lastReviewed) {
            return a.lastReviewed.localeCompare(b.lastReviewed);
        }
    }

    else if (!a.lastReviewed && b.lastReviewed) {
        return -1;
    }

    else if (a.lastReviewed && !b.lastReviewed) {
        return 1;
    }

    // Final deterministic tie-breaker.
    return a.id.localeCompare(b.id);
});

// ======================================================
// 5. SELECT TOP N
// ======================================================

const selectedTopics = eligibleTopics.slice(0, MAX_TOPICS);

// Add ranking positions.
selectedTopics.forEach((topic, index) => {
    topic.selectionRank = index + 1;
});

// ======================================================
// 6. BUILD DIAGNOSTICS
// ======================================================

const selectedBySection = {};

for (const topic of selectedTopics) {

    const section = topic.section || "Uncategorized";

    selectedBySection[section] =
        (selectedBySection[section] || 0) + 1;
}

const summary = {
    totalSyllabusTopics: topics.length,

    eligibleTopics: eligibleTopics.length,

    selectedTopics: selectedTopics.length,

    excludedPracticed: excludedCounts.Practiced,

    excludedConfident: excludedCounts.Confident,

    excludedOther: excludedCounts.Other,

    availableButNotSelected:
        Math.max(0, eligibleTopics.length - selectedTopics.length),

    selectedBySection
};

if (selectedTopics.length === 0) {
    warnings.push(
        "No eligible topics found. Do not execute the LLM planning stage."
    );
}

if (selectedTopics.length < 20) {
    warnings.push(
        `Only ${selectedTopics.length} eligible topics available. All were selected.`
    );
}

// ======================================================
// 7. OUTPUT
// ======================================================

return [{
    json: {
        context,

        selectionConfig: {
            maximumTopics: MAX_TOPICS,
            sectionBonus: SECTION_BONUS,
            statusPoints: STATUS_POINTS,
            sectionRestrictions: false
        },

        summary,

        selectedTopics,

        rankingPreview: eligibleTopics.slice(0, 10),

        warnings
    }
}];
