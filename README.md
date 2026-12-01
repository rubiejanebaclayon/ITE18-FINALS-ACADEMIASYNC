# AcademiaSync Backend

**AcademiaSync: Academic Management Platform**

A role-based academic management backend developed for **ITE 18 – Application Development and Emerging Technologies**, BSIT–AIEM1, Caraga State University.

Built using NestJS, TypeScript, PostgreSQL, and Prisma ORM, AcademiaSync provides a centralized RESTful API for managing academic accounts, courses, faculty-supervised enrollments, coursework, submissions, grading, Course Outcome (CO) attainment, and academic communication.

This repository contains the backend implementation only. It does not include a frontend application.

---

## 1. Project Overview

AcademiaSync is designed to streamline academic coordination among students, instructors, and administrators.

It addresses common academic workflow problems, including fragmented enrollment records, assignment distribution, submission tracking, revision history, academic performance monitoring, and student-instructor communication.

The backend follows a modular, layered architecture with a versioned REST API under `/api/v1`.

### Core Objectives

- Provide a centralized academic management backend.
- Implement a normalized 14-table relational database.
- Support three user roles: ADMIN, INSTRUCTOR, and STUDENT.
- Secure protected endpoints through JWT authentication and role-based access control.
- Manage courses, modules, announcements, enrollments, assignments, and rubrics.
- Track submissions, resubmissions, attachments, grading, and submission histories.
- Record and calculate formative Course Outcome attainment.
- Record enrollment-level final grades, including numerical grades and INC status.
- Provide structured academic messaging.
- Support API documentation, automated testing, and deployment preparation.

---

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Backend Framework | NestJS |
| Programming Language | TypeScript |
| Database | PostgreSQL |
| ORM | Prisma ORM |
| Authentication | JWT and Refresh Tokens |
| Password Hashing | Argon2id |
| Authorization | Role-Based Access Control (RBAC) |
| API Documentation | Swagger / OpenAPI |
| Testing | Jest and Supertest |
| Package Manager | npm |
| Deployment Target | Render |

---

## 3. User Roles and Permissions

AcademiaSync implements three primary roles.

### ADMIN — Administrator

- Manage user accounts and role assignments.
- Create and manage courses.
- Oversee course modules and announcements.
- Monitor and manage student enrollments.
- Access academic records and oversee grading workflows.
- Manage system-level academic operations.
- Communicate with instructors and students.

### INSTRUCTOR — Faculty-in-Charge

- Manage assigned courses.
- Create and organize course modules.
- Publish course announcements.
- Define Course Outcomes and attainment thresholds.
- Review and approve or reject enrollment requests for assigned courses.
- Create assignments and rubric criteria.
- Review student submissions and submission histories.
- Record scores, feedback, and grading results.
- Review Course Outcome attainment.
- Communicate with enrolled students and administrators.

### STUDENT

- Register and manage their own profile.
- Request enrollment in available courses.
- View enrollment status.
- Access authorized course modules and announcements.
- View assignments, rubrics, and Course Outcomes.
- Submit and resubmit coursework.
- Track submission status and revision history.
- View scores, feedback, and CO attainment.
- View their enrollment-level final grade.
- Communicate with instructors and administrators.

Access is restricted through authentication, role permissions, and service-level ownership checks.

---

## 4. Database Design — 14 Relational Tables

The database follows the normalized 14-table design documented in the AcademiaSync project paper.

| No. | Table | Purpose |
|---:|---|---|
| 1 | `users` | Stores user accounts, credentials, and assigned roles. |
| 2 | `profiles` | Stores additional user profile information. |
| 3 | `refresh_tokens` | Stores hashed refresh-token records and session information. |
| 4 | `courses` | Stores course information and instructor assignments. |
| 5 | `course_modules` | Organizes course learning modules. |
| 6 | `course_announcements` | Stores course-related announcements. |
| 7 | `course_outcomes` | Defines Course Outcomes and target attainment percentages. |
| 8 | `enrollments` | Records student enrollment requests, approval status, and enrollment-level final grades. |
| 9 | `assignments` | Stores coursework associated with courses, modules, and Course Outcomes. |
| 10 | `assignment_rubrics` | Stores assignment assessment criteria. |
| 11 | `submissions` | Stores student submission records, scores, and feedback. |
| 12 | `submission_attachments` | Stores external attachment references associated with submissions. |
| 13 | `submission_histories` | Maintains chronological submission and grading history records. |
| 14 | `messages` | Stores direct messages between authorized users. |

