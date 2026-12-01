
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

describe('Messages Workflow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueId = randomUUID();
  const password = 'Messages-E2E-Test123!';
  const courseCode = `MSG-${uniqueId.slice(0, 8)}`;

  const accounts = [
    {
      email: `messages-admin1-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'Messages',
      lastName: 'AdminOne',
    },
    {
      email: `messages-admin2-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'Messages',
      lastName: 'AdminTwo',
    },
    {
      email: `messages-instructor1-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Messages',
      lastName: 'InstructorOne',
    },
    {
      email: `messages-instructor2-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'Messages',
      lastName: 'InstructorTwo',
    },
    {
      email: `messages-student1-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'Messages',
      lastName: 'StudentOne',
    },
    {
      email: `messages-student2-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'Messages',
      lastName: 'StudentTwo',
    },
  ] as const;

  const userIds: Record<string, number> = {};

  let admin1Token: string;
  let admin2Token: string;
  let instructor1Token: string;
  let instructor2Token: string;
  let student1Token: string;
  let student2Token: string;

  let courseId: number;
  let student1Id: number;
  let student2Id: number;

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  const messagePayload = (
    recipientId: number,
    subject = 'Question about the course',
    body = 'Good morning. I would like to ask a question about the course.',
    messageCourseId?: number,
  ) => ({
    recipientId,
    ...(messageCourseId !== undefined
      ? { courseId: messageCourseId }
      : {}),
    subject,
    body,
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

    // Create temporary test accounts.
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

      userIds[account.email] = user.id;
    }

    admin1Token = await login(accounts[0].email);
    admin2Token = await login(accounts[1].email);
    instructor1Token = await login(accounts[2].email);
    instructor2Token = await login(accounts[3].email);
    student1Token = await login(accounts[4].email);
    student2Token = await login(accounts[5].email);

    student1Id = userIds[accounts[4].email];
    student2Id = userIds[accounts[5].email];

    // Create a temporary course assigned to Instructor 1.
    const courseResponse = await request(app.getHttpServer())
      .post('/api/v1/courses')
      .set(auth(instructor1Token))
      .send({
        courseCode,
        title: 'Messages E2E Test Course',
        description: 'Temporary course for Messages testing.',
        instructorId: userIds[accounts[2].email],
      })
      .expect(201);

    courseId = courseResponse.body.id;

    // Student 1 requests enrollment.
    const enrollmentResponse = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set(auth(student1Token))
      .send({ courseId })
      .expect(201);

    // Instructor 1 approves Student 1.
    await request(app.getHttpServer())
      .patch(`/api/v1/enrollments/${enrollmentResponse.body.id}/approve`)
      .set(auth(instructor1Token))
      .send({ status: 'APPROVED' })
      .expect(200);
  });

  async function login(email: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(201);

    return response.body.accessToken;
  }

  afterAll(async () => {
    try {
      if (prisma) {
        const testUserIds = Object.values(userIds);

        // Delete only messages involving temporary test accounts
        // or the temporary test course.
        if (testUserIds.length > 0) {
          await prisma.message.deleteMany({
            where: {
              OR: [
                { senderId: { in: testUserIds } },
                { recipientId: { in: testUserIds } },
              ],
            },
          });
        }

        if (courseId) {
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

  // --------------------------------------------------
  // 1. MESSAGE SENDING
  // --------------------------------------------------

  describe('Message sending', () => {
    it('should allow a student to message their assigned instructor', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(
          messagePayload(
            userIds[accounts[2].email],
            'Question about Assignment 1',
            'Good morning, Sir. I need clarification.',
            courseId,
          ),
        )
        .expect(201);

      expect(response.body.senderId).toBe(student1Id);
      expect(response.body.recipientId).toBe(
        userIds[accounts[2].email],
      );
      expect(response.body.courseId).toBe(courseId);
      expect(response.body.isRead).toBe(false);
    });

    it('should allow an instructor to message an enrolled student', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(instructor1Token))
        .send(
          messagePayload(
            student1Id,
            'Assignment Reminder',
            'Please submit your assignment.',
            courseId,
          ),
        )
        .expect(201);

      expect(response.body.senderId).toBe(
        userIds[accounts[2].email],
      );
      expect(response.body.recipientId).toBe(student1Id);
    });

    it('should allow an admin to message a student', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(admin1Token))
        .send(messagePayload(student1Id))
        .expect(201);

      expect(response.body.senderId).toBe(
        userIds[accounts[0].email],
      );
    });

    it('should allow an admin to message an instructor', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(admin1Token))
        .send(
          messagePayload(
            userIds[accounts[2].email],
            'Administrative Notice',
          ),
        )
        .expect(201);
    });

    it('should reject a student message without course context', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(messagePayload(userIds[accounts[2].email]))
        .expect(403);
    });

    it('should reject a student messaging an instructor of another course', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(
          messagePayload(
            userIds[accounts[3].email],
            'Question',
            'Hello.',
            courseId,
          ),
        )
        .expect(403);
    });

    it('should reject a student without approved enrollment', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student2Token))
        .send(
          messagePayload(
            userIds[accounts[2].email],
            'Question',
            'Hello.',
            courseId,
          ),
        )
        .expect(403);
    });

    it('should reject an instructor messaging a student not enrolled in their course', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(instructor1Token))
        .send(
          messagePayload(
            student2Id,
            'Reminder',
            'Hello.',
            courseId,
          ),
        )
        .expect(403);
    });

    it('should reject student-to-student messaging', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(messagePayload(student2Id))
        .expect(403);
    });

    it('should reject admin-to-admin messaging', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(admin1Token))
        .send(
          messagePayload(userIds[accounts[1].email]),
        )
        .expect(403);
    });

    it('should reject messaging oneself', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(messagePayload(student1Id))
        .expect(400);
    });

    it('should reject a nonexistent recipient', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(admin1Token))
        .send(messagePayload(999999999))
        .expect(400);
    });

    it('should reject a message with missing required fields', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send({
          recipientId: userIds[accounts[2].email],
        })
        .expect(400);
    });

    it('should reject a message with an extra property', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(admin1Token))
        .send({
          recipientId: student1Id,
          subject: 'Test',
          body: 'Test message',
          unexpectedField: 'Not allowed',
        })
        .expect(400);
    });
  });

  // --------------------------------------------------
  // 2. MESSAGE RETRIEVAL
  // --------------------------------------------------

  describe('Message retrieval', () => {
    let messageId: number;

    beforeAll(async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(
          messagePayload(
            userIds[accounts[2].email],
            'Retrieval Test',
            'Testing message retrieval.',
            courseId,
          ),
        )
        .expect(201);

      messageId = response.body.id;
    });

    it('should return messages belonging to the authenticated user', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/messages')
        .set(auth(student1Token))
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);

      expect(
        response.body.some(
          (message: any) => message.id === messageId,
        ),
      ).toBe(true);

      expect(
        response.body.every(
          (message: any) =>
            message.senderId === student1Id ||
            message.recipientId === student1Id,
        ),
      ).toBe(true);
    });

    it('should allow a sender to retrieve their message', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/messages/${messageId}`)
        .set(auth(student1Token))
        .expect(200);

      expect(response.body.id).toBe(messageId);
    });

    it('should allow a recipient to retrieve their message', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/messages/${messageId}`)
        .set(auth(instructor1Token))
        .expect(200);

      expect(response.body.id).toBe(messageId);
    });

    it('should prevent an unrelated user from retrieving a message', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/messages/${messageId}`)
        .set(auth(student2Token))
        .expect(404);
    });

    it('should return 404 for a nonexistent message', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/messages/999999999')
        .set(auth(student1Token))
        .expect(404);
    });
  });

  // --------------------------------------------------
  // 3. MESSAGE READ STATUS
  // --------------------------------------------------

  describe('Message read status', () => {
    let messageId: number;

    beforeAll(async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .set(auth(student1Token))
        .send(
          messagePayload(
            userIds[accounts[2].email],
            'Read Status Test',
            'Testing message read status.',
            courseId,
          ),
        )
        .expect(201);

      messageId = response.body.id;
    });

    it('should prevent the sender from marking their own message as read', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/messages/${messageId}/read`)
        .set(auth(student1Token))
        .expect(404);
    });

    it('should allow the recipient to mark the message as read', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/messages/${messageId}/read`)
        .set(auth(instructor1Token))
        .expect(200);

      expect(response.body.isRead).toBe(true);
    });

    it('should keep the message read when marked as read again', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/api/v1/messages/${messageId}/read`)
        .set(auth(instructor1Token))
        .expect(200);

      expect(response.body.isRead).toBe(true);
    });

    it('should prevent an unrelated user from marking a message as read', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/messages/${messageId}/read`)
        .set(auth(student2Token))
        .expect(404);
    });
  });

  // --------------------------------------------------
  // 4. AUTHENTICATION
  // --------------------------------------------------

  describe('Authentication', () => {
    it('should reject unauthenticated message listing', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/messages')
        .expect(401);
    });

    it('should reject unauthenticated message sending', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({
          recipientId: student1Id,
          subject: 'Unauthorized',
          body: 'This should not be sent.',
        })
        .expect(401);
    });

    it('should reject unauthenticated message retrieval', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/messages/1')
        .expect(401);
    });

    it('should reject unauthenticated read-status updates', async () => {
      await request(app.getHttpServer())
        .patch('/api/v1/messages/1/read')
        .expect(401);
    });
  });
});
