# Database Schema

## 1. Overview

The Adaptive AI Study Planner uses Notion as its persistent data layer. The workspace is organized into four databases, each serving a distinct role in the planning and progress-tracking lifecycle.

| Database | Purpose |
|---|---|
| **Syllabus Tracker** | Stores the syllabus topics and their current learning progress. |
| **Week Blueprint** | Defines the recurring weekly allocation of available study hours. |
| **Week Plan** | Stores the active weekly schedule, including parent sessions and individual topic-level tasks. |
| **Logs** | Preserves historical schedule and task records after a planning cycle is completed. |

This document describes the logical schema used by the workflow. The exact property names in Notion should remain consistent with the names listed below because the n8n workflow references them when reading and updating records.

## 2. Syllabus Tracker

**Purpose:** Maintain the master list of syllabus topics and track each topic's learning status, target date and review history.

| Property | Notion type | Description |
|---|---|---|
| Topic | Title | Name of the syllabus topic. |
| Section | Select | Syllabus section to which the topic belongs. |
| Status | Select | Current learning status of the topic. |
| Last reviewed | Date | Date on which the topic was last completed as a study or assessment activity. |
| Target date | Date | Target date assigned to the topic. |

### Learning status values

The workflow uses the following status values:

- `To assess`
- `Needs revision`
- `Practiced`
- `Confident`
- `Test`

The status is updated from completed child-level study and test assessments. The configured score thresholds distinguish between topics that have been practised, topics that demonstrate confidence through testing, and topics requiring further revision.

## 3. Week Blueprint

**Purpose:** Define the available study hours for each day of the week and distribute them across the planner's activity categories.

| Property | Notion type | Description |
|---|---|---|
| Day | Title | Weekday represented by the blueprint record. |
| dayOrder | Number | Numeric weekday order used to sort the seven records. |
| GATE (h) | Number | Available GATE DA preparation hours for the day. |
| Research (h) | Number | Available research hours for the day. |
| College (h) | Number | Available college-study hours for the day. |

The workflow expects seven records, one for each weekday, ordered Monday through Sunday.

### Current weekly allocation

| Activity | Weekly hours |
|---|---:|
| GATE DA | 15 |
| Research | 3 |
| College | 0 |
| **Total** | **18** |

These values are configuration data rather than hard-coded scheduling rules. Updating the Week Blueprint changes the available time passed into the planning workflow.

## 4. Week Plan

**Purpose:** Store the active weekly schedule. The database uses a parent–child structure to distinguish complete sessions from the individual topics or tasks associated with each session.

### Properties

| Property | Notion type | Description |
|---|---|---|
| Session | Title | Name of the parent session or child task. |
| Day | Rich text | Weekday name associated with the scheduled record. |
| hours | Number | Planned duration. Normally populated on parent session records; child records can leave it empty. |
| Topic | Relation → Syllabus Tracker | Links a child topic task to its syllabus topic. |
| Completed? | Checkbox | Completion status of the individual record. |
| Score /5 | Number | Score or confidence assessment recorded for the individual record. |
| Planned work | Rich text | Description of the work planned for the session or task. |
| Category | Select | Activity category, such as GATE, Research or College Study. |
| Priority | Select | Priority assigned to the session or task. |
| Notes | Rich text | Additional notes. |
| Scheduled date | Date | Date on which the activity is planned. |
| Completion date | Date | Actual date on which the activity was marked completed. |
| Schedule Key | Rich text | Identifier retained for record tracking and write verification. |
| Parent item | Relation → Week Plan | On a child record, links to its parent session. |
| Sub-item | Relation → Week Plan | On a parent record, links to its child records. |

### Parent–child model

**Parent records** represent complete sessions, such as a study session, test session or another scheduled activity. They contain the session-level planned hours and can have multiple child records.

**Child records** represent individual topics or tasks within a parent session. A GATE DA child record links to one syllabus topic through the Topic relation and to one parent session through the Parent item relation.