The database uses PostgreSQL foreign keys, relationships, uniqueness constraints, indexes, and Prisma schema definitions to maintain data integrity.

The Prisma schema is located at:

`prisma/schema.prisma`

---

## 5. Core Backend Functionalities

### 5.1 Authentication and Account Management

- Student registration.
- User login and logout.
- JWT access-token issuance.
- Refresh-token rotation and revocation.
- Argon2id password hashing.
- Authenticated user profile retrieval.
- Role-based account management.

Public registration creates STUDENT accounts. Administrative account provisioning is used for other privileged roles.

### 5.2 Course and Enrollment Management

- Course creation and retrieval.
- Instructor assignment.
- Course module management.
- Course announcement publishing and retrieval.
- Course Outcome definition.
- Student enrollment requests.
- Faculty-in-charge enrollment approval and rejection.
- Enrollment status management.

### 5.3 Assignment and Rubric Management

- Assignment creation and retrieval.
- Course Outcome mapping.
- Course module association.
- Maximum score and passing-score validation.
- Rubric criteria management.
- Assignment due-date validation.

### 5.4 Submission and Grading Management

- Student coursework submission.
- Eligible resubmission.
- Submission status tracking.
- External attachment references.
- Instructor grading and feedback.
- Submission revision and grading history.
- Submission ownership verification.

Submission histories preserve chronological records of relevant submission and grading events.

### 5.5 Course Outcome Attainment

AcademiaSync supports formative academic performance monitoring through Course Outcome attainment calculations.

The system evaluates student performance against the assignments associated with each Course Outcome.

The calculation uses:

`CO Attainment (%) = (Earned Points / Possible Points) × 100`

The result is compared with the Course Outcome's configured target percentage.

When assignments exist but none have been graded, attainment is reported as 0%, with a numerical performance grade of 5.00 and an unmet attainment status. When no assignments exist, the attainment percentage is unavailable.

### 5.6 Enrollment-Level Final Grade Recording

The enrollment service includes `setFinalGrade()` for recording a student's final grade for an enrollment.

Supported functionality includes:

- Numerical final grades from 1.00 to 5.00.
- INC (Incomplete) status.
- Grade remarks.
- Grader identification.
- Grading timestamp.
- Validation of grade values and status.
- Prevention of overwriting an already recorded final grade.

This functionality records enrollment-level final grade information. It does not provide GWA/GPA computation or registrar transcript generation.

### 5.7 Academic Messaging

The messaging module supports authenticated communication among students, instructors, and administrators.

Implemented functionality includes:

- Sending direct messages.
- Retrieving authorized messages.
- Viewing message details.
- Marking received messages as read.
- Restricting access according to sender, recipient, role, and course context.

Real-time chat and WebSocket notifications are not included.

---

## 6. System Architecture

AcademiaSync follows a modular, layered NestJS architecture.

The request-processing workflow is:

1. A client sends an HTTP request to the REST API.
2. NestJS routes the request to the appropriate controller.
3. DTOs and validation pipes validate incoming data.
4. Authentication guards verify JWT credentials.
5. Role guards and service-level checks enforce authorization and resource ownership.
6. Services execute the applicable academic business rules.
7. Prisma ORM communicates with PostgreSQL.
8. The API returns a JSON response with the appropriate HTTP status code.

### Main Backend Modules

- `AuthModule`
- `UsersModule`
- `CoursesModule`
- `EnrollmentsModule`
- `AssignmentsModule`
- `SubmissionsModule`
- `MessagesModule`
- `PrismaModule`

The implementation also uses profile-related functionality within the relevant user and course workflows.

---

## 7. API Documentation and Main Routes

The backend uses the following base API path:

`/api/v1`

Swagger documentation is available at:

`http://localhost:3000/api/docs`

### Main API Routes

