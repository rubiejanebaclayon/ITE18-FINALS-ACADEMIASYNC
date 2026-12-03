
import { UsersService } from './users.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '@prisma/client';

jest.mock('argon2', () => ({
  hash: jest.fn(),
  argon2id: 2,
}));

describe('UsersService', () => {
  let service: UsersService;

  const prisma = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    profile: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new UsersService(prisma as any);

    (argon2.hash as jest.Mock).mockResolvedValue('hashed-password');
  });

  describe('list', () => {
    it('should return all users when no role is provided', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.list();

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
    });

    it('should filter users by role', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.list('INSTRUCTOR');

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { role: 'INSTRUCTOR' },
        }),
      );
    });
  });


  describe('create', () => {
    const userDto = {
      email: 'instructor@example.com',
      password: 'Password123!',
      role: 'INSTRUCTOR',
      firstName: 'Maria',
      lastName: 'Santos',
      institutionalId: 'FAC-001',
      department: 'CCIS',
      programOrTitle: 'Instructor',
      contactNumber: '09123456789',
    };

    it('should create a user account with a profile', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      prisma.user.create.mockResolvedValue({
        id: 1,
        email: 'instructor@example.com',
        role: 'INSTRUCTOR',
        isActive: true,
        profile: {
          firstName: 'Maria',
          lastName: 'Santos',
        },
      });

      const result = await service.create(userDto);

      expect(result.role).toBe('INSTRUCTOR');
      expect(result.isActive).toBe(true);
      expect(argon2.hash).toHaveBeenCalledWith(
        'Password123!',
        { type: 2 },
      );
      expect(prisma.user.create).toHaveBeenCalled();
    });

    it('should normalize the email before checking for duplicates', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({});

      await service.create({
        ...userDto,
        email: '  INSTRUCTOR@EXAMPLE.COM  ',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'instructor@example.com' },
      });
    });

    it('should reject an existing email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 1 });

      await expect(
        service.create(userDto),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should reject a concurrent duplicate email or institutional ID', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const prismaError = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['institutional_id'] },
        },
      );

      prisma.user.create.mockRejectedValue(prismaError);

      await expect(
        service.create(userDto),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });


  describe('getProfile', () => {
    it('should return the requested profile', async () => {
      const profile = {
        userId: 1,
        firstName: 'Maria',
        lastName: 'Santos',
      };

      prisma.profile.findUnique.mockResolvedValue(profile);

      const result = await service.getProfile(1);

      expect(result).toEqual(profile);
      expect(prisma.profile.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 1 },
        }),
      );
    });

    it('should throw NotFoundException when the profile does not exist', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(
        service.getProfile(999),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    it('should update an existing profile', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        userId: 1,
        firstName: 'Maria',
      });

      prisma.profile.update.mockResolvedValue({
        userId: 1,
        firstName: 'Updated',
      });

      const result = await service.updateProfile(1, {
        firstName: 'Updated',
      });

      expect(result.firstName).toBe('Updated');
      expect(prisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 1 },
        }),
      );
    });

    it('should not update a profile that does not exist', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(
        service.updateProfile(999, {
          firstName: 'Updated',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.profile.update).not.toHaveBeenCalled();
    });
  });
});