Completion and score values are maintained at the individual record level. Syllabus progress updates are based on completed child topic records rather than the parent's completion or score fields.

### Category and priority values

The Category property distinguishes GATE DA preparation from other scheduled activities. Use the exact option labels configured in the Notion database (currently represented in the workflow by GATE, Research and College Study). Priority values are:

- `High`
- `Medium`
- `Low`

## 5. Logs

**Purpose:** Preserve historical records from Week Plan so that previous schedules and their completion information remain available after the active plan is cleared for the next planning cycle.

| Property | Notion type | Description |
|---|---|---|
| Task | Title | Name of the archived session or task. |
| Track | Select | Activity category, such as GATE, Research or College Study. |
| Completed | Checkbox | Completion state recorded for the archived record. |
| Activity | Rich text | Description of the planned activity. |
| Score /5 | Number | Recorded assessment score. |
| Task Key | Rich text | Carries the Schedule Key from the source Week Plan record for historical tracking and transfer verification. |
| Planned Hours | Number | Planned duration copied from the source record when available. |
| Actual Hours | Number | Actual duration, when available. |
| Date | Date | Scheduled date copied from Week Plan. |
| Week Starting | Date | Monday date for the week containing the scheduled date. |
| Completion Date | Date | Actual completion date when available; the configured archival preparation may use the scheduled date as a fallback when the completion date is missing. |
| Topic | Relation → Syllabus Tracker | Links an archived topic task to its syllabus topic. |
| Notes | Rich text | Additional notes preserved from the source record. |

Both parent sessions and child topic records are transferred to Logs. Parent records generally contain the planned session hours, while child records preserve their individual topic relation, completion status and score.

## 6. Relationships

The database relationships support the planner's progress-tracking and archival model.

| Source database / property | Related database | Relationship purpose |
|---|---|---|
| Week Plan — Topic | Syllabus Tracker | Associates an individual child task with its syllabus topic. |
| Week Plan — Parent item | Week Plan | Associates a child task with its parent session. |
| Week Plan — Sub-item | Week Plan | Provides the parent session's relation to its child tasks. |
| Logs — Topic | Syllabus Tracker | Preserves the syllabus-topic association in historical records. |

The parent–child relationship is a self-relation within Week Plan. The Topic relation connects Week Plan and Logs records to the master syllabus entries.

## 7. Data Lifecycle

The databases participate in the following recurring lifecycle:

1. **Read:** The workflow retrieves the current Syllabus Tracker, Week Blueprint, Week Plan and Logs records.
2. **Resolve progress:** Completed child assessments in the current Week Plan are evaluated and relevant syllabus properties are updated.
3. **Archive:** Existing Week Plan records are transferred to Logs.
4. **Verify transfer:** The workflow checks that the newly created Log pages are present before archiving the source pages.
5. **Clear active plan:** Week Plan pages are archived, with child records processed before parent records.
6. **Verify cleanup:** The workflow checks that Week Plan is empty before generating a replacement schedule.
7. **Create new plan:** The next weekly schedule is written to Week Plan as parent sessions and child topic tasks.

This process preserves historical information while keeping Week Plan focused on the active schedule.

## 8. Implementation Notes

- Notion is the persistent data store; n8n performs orchestration and database operations.
- Property names and types should match the live Notion databases and the n8n node mappings.
- The Schedule Key / Task Key is retained as a record identifier for transfer and write verification. It is not used as a separate duplicate-filtering stage in the planning workflow.
- Missing completion dates are handled during Log preparation according to the configured fallback. A fallback date should not be interpreted as evidence that a task was completed; the Completed checkbox remains the completion indicator.
- The schema describes the logical fields used by the current workflow. If a property is renamed or its Notion type changes, the corresponding n8n mappings and this document should be updated together.

## 9. Related Documentation

- [`architecture.md`](architecture.md) — High-level components, responsibilities and system design.
- [`workflow-overview.md`](workflow-overview.md) — Step-by-step description of the weekly workflow execution.
