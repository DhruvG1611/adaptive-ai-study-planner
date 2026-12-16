# Adaptive AI Study Planner

**An LLM-assisted, adaptive study planning and progress management system built using n8n, Notion, Groq and JavaScript.**

## LinkedIn Project Post

[View the project announcement on LinkedIn](https://lnkd.in/p/gH83fu-N)

---

## Overview

The Adaptive AI Study Planner is an automated system that generates and maintains weekly study schedules based on actual learning progress.

Initially designed for GATE Data Science and Artificial Intelligence (DA) preparation, it tracks syllabus progress, assessment performance and review history to influence future planning decisions.

The system combines LLM-based topic selection and grouping with rule-based JavaScript processing and workflow automation. It also supports scheduling for research and college activities.

The weekly planning process, database updates, historical record management and email notifications are orchestrated through n8n, with Notion serving as the persistent data store.

## Key Features

- **Adaptive scheduling:** Generate weekly study schedules based on actual learning progress and topic priorities.
- **LLM-based topic selection:** Use GPT-OSS-120B through Groq to select and group relevant syllabus topics.
- **Automated progress tracking:** Update individual topic statuses using completion records and assessment scores.
- **Revision management:** Reintroduce topics based on their review history and configured revision intervals.
- **Multi-track scheduling:** Allocate study hours across GATE DA, research and college activities.
- **Automated database management:** Generate weekly plans, maintain historical Logs and manage parent–child task relationships.
- **Schedule validation:** Check generated plans against predefined time and topic scheduling constraints.
- **Email notifications:** Receive workflow status updates and error notifications.

## How It Works

The weekly planning workflow follows these stages:

1. **Initialization:** A scheduled trigger starts the workflow and calculates the relevant planning dates and execution settings.
2. **Data Retrieval:** Information is retrieved from the Notion databases and normalized using JavaScript.
3. **Progress Resolution:** Completed child-level assessments are evaluated to determine syllabus progress updates.
4. **Syllabus Synchronization:** Relevant topic statuses and last-reviewed dates are updated in Notion.
5. **Historical Archival:** Existing Week Plan records are transferred to Logs, verified and archived before a replacement plan is generated.
6. **Topic Selection:** Eligible syllabus topics are ranked and selected using their progress, target dates and review history.
7. **LLM-Based Planning:** Groq-hosted GPT-OSS-120B selects and groups topics into a proposed weekly GATE DA schedule.
8. **Validation:** JavaScript processes the LLM response and validates the generated schedule against predefined constraints.
9. **Task Generation:** GATE DA sessions are combined with research and college activities.
10. **Database Creation:** The generated schedule is stored in Notion using a parent–child task structure.
11. **Verification:** Database writes are checked, with a configured retry path for unsuccessful plan creation.
12. **Notifications:** Email notifications communicate relevant execution outcomes.

## Repository Structure

```text
adaptive-ai-study-planner/
│
├── README.md
│
├── workflows/
│   ├── planner.json
│   └── Error Handler WeekPlanner.json
│
├── code/
│   ├── Calculate-Week-Dates.js
│   ├── normalize-data.js
│   ├── prepare-notion-records.js
│   ├── resolve-topic-progress.js
│   ├── select-topics.js
│   └── validate-plan.js
│
├── documentation/
│   ├── architecture.md
│   ├── workflow-overview.md
│   └── db-schema.md
│
└── screenshots/
    └── Project workflow and Notion database screenshots
```

## What's Inside?

### 1. `workflows/`

Contains the exported n8n workflow configurations.

- **`planner.json`** – The main weekly planner workflow. It handles data retrieval, progress processing, topic selection, LLM-based planning, database operations, validation and notifications.
- **`Error Handler WeekPlanner.json`** – A separate error-handling workflow that receives execution failure information and sends email notifications.

The exported workflows provide the complete automation structure and allow the implementation to be inspected or imported into another n8n instance.

### 2. `code/`

Contains standalone copies of the most important JavaScript Code nodes used in the workflow. These files make the core processing logic easier to inspect without navigating the entire n8n workflow.

| Code file | Purpose |
|---|---|
| `Calculate-Week-Dates.js` | Identifies the current date using the configured timezone and calculates the completed and upcoming planning weeks. |
| `normalize-data.js` | Normalizes records retrieved from multiple Notion databases into a consistent structure, including parent–child task identification and topic relations. |
| `prepare-notion-records.js` | Converts the generated weekly schedule into structured parent session records and individual child topic records for Notion. |
| `resolve-topic-progress.js` | Evaluates completed topic-level assessments and determines the corresponding syllabus status and review-date updates. |
| `select-topics.js` | Ranks and selects eligible syllabus topics using learning status, target dates, review history and configurable priority rules. |
| `validate-plan.js` | Processes and validates the generated GATE study plan against predefined scheduling constraints, topic identifiers and available study hours. |

These are selected core implementations from the workflow. Supporting JavaScript operations are also included within the exported n8n workflow files.

### 3. `documentation/`

Contains detailed technical documentation explaining the system architecture, workflow execution and database design.

- **`architecture.md`** – Describes the system architecture, component responsibilities, technologies and data flow.
- **`workflow-overview.md`** – Explains the complete weekly execution pipeline, including progress processing, LLM planning, database operations and failure handling.
- **`db-schema.md`** – Documents the Notion databases, their properties, purposes and relationships.

### 4. `screenshots/`

Contains visual references demonstrating the project and its implementation.

These include:

- The complete n8n workflow and its connected processing branches.
- The Notion Syllabus Tracker with example syllabus entries.
- The generated Week Plan with parent sessions and individual topic tasks.
- The Logs database containing historical planning records.

The screenshots use example data to demonstrate how information is organized and how the system operates.

**An important implementation detail:** Week Plan and Logs are populated and maintained automatically through workflow logic rather than being manually maintained. Week Plan records are generated through programmatic scheduling rules and LLM-assisted topic selection. Logs are created by transforming and preserving previous Week Plan records.

## Technology Stack

| Technology | Purpose |
|---|---|
| n8n | Workflow orchestration and automation |
| Notion API | Persistent data storage and database management |
| Groq API | LLM inference |
| GPT-OSS-120B | Topic selection and grouping |
| JavaScript | Data processing, response formatting and validation |
| Gmail SMTP | Email notifications |

## Setup and Configuration

To reproduce the workflow:

1. Set up an n8n instance.
2. Import `planner.json` from the `workflows/` directory.
3. Import `Error Handler WeekPlanner.json` and configure it as the error workflow for the main planner.
4. Configure a Notion integration and grant it access to the required databases.
5. Configure Groq API credentials for LLM inference.
6. Configure Gmail SMTP credentials for email notifications.
7. Update database references and node configurations to match your Notion workspace.
8. Test the workflow using example data before enabling database writes.
9. Configure the scheduled trigger and activate the workflow.

The exported workflows do not include usable personal credentials or access to the original Notion workspace. Each user must configure their own integrations and database references.

## Future Scope

Potential extensions include:

- More advanced topic selection and prioritization strategies.
- Detailed learning performance analytics.
- Dynamic revision interval optimization.
- Additional assessment metrics.
- Progress dashboards and reporting.
- Integration with external learning platforms.
