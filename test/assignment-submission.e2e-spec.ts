
import { Test } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import * as argon2 from 'argon2';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Assignment and Submission Workflow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueId = randomUUID();
  const password = 'Assignment-E2E-Test123!';
  const courseCode = `ASG-${uniqueId.slice(0, 8)}`;

  const accounts = [
    {
      email: `assignment-admin-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'Assignment',
      lastName: 'Admin',
    },
    {
      email: `assignment-instructor-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Assigned',
      lastName: 'Instructor',
    },
    {
      email: `assignment-other-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Other',
      lastName: 'Instructor',
    },
    {
      email: `assignment-student-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'Assignment',
      lastName: 'Student',
    },
  ] as const;

  let adminToken: string;
  let instructorToken: string;
  let otherInstructorToken: string;
  let studentToken: string;

  let instructorUserId: number;
  let studentUserId: number;

  let courseId: number;
  let outcomeId: number;
  let submissionId: number;

  const assignmentIds: number[] = [];

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  const assignmentPayload = (title: string, dueDate: string) => ({
    coId: outcomeId,
    title,
    category: 'ACTIVITY',
    maxScore: 100,
    passingScore: 75,
    weightPercentage: 30,
    dueDate,
    rubrics: [
      {
        criterionTitle: 'Technical Accuracy',
        criterionDesc: 'Correctness and completeness.',
        maxPoints: 100,
        weightPct: 100,
      },
    ],
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );

    prisma = moduleRef.get(PrismaService);
    await app.init();

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    const userIds: Record<string, number> = {};

    for (const account of accounts) {
      const user = await prisma.user.create({
        data: {
          email: account.email,
          passwordHash,
          role: account.role,
          isActive: true,
          profile: {
            create: {
              firstName: account.firstName,
              lastName: account.lastName,
            },
          },
        },
      });

      userIds[account.email] = user.id;
    }

    instructorUserId = userIds[accounts[1].email];
    studentUserId = userIds[accounts[3].email];

    const login = async (email: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(201);

      return response.body.accessToken;
    };

    adminToken = await login(accounts[0].email);
    instructorToken = await login(accounts[1].email);
    otherInstructorToken = await login(accounts[2].email);
    studentToken = await login(accounts[3].email);

    // Create a temporary course through the API.
    const courseResponse = await request(app.getHttpServer())
      .post('/api/v1/courses')
      .set(auth(instructorToken))
      .send({
  courseCode,
  title: 'Assignment E2E Test Course',
  description: 'Temporary course for assignment testing.',
  instructorId: instructorUserId,
})
      .expect(201);

    courseId = courseResponse.body.id;

    // Create a course outcome through the API.
    const outcomeResponse = await request(app.getHttpServer())
      .post(`/api/v1/courses/${courseId}/outcomes`)
      .set(auth(instructorToken))
      .send({
        coCode: 'E2E-CO1',
        description: 'Demonstrate understanding of the test subject.',
        targetPct: 60,
      })
      .expect(201);

    outcomeId = outcomeResponse.body.id;

    // Request and approve the temporary student's enrollment.
    const enrollmentResponse = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set(auth(studentToken))
      .send({ courseId })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/enrollments/${enrollmentResponse.body.id}/approve`)
      .set(auth(instructorToken))
      .send({ status: 'APPROVED' })
      .expect(200);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        if (assignmentIds.length > 0) {
          // Remove submission records belonging to these test assignments.
          // Their histories and attachments are configured to cascade.
          await prisma.submission.deleteMany({
            where: {
              assignmentId: { in: assignmentIds },
            },
          });

          await prisma.assignmentRubric.deleteMany({
            where: {
              assignmentId: { in: assignmentIds },
            },
          });

          await prisma.assignment.deleteMany({
            where: {
              id: { in: assignmentIds },
            },
          });
        }

        if (courseId) {
          await prisma.courseOutcome.deleteMany({
            where: { courseId },
          });

          await prisma.courseModule.deleteMany({
            where: { courseId },
          });

          await prisma.enrollment.deleteMany({
            where: { courseId },
          });

          await prisma.course.deleteMany({
            where: { id: courseId },
          });
        }

        // Delete only the temporary accounts created by this suite.
        await prisma.user.deleteMany({
          where: {
            email: {
              in: accounts.map((account) => account.email),
            },
          },
        });
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  describe('Assignment creation and access', () => {
    it('should allow the assigned instructor to create an assignment', async () => {
      const dueDate = new Date(
        Date.now() + 24 * 60 * 60 * 1000,
      ).toISOString();

      const response = await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(instructorToken))
        .send(assignmentPayload('E2E Main Assignment', dueDate))
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.title).toBe('E2E Main Assignment');

      assignmentIds.push(response.body.id);
      submissionId = 0;
    });

    it('should reject a student from creating an assignment', async () => {
      const dueDate = new Date(
        Date.now() + 24 * 60 * 60 * 1000,
      ).toISOString();

      await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(studentToken))
        .send(assignmentPayload('Unauthorized Assignment', dueDate))
        .expect(403);
    });

    it('should reject an unassigned instructor from creating an assignment', async () => {
      const dueDate = new Date(
        Date.now() + 24 * 60 * 60 * 1000,
      ).toISOString();

      await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(otherInstructorToken))
        .send(assignmentPayload('Unauthorized Assignment', dueDate))
        .expect(403);
    });

    it('should allow the enrolled student to list course assignments', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(studentToken))
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(
        response.body.some(
          (assignment: any) =>
            assignment.title === 'E2E Main Assignment',
        ),
      ).toBe(true);
    });
  });

  describe('Student submissions', () => {
    it('should allow the student to submit an assignment with an attachment', async () => {
      const assignment = await prisma.assignment.findFirstOrThrow({
        where: {
          courseId,
          title: 'E2E Main Assignment',
        },
      });

      const response = await request(app.getHttpServer())
        .post(`/api/v1/assignments/${assignment.id}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/submissions/e2e-main.pdf',
          attachments: [
            {
              fileName: 'supporting-file.pdf',
              fileUrl: 'https://example.com/files/e2e-support.pdf',
              fileType: 'application/pdf',
            },
          ],
        })
        .expect(201);

      expect(response.body.submissionStatus).toBe('SUBMITTED');
      expect(response.body.studentId).toBe(studentUserId);
      expect(response.body.assignmentId).toBe(assignment.id);

      submissionId = response.body.id;
    });

    it('should reject a duplicate initial submission with a conflict response', async () => {
      const assignment = await prisma.assignment.findFirstOrThrow({
        where: {
          courseId,
          title: 'E2E Main Assignment',
        },
      });

      await request(app.getHttpServer())
        .post(`/api/v1/assignments/${assignment.id}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/submissions/e2e-duplicate.pdf',
        })
        .expect(409);
    });

    it('should reject a student from grading a submission', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/submissions/${submissionId}/grade`)
        .set(auth(studentToken))
        .send({
          status: 'GRADED',
          rawScore: 90,
        })
        .expect(403);
    });

    it('should reject an unassigned instructor from grading a submission', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/submissions/${submissionId}/grade`)
        .set(auth(otherInstructorToken))
        .send({
          status: 'GRADED',
          rawScore: 90,
        })
        .expect(403);
    });
  });


  describe('Returned work and resubmission', () => {
    it('should allow the assigned instructor to return a submission', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/submissions/${submissionId}/grade`)
        .set(auth(instructorToken))
        .send({
          status: 'RETURNED',
          feedback: 'Please improve your explanation and resubmit.',
          remarks: 'Revision required.',
        })
        .expect(200);

      expect(response.body.submissionStatus).toBe('RETURNED');
    });

    it('should allow the student to resubmit returned work and preserve attachments', async () => {
      const assignment = await prisma.assignment.findFirstOrThrow({
        where: {
          courseId,
          title: 'E2E Main Assignment',
        },
      });

      const response = await request(app.getHttpServer())
        .patch(`/api/v1/assignments/${assignment.id}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/submissions/e2e-revised.pdf',
          attachments: [
            {
              fileName: 'new-supporting-file.pdf',
              fileUrl: 'https://example.com/files/e2e-new-support.pdf',
              fileType: 'application/pdf',
            },
          ],
        })
        .expect(200);

      expect(response.body.submissionStatus).toBe('SUBMITTED');
      expect(response.body.id).toBe(submissionId);

      // Verify original and new attachment records in the database.
      const attachments = await prisma.submissionAttachment.findMany({
        where: {
          submissionId,
        },
      });

      expect(attachments).toHaveLength(2);

      expect(attachments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fileName: 'supporting-file.pdf',
            fileUrl: 'https://example.com/files/e2e-support.pdf',
          }),
          expect.objectContaining({
            fileName: 'new-supporting-file.pdf',
            fileUrl: 'https://example.com/files/e2e-new-support.pdf',
          }),
        ]),
      );
    });

    it('should allow the instructor to grade the resubmitted work', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/submissions/${submissionId}/grade`)
        .set(auth(instructorToken))
        .send({
          status: 'GRADED',
          rawScore: 85,
          feedback: 'Good work. The revised explanation is clear.',
          remarks: 'Accepted.',
        })
        .expect(200);

      expect(response.body.submissionStatus).toBe('GRADED');
      expect(Number(response.body.rawScore)).toBe(85);
      expect(response.body.performanceStatus).toBe('PASSED');
      expect(response.body.gradedById).toBe(instructorUserId);
    });

    it('should provide the student with their submission history', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/submissions/${submissionId}/histories`)
        .set(auth(studentToken))
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(4);
    });
  });


  describe('Late submissions and score validation', () => {
    it('should mark a submission as LATE when submitted after the deadline', async () => {
      const pastDueDate = new Date(
        Date.now() - 60 * 60 * 1000,
      ).toISOString();

      const assignmentResponse = await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(instructorToken))
        .send(assignmentPayload('E2E Late Assignment', pastDueDate))
        .expect(201);

      const lateAssignmentId = assignmentResponse.body.id;
      assignmentIds.push(lateAssignmentId);

      const response = await request(app.getHttpServer())
        .post(`/api/v1/assignments/${lateAssignmentId}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/submissions/e2e-late.pdf',
        })
        .expect(201);

      expect(response.body.submissionStatus).toBe('LATE');
    });

    it('should reject a score greater than the assignment maximum', async () => {
      const assignmentResponse = await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/assignments`)
        .set(auth(instructorToken))
        .send(
          assignmentPayload(
            'E2E Score Validation Assignment',
            new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          ),
        )
        .expect(201);

      const assignmentId = assignmentResponse.body.id;
      assignmentIds.push(assignmentId);

      const submissionResponse = await request(app.getHttpServer())
        .post(`/api/v1/assignments/${assignmentId}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/submissions/e2e-score.pdf',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/api/v1/submissions/${submissionResponse.body.id}/grade`)
        .set(auth(instructorToken))
        .send({
          status: 'GRADED',
          rawScore: 101,
        })
        .expect(400);
    });
  });

  // ==========================================
  // COURSE OUTCOME ATTAINMENT TESTS
  // ==========================================
  describe('Course Outcome Attainment', () => {
    let attainedOutcomeCode: string;
    let partialOutcomeCode: string;
    let ungradedOutcomeCode: string;

    beforeAll(async () => {
      // Create three separate Course Outcomes.
      const createOutcome = async (coCode: string) => {
        const response = await request(app.getHttpServer())
          .post(`/api/v1/courses/${courseId}/outcomes`)
          .set(auth(instructorToken))
          .send({
            coCode,
            description: `E2E attainment test for ${coCode}.`,
            targetPct: 60,
          })
          .expect(201);

        return response.body.id;
      };

      attainedOutcomeCode = `ATTAIN-${uniqueId.slice(0, 6)}`;
      partialOutcomeCode = `PARTIAL-${uniqueId.slice(0, 6)}`;
      ungradedOutcomeCode = `UNGRADED-${uniqueId.slice(0, 6)}`;

      const attainedOutcomeId = await createOutcome(
        attainedOutcomeCode,
      );

      const partialOutcomeId = await createOutcome(
        partialOutcomeCode,
      );

      const ungradedOutcomeId = await createOutcome(
        ungradedOutcomeCode,
      );

      // Create assignments under the corresponding outcomes.
      const createTestAssignment = async (
        coId: number,
        title: string,
      ) => {
        const response = await request(app.getHttpServer())
          .post(`/api/v1/courses/${courseId}/assignments`)
          .set(auth(instructorToken))
          .send({
            ...assignmentPayload(
              title,
              new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            ),
            coId,
          })
          .expect(201);

        assignmentIds.push(response.body.id);

        return response.body.id;
      };

      // Outcome 1: One graded assignment, 90/100.
      const attainedAssignmentId = await createTestAssignment(
        attainedOutcomeId,
        'E2E CO Attained Assignment',
      );

      // Outcome 2: Two assignments, but only one is graded.
      const partialGradedAssignmentId = await createTestAssignment(
        partialOutcomeId,
        'E2E CO Partial Graded Assignment',
      );

      await createTestAssignment(
        partialOutcomeId,
        'E2E CO Partial Ungraded Assignment',
      );

      // Outcome 3: One assignment with no student submission.
      await createTestAssignment(
        ungradedOutcomeId,
        'E2E CO No Submission Assignment',
      );

      // Submit and grade the first assignment.
      const attainedSubmission = await request(app.getHttpServer())
        .post(`/api/v1/assignments/${attainedAssignmentId}/submissions`)
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/e2e-attained.pdf',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(
          `/api/v1/submissions/${attainedSubmission.body.id}/grade`,
        )
        .set(auth(instructorToken))
        .send({
          status: 'GRADED',
          rawScore: 90,
          feedback: 'Good performance.',
        })
        .expect(200);

      // Submit and grade only one assignment under the partial outcome.
      const partialSubmission = await request(app.getHttpServer())
        .post(
          `/api/v1/assignments/${partialGradedAssignmentId}/submissions`,
        )
        .set(auth(studentToken))
        .send({
          contentUrl: 'https://example.com/e2e-partial.pdf',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(
          `/api/v1/submissions/${partialSubmission.body.id}/grade`,
        )
        .set(auth(instructorToken))
        .send({
          status: 'GRADED',
          rawScore: 80,
          feedback: 'Satisfactory performance.',
        })
        .expect(200);
    });

    it('should calculate attained CO percentage correctly', async () => {
      const response = await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(studentToken))
        .expect(200);

      const outcome = response.body.outcomes.find(
        (item: any) => item.co_code === attainedOutcomeCode,
      );

      expect(outcome).toBeDefined();
      expect(Number(outcome.points_earned)).toBe(90);
      expect(Number(outcome.points_possible)).toBe(100);
      expect(Number(outcome.co_score_pct)).toBe(90);
      expect(Number(outcome.numerical_grade)).toBe(1.5);
      expect(outcome.attained).toBe(true);
    });

    it('should include ungraded assignments in possible points', async () => {
      const response = await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(studentToken))
        .expect(200);

      const outcome = response.body.outcomes.find(
        (item: any) => item.co_code === partialOutcomeCode,
      );

      expect(outcome).toBeDefined();
      expect(Number(outcome.points_earned)).toBe(80);
      expect(Number(outcome.points_possible)).toBe(200);
      expect(Number(outcome.co_score_pct)).toBe(40);
      expect(outcome.attained).toBe(false);
    });

    it('should report zero attainment when no assignment has been graded', async () => {
      const response = await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(studentToken))
        .expect(200);

      const outcome = response.body.outcomes.find(
        (item: any) => item.co_code === ungradedOutcomeCode,
      );

      expect(outcome).toBeDefined();
      expect(Number(outcome.points_earned)).toBe(0);
      expect(Number(outcome.points_possible)).toBe(100);
      expect(Number(outcome.co_score_pct)).toBe(0);
      expect(outcome.attained).toBe(false);
    });

    it('should allow the assigned instructor to view CO attainment', async () => {
      await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(instructorToken))
        .expect(200);
    });

    it('should allow the admin to view CO attainment', async () => {
      await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(adminToken))
        .expect(200);
    });

    it('should reject an unassigned instructor from viewing CO attainment', async () => {
      await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${studentUserId}/co-attainment`,
        )
        .set(auth(otherInstructorToken))
        .expect(403);
    });

    it('should prevent a student from viewing another user attainment', async () => {
      await request(app.getHttpServer())
        .get(
          `/api/v1/courses/${courseId}/students/${instructorUserId}/co-attainment`,
        )
        .set(auth(studentToken))
        .expect(403);
    });
  });
});
