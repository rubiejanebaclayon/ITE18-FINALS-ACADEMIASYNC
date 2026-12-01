
import { Test } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Authentication API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testEmail = `e2e-auth-${randomUUID()}@example.com`;
  const testPassword = 'TestPassword123!';

  let accessToken: string;
  let refreshToken: string;
  let previousRefreshToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();

    // Match the real application configuration.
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
  });

  afterAll(async () => {
    // Delete only the unique account created by this test suite.
    if (prisma) {
      await prisma.user.deleteMany({
        where: { email: testEmail },
      });
    }

    if (app) {
      await app.close();
    }
  });

  describe('POST /api/v1/auth/register', () => {
    it('should register a new student account', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'E2E',
          lastName: 'TestStudent',
          institutionalId: `E2E-${randomUUID()}`,
          department: 'CCIS',
          programOrTitle: 'BSIT',
        })
        .expect(201);

      expect(response.body).toHaveProperty(
        'message',
        'Student account created.',
      );

      expect(response.body.user).toHaveProperty(
        'email',
        testEmail,
      );

      expect(response.body.user).toHaveProperty(
        'role',
        'STUDENT',
      );

      expect(response.body.user).not.toHaveProperty(
        'passwordHash',
      );
    });

    it('should reject duplicate email registration', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: testEmail,
          password: testPassword,
          firstName: 'Duplicate',
          lastName: 'Student',
        })
        .expect(409);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should log in with valid credentials', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        })
        .expect(201);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body).toHaveProperty('tokenType', 'Bearer');

      expect(response.body.user).toHaveProperty(
        'email',
        testEmail,
      );

      accessToken = response.body.accessToken;
      refreshToken = response.body.refreshToken;
    });

    it('should reject an incorrect password', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: 'WrongPassword123!',
        })
        .expect(401);
    });

    it('should reject an unregistered email', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: `unknown-${randomUUID()}@example.com`,
          password: testPassword,
        })
        .expect(401);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should reject requests without an access token', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .expect(401);
    });

    it('should return the authenticated user', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('email', testEmail);

      expect(response.body).not.toHaveProperty(
        'passwordHash',
      );
    });
  });

  describe('POST /api/v1/auth/refresh and logout', () => {
    it('should rotate the refresh token', async () => {
  // Preserve the original token before rotation.
  previousRefreshToken = refreshToken;

  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/refresh')
    .send({ refreshToken })
    .expect(201);

  expect(response.body).toHaveProperty('accessToken');
  expect(response.body).toHaveProperty('refreshToken');

  expect(response.body.refreshToken).not.toBe(refreshToken);

  // Save the newly issued refresh token.
  refreshToken = response.body.refreshToken;
});

    it('should reject the previously used refresh token', async () => {
        await request(app.getHttpServer())
            .post('/api/v1/auth/refresh')
            .send({ refreshToken: previousRefreshToken })
            .expect(401);
    });

    it('should revoke the current refresh token on logout', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .send({ refreshToken })
        .expect(201);
    });

    it('should reject the refresh token after logout', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);
    });
  });
});
