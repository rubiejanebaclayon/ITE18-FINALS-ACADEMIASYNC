import { AuthService } from './auth.service';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';

jest.mock('argon2', () => ({
  hash: jest.fn(),
  verify: jest.fn(),
  argon2id: 2,
}));

describe('AuthService', () => {
  let service: AuthService;

  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const jwt = {
    signAsync: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    process.env.JWT_ACCESS_SECRET = 'test-secret';
    process.env.JWT_ACCESS_EXPIRES_IN = '15m';
    process.env.REFRESH_TOKEN_DAYS = '7';

    service = new AuthService(prisma as any, jwt as any);

    (argon2.hash as jest.Mock).mockResolvedValue('hashed-password');
    (argon2.verify as jest.Mock).mockResolvedValue(true);
    jwt.signAsync.mockResolvedValue('test-access-token');
  });

  describe('register', () => {
    it('should register a new student account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      prisma.user.create.mockResolvedValue({
        id: 1,
        email: 'student@example.com',
        role: 'STUDENT',
        isActive: true,
        profile: {
          firstName: 'Test',
          lastName: 'Student',
        },
      });

      const result = await service.register({
        email: 'student@example.com',
        password: 'password123',
        firstName: 'Test',
        lastName: 'Student',
      });

      expect(result.message).toBe('Student account created.');
      expect(result.user.role).toBe('STUDENT');
      expect(argon2.hash).toHaveBeenCalledWith(
        'password123',
        expect.objectContaining({ type: 2 }),
      );
      expect(prisma.user.create).toHaveBeenCalled();
    });

    it('should reject an already registered email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 1 });

      await expect(
        service.register({
          email: 'student@example.com',
          password: 'password123',
          firstName: 'Test',
          lastName: 'Student',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should log in an active user and return tokens', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'student@example.com',
        passwordHash: 'hashed-password',
        role: 'STUDENT',
        isActive: true,
        profile: {},
      });

      prisma.refreshToken.create.mockResolvedValue({});

      const result = await service.login({
        email: 'student@example.com',
        password: 'password123',
      });

      expect(result.accessToken).toBe('test-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.tokenType).toBe('Bearer');
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(prisma.refreshToken.create).toHaveBeenCalled();
    });

    it('should reject an incorrect password', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'student@example.com',
        passwordHash: 'hashed-password',
        role: 'STUDENT',
        isActive: true,
      });

      (argon2.verify as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({
          email: 'student@example.com',
          password: 'wrongpassword',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('should reject an inactive account', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'student@example.com',
        passwordHash: 'hashed-password',
        role: 'STUDENT',
        isActive: false,
      });

      await expect(
        service.login({
          email: 'student@example.com',
          password: 'password123',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(argon2.verify).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('should reject an empty refresh token', async () => {
      await expect(service.refresh('')).rejects.toThrow(
        'refreshToken is required.',
      );
    });

    it('should reject an invalid refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);

      await expect(
        service.refresh('invalid-refresh-token'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('should rotate a valid refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 10,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400000),
        user: {
          id: 1,
          email: 'student@example.com',
          role: 'STUDENT',
          isActive: true,
        },
      });

      const transaction = {
        refreshToken: {
          update: jest.fn().mockResolvedValue({}),
          create: jest.fn().mockResolvedValue({}),
        },
      };

      prisma.$transaction.mockImplementation(
        async (callback: (tx: any) => Promise<any>) =>
          callback(transaction),
      );

      const result = await service.refresh('valid-refresh-token');

      expect(result.accessToken).toBe('test-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(transaction.refreshToken.update).toHaveBeenCalled();
      expect(transaction.refreshToken.create).toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('should revoke an existing refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 10,
        revokedAt: null,
      });

      prisma.refreshToken.update.mockResolvedValue({});

      const result = await service.logout('valid-refresh-token');

      expect(result.message).toBe('Session revoked.');
      expect(prisma.refreshToken.update).toHaveBeenCalled();
    });
  });

  describe('me', () => {
    it('should return the user without the password hash', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'student@example.com',
        passwordHash: 'hashed-password',
        role: 'STUDENT',
        profile: {},
      });

      const result = await service.me(1);

      expect(result.email).toBe('student@example.com');
      expect(result).not.toHaveProperty('passwordHash');
    });
  });
});
