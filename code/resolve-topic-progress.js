const data = $input.first().json;

const topics = data.topics;
const assessments = data.childAssessments;
const context = data.context;

const warnings = [...(data.warnings || [])];

// --------------------------------------------------
// 1. Date helpers
// --------------------------------------------------

function ordinal(date) {
    if (!date) return null;

    const timestamp = new Date(`${date}T00:00:00Z`).getTime();

    return Number.isFinite(timestamp)
        ? timestamp / 86400000
        : null;
}


// --------------------------------------------------
// 2. Select completed child assessments
// --------------------------------------------------

const completedAssessments = assessments.filter(a => {

    // Only process completed child topics.
    if (a.childCompleted !== true) {
        return false;
    }

    // A valid Topic relation is mandatory.
    if (!a.topicId) {
        warnings.push(
            `Missing Topic relation: ${a.session}`
        );
        return false;
    }

    // Warn if Completion date is missing, but do not
    // exclude the assessment from progress processing.
    if (!a.completionDate) {
        warnings.push(
            `Missing child Completion date: ${a.session}`
        );
    }

    return true;
});

// --------------------------------------------------
// 3. Group assessments by topic
// --------------------------------------------------

const assessmentsByTopic = new Map();

for (const assessment of completedAssessments) {

    const id = assessment.topicId;

    if (!assessmentsByTopic.has(id)) {
        assessmentsByTopic.set(id, []);
    }

    assessmentsByTopic.get(id).push(assessment);
}

// --------------------------------------------------
// 4. Calculate final syllabus state
// --------------------------------------------------

const updatedTopics = [];
const topicUpdates = [];

for (const topic of topics) {

    const previousStatus = topic.status;
    const previousReview = topic.lastReviewed;

    let newStatus = previousStatus;
    let newReview = previousReview;

    const events = assessmentsByTopic.get(topic.id) || [];

    // --------------------------------------------------
    // Sort completed assessments:
    // 1. Latest completion date first.
    // 2. Test before Study on the same date.
    // 3. Lower score first if date and type are identical.
    // --------------------------------------------------

    events.sort((a, b) => {

        const dateA = a.completionDate || a.scheduledDate;
        const dateB = b.completionDate || b.scheduledDate;

        const difference = ordinal(dateB) - ordinal(dateA);

        if (difference !== 0) return difference;

        if (a.sessionType !== b.sessionType) {
            return a.sessionType === "Test" ? -1 : 1;
        }

        const scoreA = Number.isFinite(Number(a.childScore))
            ? Number(a.childScore)
            : 3;

        const scoreB = Number.isFinite(Number(b.childScore))
            ? Number(b.childScore)
            : 3;

        return scoreA - scoreB;
    });

    const latest = events[0];

    // --------------------------------------------------
    // 5. Apply latest completed child assessment
    // --------------------------------------------------

    if (latest) {

        const eventDate = latest.completionDate || latest.scheduledDate;

        const eventOrdinal = ordinal(eventDate);
        const previousOrdinal = ordinal(previousReview);

        // Do not overwrite a more recent historical review.
        if (
            eventOrdinal !== null &&
            (
                previousOrdinal === null ||
                eventOrdinal >= previousOrdinal
            )
        ) {

            // Individual child score.
            // Preserve the existing default of 3 if empty.
            const score = (
                latest.childScore !== null &&
                latest.childScore !== undefined &&
                latest.childScore !== ""
            )
                ? Number(latest.childScore)
                : 3;

            if (!Number.isFinite(score) || score < 0 || score > 5) {
                warnings.push(
                    `Invalid child score for topic: ${topic.name}`
                );
            } else {

                // Study assessment
                if (latest.sessionType === "Study") {
                    newStatus = score >= 4
                        ? "Practiced"
                        : "Needs revision";
                }

                // Test assessment
                else if (latest.sessionType === "Test") {
                    newStatus = score >= 4
                        ? "Confident"
                        : "Needs revision";
                }

                else {
                    warnings.push(
                        `Unknown session type for ${topic.name}: ${latest.sessionType}`
                    );
                }

                // Only the actual child Completion date
                // can update Last reviewed.
                if (latest.completionDate) {
                    newReview = latest.completionDate;
                }
            }
        }
    }

    // --------------------------------------------------
    // 6. Apply time-based revision rules
    // --------------------------------------------------

    if (newReview) {

        const elapsedDays =
            ordinal(context.currentDate) - ordinal(newReview);

        if (elapsedDays < 0) {
            warnings.push(
                `Future Last reviewed date: ${topic.name}`
            );
        }

        else if (
            newStatus === "Practiced" &&
            elapsedDays >= 14
        ) {
            newStatus = "Needs revision";
        }

        else if (
            newStatus === "Confident" &&
            elapsedDays >= 30
        ) {
            newStatus = "Test";
        }
    }

    // --------------------------------------------------
    // 7. Build updated topic
    // --------------------------------------------------

    const updated = {
        ...topic,
        previousStatus,
        previousLastReviewed: previousReview,
        status: newStatus,
        lastReviewed: newReview
    };

    updatedTopics.push(updated);

    if (
        newStatus !== previousStatus ||
        newReview !== previousReview
    ) {
        topicUpdates.push({
            pageId: topic.id,
            topic: topic.name,
            oldStatus: previousStatus,
            newStatus,
            oldLastReviewed: previousReview,
            newLastReviewed: newReview
        });
    }
}

// --------------------------------------------------
// 8. Return results
// --------------------------------------------------

return [{
    json: {
        context,

        updatedTopics,

        topicUpdates,

        summary: {
            syllabusTopics: topics.length,
            assessmentsReceived: assessments.length,
            completedAssessmentsInCompletedWeek: completedAssessments.length,
            incompleteAssessmentsIgnored:
                assessments.filter(a => a.childCompleted !== true).length,
            topicsChanged: topicUpdates.length,
            topicsUnchanged: topics.length - topicUpdates.length
        },

        warnings
    }
}];
