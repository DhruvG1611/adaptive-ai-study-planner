# System Architecture

## 1. Overview

The Adaptive AI Study Planner is an LLM-assisted study planning and progress management system designed to generate and maintain weekly study schedules based on actual learning progress.

The system combines workflow automation, structured data management, rule-based processing and Large Language Model (LLM) capabilities. It uses n8n as its orchestration platform, Notion as its persistent data layer, and Groq-hosted GPT-OSS-120B for intelligent topic selection and grouping.

Unlike a static timetable generator, the system follows a feedback-driven approach. Learning activities and assessment results are recorded, processed and used to influence subsequent planning decisions.

The architecture separates LLM-based decision-making from deterministic processing and database operations. This ensures that generated schedules are processed and validated against predefined constraints before being accepted.

## 2. Architectural Components

The system is organized into five primary components.

### 2.1 Workflow Orchestration — n8n

n8n serves as the central orchestration platform and coordinates the complete weekly planning lifecycle.

Its responsibilities include:

- Triggering scheduled workflow executions.
- Retrieving and combining information from Notion.
- Coordinating data transformation and learning progress evaluation.
- Managing LLM requests and processing responses.
- Executing validation and conditional routing.
- Performing database updates, record creation and archival.
- Managing retries and failure-handling paths.
- Sending email notifications about workflow execution outcomes.

The workflow uses interconnected Code, Notion, IF, Switch, Merge and LLM nodes to manage these operations.

### 2.2 Persistent Data Layer — Notion

Notion is used as the system's persistent data store.

It maintains the information required for syllabus tracking, time allocation, weekly scheduling and historical progress management.

The data layer is divided into four databases:

- **Syllabus Tracker:** Maintains syllabus-level learning progress.
- **Week Blueprint:** Defines available study hours and their distribution across activities.
- **Week Plan:** Stores the generated weekly schedule and its individual tasks.
- **Logs:** Preserves historical schedules, task completion records and assessment information.

The databases are connected through Notion relations, allowing scheduled activities to be associated with their corresponding sessions and syllabus topics.

The complete database structure, property definitions and relationships are documented separately in [`db-schema.md`](db-schema.md).

### 2.3 LLM Layer — Groq and GPT-OSS-120B

The LLM layer assists with selecting and grouping syllabus topics into meaningful study sessions.

It receives structured information containing:

- Eligible syllabus topics and their identifiers.
- Current learning statuses.
- Topic priorities and target dates.
- Previous review information.
- Available study hours.
- Predefined scheduling constraints.

The model generates a proposed weekly schedule containing study and assessment sessions.

The LLM is responsible for planning decisions, topic selection and grouping. It does not directly modify the Notion databases.

### 2.4 Deterministic Processing — JavaScript

JavaScript Code nodes handle operations that require predictable and verifiable behaviour.

Their responsibilities include:

- Normalizing data retrieved from Notion.
- Resolving topic-level learning progress.
- Calculating topic priorities.
- Preparing structured LLM inputs.
- Processing and formatting LLM responses.
- Validating generated schedules.
- Combining GATE and non-GATE activities.
- Preparing parent and child database records.
- Verifying database writes and archival operations.

JavaScript is also used to check the structure and contents of generated plans against predefined scheduling constraints before they are accepted.

This separation allows the system to benefit from LLM-based decision-making while retaining deterministic control over data processing and execution.

### 2.5 Notification and Monitoring Layer

Email notifications provide visibility into important workflow outcomes.

The notification system is used to communicate:

- Syllabus update outcomes.
- Weekly planning status.
- Database verification failures.
- Workflow execution errors.
- Retry or failure conditions.

This reduces the need to continuously monitor the n8n interface during scheduled executions.

## 3. Component Responsibilities

The architecture follows a separation-of-responsibilities approach.

| Component | Primary responsibility |
|---|---|
| n8n | Workflow orchestration, execution control and integrations |
| Notion | Persistent data storage and historical records |
| Groq API / GPT-OSS-120B | LLM-based topic selection and grouping |
| JavaScript Code nodes | Data transformation, response processing, progress resolution and validation |
| Gmail SMTP | Email notifications |

