# AcademiaSync Backend

NestJS + TypeScript + PostgreSQL + Prisma backend for the ITE 18 AcademiaSync Academic Management Platform.

This repository contains the backend only. It does not include a frontend.

## Included

- 14 Prisma relational models matching the documented table names
- Three roles: `ADMIN`, `INSTRUCTOR`, `STUDENT`
- Student registration, login, JWT access tokens, hashed refresh tokens, rotation and logout
- Role guards and service-level ownership checks in the implemented workflows
- Courses, modules, announcements, Course Outcomes and enrollments
- Assignments and rubric criteria
- Submissions, attachment references, append-only histories, grading and CO attainment
- Direct messages
- Swagger at `/api/docs`
- Seed script and Jest E2E starter test

> Important: This is a runnable academic project starter. Review and complete the remaining production-hardening tasks listed in `docs/IMPLEMENTATION_STATUS.md` before using real student data or deploying publicly. In particular, request DTOs should be made strict for every route, and the complete permission matrix should be tested with separate role accounts.

## Requirements

- Node.js 20 or later
- npm
- PostgreSQL 14 or later
- PowerShell (commands below are for Windows)

## Step 1 — Open the project folder

Extract the ZIP file. Open PowerShell in the extracted `AcademiaSync-Backend` folder.

```powershell
cd "$HOME\Desktop\AcademiaSync-Backend"
```

If you extracted it somewhere else, change the path.

## Step 2 — Install dependencies

```powershell
npm install
```

## Step 3 — Create the PostgreSQL database

Using pgAdmin:
1. Open pgAdmin and connect to your PostgreSQL server.
2. Right-click **Databases**.
3. Select **Create > Database**.
4. Enter `academiasync`.
5. Save.

Alternatively, using `psql`:

```sql
CREATE DATABASE academiasync;
```

## Step 4 — Configure environment variables

```powershell
Copy-Item .env.example .env
notepad .env
```

Replace `YOUR_PASSWORD` in `DATABASE_URL` with your PostgreSQL password. Replace `JWT_ACCESS_SECRET` with a long random secret. Save and close Notepad.

Example format:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/academiasync?schema=public"
JWT_ACCESS_SECRET="your-long-random-secret-at-least-32-characters"
JWT_ACCESS_EXPIRES_IN="15m"
REFRESH_TOKEN_DAYS="7"
PORT=3000
NODE_ENV=development
```

Do not share your `.env` file or commit it to GitHub.

## Step 5 — Generate Prisma Client and create the tables

```powershell
npx prisma generate
npx prisma migrate dev --name init
```

The migration creates the 14 main tables from `prisma/schema.prisma`.

## Step 6 — Seed the initial administrator

```powershell
npm run prisma:seed
```

Development-only seed account:

- Email: `admin@academiasync.local`
- Password: `ChangeMe123!`

Log in and change this password before any shared demo. Do not use this seed credential in production.

## Step 7 — Start the API

```powershell
npm run start:dev
```

Expected terminal message:

```text
AcademiaSync API running at http://localhost:3000/api/v1
Swagger documentation: http://localhost:3000/api/docs
```

Open Swagger:

`http://localhost:3000/api/docs`

## Step 8 — Test registration

In Swagger, use `POST /api/v1/auth/register` with:

```json
{
  "email": "student1@example.com",
  "password": "Student123!",
  "firstName": "Juan",
  "lastName": "Dela Cruz",
  "institutionalId": "2026-00001",
  "department": "CCIS",
  "programOrTitle": "BSIT"
}
```

Then use `POST /api/v1/auth/login`:

```json
{
  "email": "student1@example.com",
  "password": "Student123!"
}
```

Copy the `accessToken`, click **Authorize** in Swagger, and paste the token. Enter the token only; Swagger adds the Bearer prefix.

## Useful commands

```powershell
# Start development server
npm run start:dev

# Compile TypeScript
npm run build

# Open Prisma database browser
npx prisma studio

# Run tests
npm test

# Run E2E tests
npm run test:e2e
```

## Main routes

- Authentication: `/api/v1/auth/*`
- Users: `/api/v1/users`
- Profiles: `/api/v1/profiles/:userId`
- Courses: `/api/v1/courses`
- Modules: `/api/v1/courses/:courseId/modules`
- Announcements: `/api/v1/courses/:courseId/announcements`
- Outcomes: `/api/v1/courses/:courseId/outcomes`
- Enrollments: `/api/v1/enrollments`
- Assignments: `/api/v1/courses/:courseId/assignments`
- Submissions: `/api/v1/assignments/:id/submissions`
- Histories: `/api/v1/submissions/:id/histories`
- Grading: `/api/v1/submissions/:id/grade`
- CO attainment: `/api/v1/courses/:courseId/students/:id/co-attainment`
- Messages: `/api/v1/messages`

## Deployment

For Render:
1. Push the backend folder to a GitHub repository.
2. Create a Render PostgreSQL database.
3. Create a Render Web Service connected to the repository.
4. Set build command to `npm install && npx prisma generate && npm run build`.
5. Set start command to `npx prisma migrate deploy && npm run start:prod`.
6. Add `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `REFRESH_TOKEN_DAYS`, `NODE_ENV=production`, and `PORT` as environment variables.
7. Use HTTPS and never commit production secrets.

## Privacy and scope

Use synthetic records during development. Do not store file binaries in PostgreSQL; store secure external file URLs. TThis prototype implements enrollment-level final grade recording, including numerical grades (1.00–5.00), INC status, grade remarks, grader identity, and grading timestamp. It does not implement GWA/GPA computation, attendance, registrar transcripts, WebSockets, payments, video conferencing, plagiarism detection, or third-party LMS integration.
