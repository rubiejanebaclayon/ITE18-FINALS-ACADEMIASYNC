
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

describe('Academic Workflow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueId = randomUUID();
  const password = 'Academic-E2E-Test123!';
  const courseCodePrefix = `E2E-${uniqueId.slice(0, 8)}`;

  const accounts = [
    {
      email: `academic-admin-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'Academic',
      lastName: 'Admin',
    },
    {
      email: `academic-instructor-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Assigned',
      lastName: 'Instructor',
    },
    {
      email: `academic-other-instructor-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Other',
      lastName: 'Instructor',
    },
    {
      email: `academic-student-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'Academic',
      lastName: 'Student',
    },
  ] as const;

  let adminToken: string;
  let instructorToken: string;
  let otherInstructorToken: string;
  let studentToken: string;

  let adminUserId: number;
  let instructorUserId: number;
  let studentUserId: number;

  let instructorCourseId: number;
  let adminCourseId: number;
  let enrollmentId: number;

  const courseIds: number[] = [];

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

      if (account.role === 'ADMIN') {
        adminUserId = user.id;
      } else if (
        account.email === accounts[1].email
      ) {
        instructorUserId = user.id;
      } else if (account.role === 'STUDENT') {
        studentUserId = user.id;
      }
    }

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
  });

  afterAll(async () => {
    try {
      if (prisma) {
        // Remove only enrollment records created for these test courses.
        if (courseIds.length > 0) {
          await prisma.enrollment.deleteMany({
            where: {
              courseId: { in: courseIds },
            },
          });

          await prisma.course.deleteMany({
            where: {
              id: { in: courseIds },
            },
          });
        }

        // Remove only the temporary test accounts.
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

  describe('Course creation', () => {
    it('should allow an instructor to create their own course', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/courses')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          courseCode: `${courseCodePrefix}-INS`,
          title: 'E2E Instructor Course',
          description: 'Temporary academic workflow test course.',
          instructorId: instructorUserId,
        })
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.instructorId).toBe(instructorUserId);

      instructorCourseId = response.body.id;
      courseIds.push(instructorCourseId);
    });

    it('should allow an admin to create a course and assign an instructor', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/courses')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          courseCode: `${courseCodePrefix}-ADM`,
          title: 'E2E Admin Course',
          description: 'Temporary admin-created test course.',
          instructorId: instructorUserId,
        })
        .expect(201);

      expect(response.body.instructorId).toBe(instructorUserId);

      adminCourseId = response.body.id;
      courseIds.push(adminCourseId);
    });

    it('should reject a student from creating a course', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/courses')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({})
        .expect(403);
    });

    it('should reject assigning a student as the course instructor', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/courses')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          courseCode: `${courseCodePrefix}-INVALID`,
          title: 'Invalid Instructor Test',
          instructorId: studentUserId,
        })
        .expect(400);
    });
  });

  describe('Student enrollment', () => {
    it('should show no courses before the student is approved', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/courses')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(
        response.body.some(
          (course: any) => course.id === instructorCourseId,
        ),
      ).toBe(false);
    });

    it('should allow a student to request enrollment', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/enrollments')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ courseId: instructorCourseId })
        .expect(201);

      expect(response.body.enrollmentStatus).toBe('PENDING');
      expect(response.body.studentId).toBe(studentUserId);
      expect(response.body.courseId).toBe(instructorCourseId);

      enrollmentId = response.body.id;
    });

    it('should reject a duplicate enrollment request', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/enrollments')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ courseId: instructorCourseId })
        .expect(409);
    });

    it('should reject a student from approving an enrollment', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/approve`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ status: 'APPROVED' })
        .expect(403);
    });

    it('should reject an unassigned instructor from approving enrollment', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/approve`)
        .set('Authorization', `Bearer ${otherInstructorToken}`)
        .send({ status: 'APPROVED' })
        .expect(403);
    });

    it('should allow the assigned instructor to approve enrollment', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/approve`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ status: 'APPROVED' })
        .expect(200);

      expect(response.body.enrollmentStatus).toBe('APPROVED');
      expect(response.body.facultyInChargeId).toBe(instructorUserId);
    });

    it('should show the approved course in the student course list', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/courses')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(
        response.body.some(
          (course: any) => course.id === instructorCourseId,
        ),
      ).toBe(true);
    });
  });

  describe('Enrollment listing', () => {
    it('should allow the student to view their own enrollment', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/enrollments')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(
        response.body.some(
          (enrollment: any) => enrollment.id === enrollmentId,
        ),
      ).toBe(true);
    });

    it('should allow the assigned instructor to view their course enrollment', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/enrollments')
        .set('Authorization', `Bearer ${instructorToken}`)
        .expect(200);

      expect(
        response.body.some(
          (enrollment: any) => enrollment.id === enrollmentId,
        ),
      ).toBe(true);
    });

    it('should allow an admin to view enrollments', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/enrollments')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });
  });


  describe('Final grade management', () => {
    it('should allow the assigned instructor to assign a numerical final grade', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          status: 'GRADED',
          finalGrade: 1.75,
          gradeRemarks: 'Good academic performance.',
        })
        .expect(200);

      expect(response.body.finalGradeStatus).toBe('GRADED');
      expect(Number(response.body.finalGrade)).toBe(1.75);
      expect(response.body.gradedById).toBe(instructorUserId);
    });

    it('should reject a student from assigning a final grade', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          status: 'GRADED',
          finalGrade: 2.0,
        })
        .expect(403);
    });

    it('should reject an unassigned instructor from assigning a final grade', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${otherInstructorToken}`)
        .send({
          status: 'GRADED',
          finalGrade: 2.0,
        })
        .expect(403);
    });

    it('should reject a numerical grade outside the allowed range', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          status: 'GRADED',
          finalGrade: 6.0,
        })
        .expect(400);
    });

    it('should reject changing a final grade after it has been finalized', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${enrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          status: 'INC',
          gradeRemarks: 'Attempted status change.',
        })
        .expect(400);
    });

    it('should allow an instructor to assign INC to another approved enrollment', async () => {
      // Create a second enrollment for the same temporary student.
      const enrollmentResponse = await request(app.getHttpServer())
        .post('/api/v1/enrollments')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ courseId: adminCourseId })
        .expect(201);

      const secondEnrollmentId = enrollmentResponse.body.id;

      // Approve the second enrollment.
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${secondEnrollmentId}/approve`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ status: 'APPROVED' })
        .expect(200);

      // Assign INC without a numerical grade.
      const gradeResponse = await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${secondEnrollmentId}/final-grade`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          status: 'INC',
          gradeRemarks: 'Incomplete requirements.',
        })
        .expect(200);

      expect(gradeResponse.body.finalGradeStatus).toBe('INC');
      expect(gradeResponse.body.finalGrade).toBeNull();
      expect(gradeResponse.body.gradedById).toBe(instructorUserId);
    });
  });
  
});
