# SkillSwap requirements and design

## Functional acceptance criteria

| ID | Observable behavior | Verification |
| --- | --- | --- |
| F1 | Register a unique email, log in, retain a session after restart and invalidate it on logout | API authentication and browser workflow |
| F2 | Edit name, bio and categorized teaching and learning lists atomically | API rollback and UI saved skill |
| F3 | Search skills and names, filter teaching category and rank reciprocal matches | API score checks and UI discovery |
| F4 | Exchange private messages, refresh automatically and preserve history | Browser polling and API restart and isolation |
| F5 | Request a future lesson, accept, reject or cancel with role checks | API transitions and browser booking |
| F6 | Reserve half-hour units within available funds, require both confirmations, settle exactly once | API reservation and concurrent requests, UI balances |
| F7 | Publish one scored review with feedback per participant per completed lesson | API eligibility and browser profile |
| F8 | Initialize storage and seed 20 fictional accounts repeatedly without duplication | Two seeds and database count |

## Non-functional requirements

- Security. Store salted password hashes and session digests. Enforce input limits and permissions on the server. Bind SQL values. Test forged identity and outsider requests.
- Integrity. Preserve total credits across settlement. Prevent negative balances, duplicate transfers and orphan references using transactions and database constraints.
- Usability. Provide English labels, keyboard-operable forms, visible feedback and responsive navigation. Check desktop and narrow mobile widths.
- Responsiveness. Poll active conversations every two seconds, threads every 2.5 seconds and exchanges every four seconds. These are scheduling intervals, not latency guarantees.
- Portability and maintainability. Use local SQLite and a locked npm dependency tree. Keep database setup, HTTP logic, presentation and repeatable tests separate. Require no remote credentials.

## Architecture

```mermaid
flowchart LR
  A[Student browser] --> B[React hash routes and Tailwind]
  B -->|JSON and session cookie| C[Express REST router]
  C --> D[Authentication and validation]
  D --> E[Profiles and matching]
  D --> F[Conversations]
  D --> G[Lessons and reviews]
  E --> H[(Local SQLite)]
  F --> H
  G -->|Immediate transaction| H
  I[Vite middleware or dist files] --> A
```

## Entity relationships

```mermaid
erDiagram
 USERS ||--o{ SESSIONS : owns
 USERS ||--o{ SKILLS : lists
 USERS ||--o{ MESSAGES : sends
 USERS ||--o{ MESSAGES : receives
 USERS ||--o{ LESSONS : learns
 USERS ||--o{ LESSONS : teaches
 LESSONS ||--o| TRANSFERS : settles
 LESSONS ||--o{ REVIEWS : allows
 USERS ||--o{ REVIEWS : writes
 USERS ||--o{ REVIEWS : receives
 USERS {
 int id PK
 string email UK
 string password
 string name
 string bio
 int units
 }
 SESSIONS {
 string token PK
 int user FK
 int expires
 }
 SKILLS {
 int user PK,FK
 string kind PK
 string name PK
 string category
 }
 MESSAGES {
 int id PK
 int sender FK
 int recipient FK
 string body
 int created
 }
 LESSONS {
 int id PK
 int teacher FK
 int learner FK
 string skill
 int starts
 int units
 string status
 int teacherDone
 int learnerDone
 }
 TRANSFERS {
 int lesson PK,FK
 int created
 }
 REVIEWS {
 int lesson PK,FK
 int reviewer PK,FK
 int target FK
 int stars
 string feedback
 }
```

## UML use cases (PlantUML source)

```plantuml
@startuml
left to right direction
actor Visitor
actor Member
actor Learner
actor Teacher
Member <|-- Learner
Member <|-- Teacher
rectangle SkillSwap {
 Visitor -- (Register or sign in)
 Member -- (Edit profile and skills)
 Member -- (Discover compatible partners)
 Member -- (Message partner)
 Member -- (Sign out)
 Learner -- (Request lesson)
 (Request lesson) ..> (Reserve credits) : <<include>>
 Teacher -- (Accept or reject)
 Learner -- (Cancel eligible lesson)
 Teacher -- (Cancel eligible lesson)
 Learner -- (Confirm completion)
 Teacher -- (Confirm completion)
 (Settle credits) ..> (Confirm completion) : <<extend>> [second confirmation]
 Member -- (Review completed lesson)
}
@enduml
```

## UML sequence for a successful exchange

```mermaid
sequenceDiagram
 actor L as Learner
 participant API as Express
 participant DB as SQLite
 actor T as Teacher
 L->>API: Request offered skill and time
 API->>DB: Lock, check available units, insert pending, commit
 alt Insufficient balance
 DB-->>API: Roll back
 API-->>L: 409 conflict
 else Reserved
 API-->>L: 201 created
 T->>API: Accept as assigned teacher
 API->>DB: Update pending to accepted
 L->>API: Confirm completion
 API->>DB: Record learner flag
 T->>API: Confirm completion
 API->>DB: Begin immediate, check role and state
 API->>DB: Set flag, insert unique transfer
 API->>DB: Debit, credit, complete and commit
 API-->>T: Success
 L->>API: Review teacher
 API->>DB: Verify completion, insert unique review
 end
```

## Message privacy sequence

```mermaid
sequenceDiagram
 actor A as Sender
 participant API as Express
 participant DB as SQLite
 actor B as Recipient
 A->>API: POST message to B
 API->>DB: Resolve sender from session and insert
 API-->>A: Created
 loop While chat is open
 B->>API: GET messages with A
 API->>DB: Fetch A to B or B to A using authenticated B
 DB-->>API: Ordered messages
 API-->>B: Conversation
 end
```