| Module | Endpoint | Purpose |
|---|---|---|
| Authentication | `/api/v1/auth/register` | Student registration |
| Authentication | `/api/v1/auth/login` | User login |
| Authentication | `/api/v1/auth/refresh` | Refresh-token rotation |
| Authentication | `/api/v1/auth/logout` | Session revocation |
| Authentication | `/api/v1/auth/me` | Retrieve authenticated user |
| Users | `/api/v1/users` | User account management |
| Profiles | `/api/v1/profiles/:userId` | Profile retrieval and management |
| Courses | `/api/v1/courses` | Course management |
| Modules | `/api/v1/courses/:courseId/modules` | Course module management |
| Announcements | `/api/v1/courses/:courseId/announcements` | Course announcements |
| Course Outcomes | `/api/v1/courses/:courseId/outcomes` | Course Outcome management |
| Enrollments | `/api/v1/enrollments` | Enrollment management |
| Final Grades | `/api/v1/enrollments/:id/final-grade` | Enrollment-level final grade recording |
| Assignments | `/api/v1/courses/:courseId/assignments` | Assignment management |
| Submissions | `/api/v1/assignments/:id/submissions` | Submission management |
| Histories | `/api/v1/submissions/:id/histories` | Submission history retrieval |
| Grading | `/api/v1/submissions/:id/grade` | Submission grading |
| CO Attainment | `/api/v1/courses/:courseId/students/:id/co-attainment` | Student CO attainment |
| Messages | `/api/v1/messages` | Academic messaging |

Protected endpoints require appropriate authentication and authorization.

---

## 8. Requirements

- Node.js 20 or later
- npm
- PostgreSQL 14 or later
- Git
- PowerShell (for the Windows commands below)

---

## 9. Installation and Setup

### Step 1 — Clone the repository

```powershell
git clone -b backend https://github.com/rubiejanebaclayon/ITE18-FINALS-ACADEMIASYNC.git
```

Open the project directory:

```powershell
cd ITE18-FINALS-ACADEMIASYNC
```

### Step 2 — Install dependencies

```powershell
npm install
```

### Step 3 — Configure environment variables

Create a local environment file:

```powershell
Copy-Item .env.example .env
```

Open the file:

```powershell
notepad .env
```

Configure the required values:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/academiasync?schema=public"
JWT_ACCESS_SECRET="your-long-random-secret-at-least-32-characters"
JWT_ACCESS_EXPIRES_IN="15m"
REFRESH_TOKEN_DAYS="7"
PORT=3000
NODE_ENV=development
```

Replace the placeholder values with your own local database credentials and secrets.

**Important:** Never upload `.env` or share actual database passwords, JWT secrets, or other credentials. Only `.env.example` belongs in the repository.

### Step 4 — Create the PostgreSQL database

Using pgAdmin:

1. Open pgAdmin.
2. Connect to your PostgreSQL server.
3. Right-click **Databases**.
4. Select **Create → Database**.
5. Enter `academiasync`.
6. Save.

Alternatively, use:

```sql
CREATE DATABASE academiasync;
```

### Step 5 — Generate Prisma Client

```powershell
npx prisma generate
```

### Step 6 — Apply database migrations

```powershell
npx prisma migrate dev --name init
```

This applies the database schema and creates the required tables.

### Step 7 — Seed the initial administrator

```powershell
npm run prisma:seed
```

Development seed account:

- Email: `admin@academiasync.local`
- Password: `ChangeMe123!`

This is a development-only credential. Change it before a shared demonstration and never use it in production.

### Step 8 — Start the backend

```powershell
npm run start:dev
```

Expected addresses:

```text
AcademiaSync API running at http://localhost:3000/api/v1
Swagger documentation: http://localhost:3000/api/docs
```

Open Swagger in your browser:

`http://localhost:3000/api/docs`

---

## 10. Testing and Verification

AcademiaSync uses Jest and Supertest for automated unit and end-to-end testing.

### Run the unit tests

```powershell
npm test -- --runInBand
```

### Run the end-to-end tests

```powershell
npm run test:e2e -- --runInBand
```

### Build the application

```powershell
npm run build
```

