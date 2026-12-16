# Workflow Overview

## 1. Introduction

The weekly planning workflow is the primary execution pipeline of the Adaptive AI Study Planner.

It runs through a scheduled trigger and coordinates the complete planning lifecycle, from retrieving existing learning data to generating and storing the next weekly schedule.

The workflow is divided into distinct stages to ensure that progress updates, historical record management, LLM-based planning and database writes occur in a controlled sequence.

## 2. Workflow Diagram

The following screenshot shows the n8n workflow and its connected processing branches.

![Main n8n workflow](../screenshots/main-workflow.png)

## 3. Execution Stages

### Stage 1: Trigger and Initialization

The workflow begins with a scheduled trigger configured for weekly execution.

The initialization stage:

- Loads execution settings.
- Determines whether syllabus and Week Plan writes are permitted.
- Calculates the relevant date context.
- Identifies the completed and upcoming planning weeks.
- Uses the Asia/Kolkata timezone for date calculations.

This ensures that subsequent operations use a consistent planning context.

### Stage 2: Data Retrieval and Normalization

The workflow retrieves records from the four Notion databases:

- Syllabus Tracker
- Week Blueprint
- Week Plan
- Logs

The retrieved records are combined through a Merge node and passed to the Normalize Data Code node.

Normalization converts the raw Notion responses into a consistent JavaScript data structure.

The processing includes:

- Extracting syllabus topics and their current statuses.
- Reading weekly time allocations.
- Identifying parent and child records in Week Plan.
- Resolving topic relations.
- Extracting individual completion statuses and assessment scores.
- Preparing historical Log data.
- Generating summary statistics and warnings.

The normalized output becomes the common data source for the subsequent workflow stages.

### Stage 3: Learning Progress Resolution

The Resolve Topic Progress node evaluates completed child-level assessments present in the current Week Plan.

A child task is eligible for progress processing when:

- It is marked as completed.
- It has a valid relation to a syllabus topic.

The workflow uses the associated parent session title to distinguish between Study and Test activities.

The configured assessment rules are:

| Activity | Score | Resulting status |
|---|---|---|
| Study | 4–5 | Practiced |
| Study | Below 4 | Needs revision |
| Test | 4–5 | Confident |
| Test | Below 4 | Needs revision |

When a completed child assessment has no entered score, the configured default score is used.

The actual child completion date is used as the Last reviewed date when available.

Assessment eligibility is based on the records currently present in Week Plan, rather than being restricted to a particular scheduled week. This allows completed tasks to be processed even when their scheduled dates fall outside the completed-week date range.

The node produces two important outputs:

- `updatedTopics`: The complete syllabus topic collection with resolved progress.
- `topicUpdates`: Only the topics requiring changes in the Syllabus Tracker.

### Stage 4: Syllabus Tracker Updates

The Syllabus Write routing stage determines whether database updates should be performed.

The write operation is permitted only when:

- Syllabus writes are enabled.
- At least one topic update is available.

The `topicUpdates` array is split into individual items and sent to the Notion Update node.

Only the relevant syllabus properties are modified:

- Status
- Last reviewed

A verification stage checks the update operation before the workflow proceeds.

When no topic updates are required, the write operation is skipped. If updates are pending but writing is disabled, the configured safety handling prevents the workflow from incorrectly treating the syllabus update as successful.

### Stage 5: Previous Week Plan Archival

After the syllabus update stage has completed successfully, the workflow handles the existing Week Plan records.

The archival process is controlled by the Week Plan write setting and the number of records currently present.

When Week Plan is empty, the transfer and archival operations are skipped.

Otherwise, the workflow performs the following operations.

#### 5.1 Prepare Log Records

The original Week Plan records are transformed into the property structure expected by the Logs database.

The transformation preserves relevant information, including:

- Session or task name.
- Activity category.
- Planned work.
- Completion status.
- Assessment score.
- Scheduled date.
- Completion date, with a scheduled-date fallback when necessary.
- Related syllabus topics.
- Planned hours.
- Notes.
- Schedule identifier.

Both parent sessions and individual child topic records are retained.

#### 5.2 Create Log Records

The prepared records are inserted into the Logs database.

Each original Week Plan record is represented by a corresponding historical Log record.

#### 5.3 Verify Log Transfer

The workflow retrieves the Logs database again to verify the newly created pages.

Verification checks whether the page IDs returned by the Notion Create operation are present in the fresh Logs database read.

The original Week Plan records are not archived unless this verification succeeds.

#### 5.4 Archive Previous Week Plan Records

Once the transfer has been verified, the workflow archives the original Week Plan pages.

Child records are archived before parent records to preserve the intended cleanup order.

#### 5.5 Verify Week Plan is Empty

The workflow performs another database read to confirm that the previous records have been cleared from the active Week Plan database.

The next plan is not generated until this verification succeeds.

### Stage 6: Topic Selection

After the archival process, the workflow restores the resolved syllabus data required by the planning branch.

The Select Topics node evaluates the complete `updatedTopics` collection, rather than only the topics modified during the current execution.

Topics are ranked using configurable factors such as:

- Current learning status.
- Target dates and overdue status.
- Time since the previous review.
- Section-based priority adjustments.

The eligible statuses include:

- To assess
- Needs revision
- Test

