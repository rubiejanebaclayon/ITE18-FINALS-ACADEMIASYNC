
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

describe('Role-Based Access Control (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueId = randomUUID();
  const password = 'RBAC-TestPassword123!';

  const accounts = [
    {
      email: `rbac-admin-${uniqueId}@example.com`,
      role: 'ADMIN',
      firstName: 'RBAC',
      lastName: 'Admin',
    },
    {
      email: `rbac-instructor-${uniqueId}@example.com`,
      role: 'INSTRUCTOR',
      firstName: 'RBAC',
      lastName: 'Instructor',
    },
    {
      email: `rbac-student-${uniqueId}@example.com`,
      role: 'STUDENT',
      firstName: 'RBAC',
      lastName: 'Student',
    },
  ] as const;

  let adminToken: string;
  let instructorToken: string;
  let studentToken: string;
  let adminUserId: number;
  let instructorUserId: number;
  let studentUserId: number;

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

    // Create a password hash for the temporary accounts.
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    // Create isolated test users directly through Prisma.
for (const account of accounts) {
  const createdUser = await prisma.user.create({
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
    adminUserId = createdUser.id;
  } else if (account.role === 'INSTRUCTOR') {
    instructorUserId = createdUser.id;
  } else if (account.role === 'STUDENT') {
    studentUserId = createdUser.id;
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
  });

  afterAll(async () => {
    // Remove only the three temporary test accounts.
    if (prisma) {
      await prisma.user.deleteMany({
        where: {
          email: {
            in: accounts.map((account) => account.email),
          },
        },
      });
    }

    if (app) {
      await app.close();
    }
  });

  describe('GET /api/v1/users', () => {
    it('should reject unauthenticated requests', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .expect(401);
    });

    it('should allow an ADMIN to list users', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });

    it('should reject an INSTRUCTOR from listing users', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${instructorToken}`)
        .expect(403);
    });

    it('should reject a STUDENT from listing users', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
    });
  });

  describe('POST /api/v1/users', () => {
    it('should reject a STUDENT from creating users', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({})
        .expect(403);
    });

    it('should reject an INSTRUCTOR from creating users', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({})
        .expect(403);
    });
  });

    describe('Profile authorization', () => {
    it('should allow a student to view their own profile', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);
    });

    it('should reject a student viewing another student account', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/profiles/${adminUserId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
    });

    it('should allow an instructor to view another profile', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .expect(200);
    });

    it('should allow an admin to view another profile', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });

    it('should allow a student to update their own profile', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ firstName: 'UpdatedStudent' })
        .expect(200);
    });

    it('should reject a student updating another profile', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/profiles/${adminUserId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ firstName: 'UnauthorizedChange' })
        .expect(403);
    });

    it('should reject an instructor updating another profile', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${instructorToken}`)
        .send({ firstName: 'UnauthorizedChange' })
        .expect(403);
    });

    it('should allow an admin to update another profile', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/profiles/${studentUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ firstName: 'AdminUpdatedStudent' })
        .expect(200);
    });
  });
});