### Verified Test Results

The current backend implementation successfully passed:

| Test Category | Test Suites | Tests Passed |
|---|---:|---:|
| Unit Tests | 5 | 109 |
| End-to-End Tests | 6 | 94 |
| **Total** | **11** | **203** |

The TypeScript/NestJS production build also completed successfully.

Test coverage includes authentication, refresh-token handling, role restrictions, course workflows, enrollment management, submissions, grading, and Course Outcome attainment.

---

## 11. Useful Development Commands

```powershell
# Install dependencies
npm install

# Start development server
npm run start:dev

# Build the application
npm run build

# Run unit tests
npm test

# Run unit tests sequentially
npm test -- --runInBand

# Run E2E tests
npm run test:e2e

# Generate Prisma Client
npx prisma generate

# Apply development migrations
npx prisma migrate dev

# Open Prisma Studio
npx prisma studio

# Validate Prisma schema
npx prisma validate
```

---

## 12. Security and Data Privacy

AcademiaSync incorporates several security practices:

- Argon2id password hashing.
- JWT-based authentication.
- Hashed and revocable refresh tokens.
- Refresh-token rotation.
- Role-based authorization.
- Service-level resource ownership checks.
- Request validation through NestJS ValidationPipe and DTOs.
- Parameterized database access through Prisma ORM.
- Environment-based secret management.
- Restricted access to student academic records and private messages.

The project follows the principles of the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).

Development and testing should use synthetic student and faculty records.

Submission attachments are represented through external storage references rather than storing raw file binaries in PostgreSQL.

---

## 13. Scope and Limitations

### Included

- User registration, authentication, and profile management.
- Three-role authorization.
- Course, module, and announcement management.
- Faculty-supervised enrollment.
- Course Outcome management and formative attainment tracking.
- Assignment and rubric management.
- Student submissions and resubmissions.
- Submission attachments and chronological histories.
- Instructor grading and feedback.
- Enrollment-level final grade recording, including numerical grades and INC.
- Direct academic messaging.
- Swagger API documentation.
- Automated unit and end-to-end testing.

### Not Included

- GWA/GPA computation.
- Registrar transcript generation.
- Attendance management.
- Complete institutional student information system functionality.
- WebSocket-based real-time notifications or live chat.
- Video conferencing.
- Payment processing.
- Automated plagiarism detection.
- Advanced learning analytics.
- Third-party LMS integration.

AcademiaSync is an academic backend project and prototype. Further security auditing, institutional review, operational monitoring, backup and recovery testing, and deployment hardening are required before production use with real student data.

---

## 14. Deployment

The backend is prepared for deployment using a hosting provider such as Render.

General deployment process:

1. Create a managed PostgreSQL database.
2. Create a Web Service connected to the GitHub repository.
3. Select the `backend` branch.
4. Configure the backend root directory if required by the hosting setup.
5. Set the build command:

```bash
npm install && npx prisma generate && npm run build
```

6. Set the start command:

```bash
npx prisma migrate deploy && npm run start:prod
```

7. Configure the required environment variables in the hosting dashboard:

```text
DATABASE_URL
JWT_ACCESS_SECRET
JWT_ACCESS_EXPIRES_IN
REFRESH_TOKEN_DAYS
NODE_ENV
PORT
```

8. Configure HTTPS.
9. Verify database connectivity, migrations, authentication, and protected routes.
10. Configure appropriate database backups and recovery procedures.

Never commit production credentials or secrets to GitHub.

---

## 15. Repository Information

**Repository:** [ITE18-FINALS-ACADEMIASYNC](https://github.com/rubiejanebaclayon/ITE18-FINALS-ACADEMIASYNC)

**Branch:** `backend`

**Project:** AcademiaSync — Academic Management Platform

**Course:** ITE 18 – Application Development and Emerging Technologies

**Section:** BSIT – AIEM1

**Institution:** Caraga State University

**Academic Year:** 2026–2027

**Project Contributors:**
- Sheina Mae P. Atillo
- Rubie Jane H. Baclayon

---

*AcademiaSync — A Role-Based Academic Management Backend for Students, Instructors, and Administrators.*