Each component has a defined role. The LLM generates planning decisions, JavaScript processes and validates outputs, n8n controls execution, and Notion stores the resulting information.

## 4. Planning and Learning Model

The system uses a feedback-driven planning model consisting of three main concepts.

### 4.1 Learning Progress

Individual syllabus topics have their own learning status, assessment score and review history.

Completed study and test activities contribute to topic-level progress updates. The resulting status is determined by the activity type and assessment performance.

The configured status transitions distinguish between topics that have been studied, topics that demonstrate confidence through testing, and topics requiring further revision.

### 4.2 Topic Prioritization

Before generating a schedule, the system ranks eligible topics using configurable factors such as:

- Current learning status.
- Target dates and overdue status.
- Time since the previous review.
- Section-based priority adjustments.

The selection stage provides a ranked set of candidate topics to the LLM rather than automatically scheduling the entire syllabus.

### 4.3 Adaptive Scheduling

The LLM uses the candidate topics and available time allocation to generate a proposed weekly schedule.

Topics may be grouped into common sessions, while others can be deferred when they do not fit the current planning constraints.

The next planning cycle uses the updated syllabus information, allowing future schedules to reflect previous learning activity.

## 5. Data Flow Between Components

At a high level, the system follows this sequence:

1. **Data retrieval:** n8n retrieves the syllabus, scheduling configuration, active plan and historical records from Notion.
2. **Progress processing:** JavaScript normalizes the retrieved information and evaluates completed topic-level assessments.
3. **Syllabus synchronization:** Relevant learning progress is applied to the Syllabus Tracker.
4. **Historical preservation:** The existing Week Plan is transferred to Logs and archived after successful verification.
5. **Topic selection:** Eligible topics are ranked and selected using the updated syllabus information.
6. **LLM planning:** The selected topics and scheduling constraints are submitted to the LLM.
7. **Response processing and validation:** JavaScript processes the generated response and checks it against predefined scheduling rules.
8. **Database creation:** The accepted plan is converted into parent and child records and written to Notion.
9. **Verification and notification:** Database writes are verified and execution outcomes are communicated through email.

The detailed execution sequence is covered in [`workflow-overview.md`](workflow-overview.md).

## 6. Reliability and Data Integrity

The workflow incorporates validation and controlled database operations to reduce the risk of inconsistent data.

Key mechanisms include:

- Programmatic processing and validation of LLM responses.
- Validation of generated schedules against predefined constraints.
- Conditional database write permissions.
- Verification of syllabus updates.
- Verification of historical record transfer before archival.
- Child-first archival of Week Plan records.
- Verification that the active Week Plan is empty before new records are created.
- Verification of newly generated parent and child records.
- A controlled retry path for unsuccessful plan creation.
- Email notifications for important execution outcomes.

These mechanisms help prevent incomplete schedules from being accepted and reduce the risk of losing historical information during database operations.

## 7. Configuration and Extensibility

The system separates scheduling configuration from the core workflow logic.

The Week Blueprint database controls the distribution of available study hours. Execution settings control whether database writes are permitted, allowing the workflow to be tested without modifying persistent data.

The modular architecture also provides opportunities for future extensions, including additional assessment strategies, more advanced topic-selection methods, performance analytics and alternative scheduling models.

## 8. Technology Stack

| Technology | Purpose |
|---|---|
| n8n | Workflow orchestration and automation |
| Notion API | Persistent data storage and database operations |
| Groq API | LLM inference |
| GPT-OSS-120B | Topic selection and grouping |
| JavaScript | Data processing, response formatting and validation |
| Gmail SMTP | Email notifications |

## 9. Design Principles

The architecture is based on five principles:

1. **Adaptive planning:** Future schedules are influenced by actual learning progress rather than relying on a fixed timetable.
2. **Separation of responsibilities:** LLM-based decisions are separated from deterministic validation and database operations.
3. **Topic-level tracking:** Learning progress is maintained at the individual syllabus-topic level.
4. **Controlled data operations:** Database modifications are guarded by explicit execution conditions and verification steps.
5. **Historical continuity:** Previous schedules are preserved in Logs instead of being permanently discarded.

The resulting architecture provides a modular foundation for an automated, feedback-driven study planning system.