Practiced and Confident topics are generally deferred until their configured review intervals require reassessment.

The selection stage produces a ranked set of candidates for the LLM.

### Stage 7: LLM-Based Weekly Planning

The selected topics and weekly scheduling context are passed to the Prepare LLM Input node.

The input contains:

- Candidate syllabus topics.
- Topic identifiers and priorities.
- Planning week dates.
- Available daily study hours.
- Weekly scheduling constraints.

The Basic LLM Chain uses Groq-hosted GPT-OSS-120B to generate the proposed GATE DA schedule.

The model is responsible for:

- Selecting an appropriate subset of candidate topics.
- Grouping related topics into study sessions.
- Distributing selected topics across the available schedule.
- Generating study and test activities.
- Producing descriptions of the planned work.

The response is processed and formatted using JavaScript Code nodes. This includes extracting the required planning information and preparing it for subsequent validation.

The LLM does not directly create or modify Notion records.

### Stage 8: Plan Validation and Generic Task Generation

The generated GATE DA schedule is passed to the Validate GATE Plan Code node.

The validation stage checks:

- Valid planning dates and session types.
- Valid topic identifiers.
- Daily study-hour allocations.
- Total weekly study hours.
- Required weekday study sessions.
- Weekend assessment scheduling.
- Consistency between topics selected for study and topics included in assessments.

Invalid schedules are rejected before database writes.

In parallel, the Generate Generic Tasks node creates additional scheduled activities, such as research and college study, based on the Week Blueprint.

The validated GATE schedule and generic activities are combined through the Merge and Combine Weekly Tasks nodes.

The result is a unified weekly task structure.

### Stage 9: Notion Record Preparation and Creation

The combined weekly tasks are converted into a parent–child record structure.

The Prepare Notion Records node generates:

- Parent session records.
- Child topic records.
- Scheduled dates.
- Planned work descriptions.
- Categories and priorities.
- Schedule identifiers.
- Topic relations.

The database creation process follows this sequence:

1. Prepare parent records.
2. Create parent pages in Notion.
3. Build a parent ID map using the newly created Notion page IDs.
4. Prepare child records using their corresponding parent page IDs.
5. Create child pages with the appropriate parent and syllabus topic relations.

This ensures that each child task is associated with the correct parent session and syllabus topic.

### Stage 10: Weekly Plan Verification and Retry Handling

After the parent and child records have been created, the Verify Week Plan Writes node checks whether the generated plan has been written correctly.

The verification process compares the expected parent and child Schedule Keys against the records returned by Notion.

The workflow then routes execution according to the verification result:

- **Success:** The newly generated weekly plan is accepted.
- **First failure:** The configured retry path cleans up the partial attempt, verifies that Week Plan is empty, and initiates a fresh planning attempt.
- **Retry failure:** The workflow stops and reports the failure.

The retry mechanism is limited to one additional attempt to avoid uncontrolled repeated execution.

### Stage 11: Notifications and Monitoring

Email notifications are integrated into important workflow branches.

They communicate:

- Syllabus update outcomes.
- Week Plan rollover status.
- Successful weekly plan creation.
- Verification failures.
- Workflow execution errors.

These notifications provide visibility into automated executions without requiring continuous monitoring of the n8n interface.

## 4. End-to-End Execution Summary

| Stage | Main operation | Expected result |
|---|---|---|
| 1 | Trigger and initialization | Planning context established |
| 2 | Read and normalize data | Structured learning data |
| 3 | Resolve topic progress | Updated syllabus information |
| 4 | Update Syllabus Tracker | Learning progress synchronized |
| 5 | Transfer and archive previous plan | Historical records preserved |
| 6 | Select topics | Ranked planning candidates |
| 7 | LLM-based planning | Proposed GATE DA schedule |
| 8 | Process, validate and combine tasks | Accepted unified schedule |
| 9 | Create Notion records | Parent and child tasks stored |
| 10 | Verify plan writes | Successful plan or controlled retry |
| 11 | Send notifications | Execution outcome communicated |

## 5. Workflow Characteristics

### Feedback-Driven Scheduling

The system uses completed topic-level assessments and review information to update syllabus progress. Subsequent planning decisions are therefore influenced by previous learning activity.

### LLM-Assisted Decision-Making

The LLM handles topic selection and grouping, while JavaScript processes and validates the generated schedule.

### Topic-Level Progress Tracking

Individual child records maintain their own completion states and scores. This allows progress to be evaluated for each syllabus topic rather than relying entirely on parent session completion.

### Controlled Database Operations

Syllabus updates, historical transfers, archival operations and new plan creation are performed through explicit execution gates and verification stages.

### Historical Record Preservation

Previous schedules are transferred to Logs before the active Week Plan is cleared, maintaining a historical record of planned and completed activities.

### Failure Handling

Verification stages and controlled retry logic reduce the risk of accepting incomplete plans or losing records during database operations.

## 6. Configuration and Current Scope

The planner is currently configured around GATE DA preparation, with additional scheduling support for research and college activities.

The Week Blueprint database controls the weekly allocation of available hours. These allocations can be changed without rewriting the core workflow.

The current configuration allocates 15 hours per week to GATE DA preparation and 3 hours to research, with college study hours configurable separately.

The workflow requires an n8n instance, Notion integration, Groq API access and email credentials to execute.
