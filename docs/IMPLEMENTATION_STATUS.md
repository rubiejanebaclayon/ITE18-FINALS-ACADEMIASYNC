# Implementation status and verification checklist

This starter includes the complete 14-model Prisma schema and an initial runnable implementation of the documented API workflows. It is not yet a production-certified system.

## Included route coverage

| Area | Routes |
|---|---|
| Authentication | register, login, refresh, logout, me |
| Users/profiles | list users, provision account, get profile, update profile |
| Courses | list, create, modules list/create, announcements list/create, outcomes list/create |
| Enrollments | list, request, approve/reject/drop |
| Assignments | list/create with rubric criteria |
| Submissions | submit, resubmit, histories, grade/return, CO attainment |
| Messages | list, send |

## Required before final submission / production

- [ ] Add strict DTO classes to every route; several scaffold routes currently accept `any`.
- [ ] Add account activation/deactivation endpoint and administrative update endpoints if required by the instructor.
- [ ] Add message read-status update endpoint and enforce recipient-only read access.
- [ ] Add full CRUD/update endpoints for courses, modules, announcements, outcomes, assignments and rubrics where required.
- [ ] Verify every role/resource combination using separate ADMIN, INSTRUCTOR and STUDENT accounts.
- [ ] Add PostgreSQL CHECK constraints for sequence order, scores, percentages, and weights using a custom migration.
- [ ] Revisit the CO aggregation definition with the project adviser; the current calculation sums graded assignment points for each outcome.
- [ ] Add rate limiting, refresh-token reuse detection, token-family revocation and password policy.
- [ ] Add complete unit and E2E tests for every documented endpoint.
- [ ] Add attachment URL allow-list / storage policy and message abuse controls.
- [ ] Conduct security review and privacy/retention review before using real student records.

## Schema count

The Prisma schema defines exactly these 14 main models:

1. User (`users`)
2. Profile (`profiles`)
3. RefreshToken (`refresh_tokens`)
4. Course (`courses`)
5. CourseModule (`course_modules`)
6. CourseAnnouncement (`course_announcements`)
7. CourseOutcome (`course_outcomes`)
8. Enrollment (`enrollments`)
9. Assignment (`assignments`)
10. AssignmentRubric (`assignment_rubrics`)
11. Submission (`submissions`)
12. SubmissionAttachment (`submission_attachments`)
13. SubmissionHistory (`submission_histories`)
14. Message (`messages`)

Prisma migrations and generated Prisma Client are created locally when you run the setup commands; they are not pre-generated in this ZIP.
