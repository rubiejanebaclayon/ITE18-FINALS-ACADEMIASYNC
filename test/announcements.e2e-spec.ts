import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request = require('supertest');
import * as argon2 from 'argon2';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Course Announcements (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueId = randomUUID();
  const password = 'Announcement-E2E-Test123!';

  const accounts = [
    {
      email: `announcement-admin-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'Announcement',
      lastName: 'Admin',
    },
    {
      email: `announcement-instructor-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Announcement',
      lastName: 'Instructor',
    },
    {
      email: `announcement-student-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'Announcement',
      lastName: 'Student',
    },
  ] as const;

  let adminToken: string;
  let instructorToken: string;
  let studentToken: string;

  let adminUserId: number;
  let instructorUserId: number;
  let studentUserId: number;

  let courseId: number;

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

    // Create temporary test accounts.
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
      } else if (account.role === 'INSTRUCTOR') {
        instructorUserId = user.id;
      } else {
        studentUserId = user.id;
      }
    }

    // Authenticate all three accounts through the real API.
    const login = async (email: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(201);

      return response.body.accessToken;
    };

    adminToken = await login(accounts[0].email);
    instructorToken = await login(accounts[1].email);
    studentToken = await login(accounts[2].email);

    // Create an isolated course assigned to the test instructor.
    const course = await prisma.course.create({
      data: {
        courseCode: `ANN-${uniqueId.slice(0, 8)}`,
        title: 'Announcement E2E Test Course',
        description: 'Temporary course for announcement tests.',
        instructorId: instructorUserId,
      },
    });

    courseId = course.id;

    // Give the test student approved enrollment.
    await prisma.enrollment.create({
      data: {
        studentId: studentUserId,
        courseId,
        enrollmentStatus: 'APPROVED',
      },
    });

    // Create one published and one unpublished announcement.
    await prisma.courseAnnouncement.createMany({
      data: [
        {
          courseId,
          authorId: instructorUserId,
          title: 'Published Announcement',
          content: 'Visible to all authorized course users.',
          isPublished: true,
        },
        {
          courseId,
          authorId: instructorUserId,
          title: 'Unpublished Announcement',
          content: 'Visible only to instructor and admin.',
          isPublished: false,
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      if (prisma) {
        if (courseId) {
          await prisma.courseAnnouncement.deleteMany({
            where: { courseId },
          });

          await prisma.enrollment.deleteMany({
            where: { courseId },
          });

          await prisma.course.deleteMany({
            where: { id: courseId },
          });
        }

        await prisma.user.deleteMany({
          where: {
            id: {
              in: [adminUserId, instructorUserId, studentUserId]
                .filter((id) => id !== undefined),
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

  describe('GET /api/v1/courses/:courseId/announcements', () => {
    it('should allow a student to see published announcements only', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Published Announcement',
        ),
      ).toBe(true);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Unpublished Announcement',
        ),
      ).toBe(false);

      expect(
        response.body.every(
          (announcement: any) => announcement.isPublished === true,
        ),
      ).toBe(true);
    });

    it('should allow the assigned instructor to see published and unpublished announcements', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .expect(200);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Published Announcement',
        ),
      ).toBe(true);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Unpublished Announcement',
        ),
      ).toBe(true);
    });

    it('should allow an admin to see published and unpublished announcements', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Published Announcement',
        ),
      ).toBe(true);

      expect(
        response.body.some(
          (announcement: any) =>
            announcement.title === 'Unpublished Announcement',
        ),
      ).toBe(true);
    });

    it('should reject an unauthenticated request', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/courses/${courseId}/announcements`)
        .expect(401);
    });
  });

  describe('POST /api/v1/courses/:courseId/announcements', () => {
    it('should allow an instructor to create an unpublished announcement', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({
          title: 'Instructor Draft Announcement',
          content: 'This announcement is not yet published.',
          isPinned: false,
          isPublished: false,
        })
        .expect(201);

      expect(response.body.title).toBe(
        'Instructor Draft Announcement',
      );

      expect(response.body.isPublished).toBe(false);
      expect(response.body.authorId).toBe(instructorUserId);
    });

    it('should reject a student from creating an announcement', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          title: 'Unauthorized Announcement',
          content: 'Students must not create announcements.',
          isPublished: true,
        })
        .expect(403);
    });

    it('should allow an admin to create an announcement', async () => {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/courses/${courseId}/announcements`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin Announcement',
          content: 'Created by the administrator.',
          isPublished: true,
        })
        .expect(201);

      expect(response.body.title).toBe('Admin Announcement');
      expect(response.body.authorId).toBe(adminUserId);
      expect(response.body.isPublished).toBe(true);
    });
  });
});
