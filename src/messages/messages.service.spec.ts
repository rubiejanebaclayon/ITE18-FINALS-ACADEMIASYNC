import { MessagesService } from './messages.service';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('MessagesService', () => {
  let service: MessagesService;

  const prisma = {
    message: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    enrollment: {
      findUnique: jest.fn(),
    },
    course: {
      findFirst: jest.fn(),
    },
  };

  const admin = { sub: 1, role: 'ADMIN' };
  const instructor = { sub: 2, role: 'INSTRUCTOR' };
  const student = { sub: 3, role: 'STUDENT' };

  const sampleMessage = {
    id: 10,
    senderId: 2,
    recipientId: 3,
    courseId: 5,
    subject: 'ITE18 Activity',
    body: 'Please review the activity.',
    isRead: false,
  };

  const messageDto = {
    recipientId: 2,
    courseId: 5,
    subject: 'ITE18 Activity',
    body: 'Please review the activity.',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MessagesService(prisma as any);
  });

  describe('list', () => {
    it('should return messages sent or received by the current user', async () => {
      prisma.message.findMany.mockResolvedValue([sampleMessage]);

      const result = await service.list(student);

      expect(result).toEqual([sampleMessage]);
      expect(prisma.message.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { senderId: 3 },
            { recipientId: 3 },
          ],
        },
        orderBy: { sentAt: 'desc' },
        include: {
          sender: {
            select: { id: true, email: true, role: true },
          },
          recipient: {
            select: { id: true, email: true, role: true },
          },
        },
      });
    });
  });

  describe('getOne', () => {
    it('should return a message belonging to the current user', async () => {
      prisma.message.findFirst.mockResolvedValue(sampleMessage);

      const result = await service.getOne(10, student);

      expect(result).toEqual(sampleMessage);
      expect(prisma.message.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 10,
            OR: [
              { senderId: 3 },
              { recipientId: 3 },
            ],
          },
        }),
      );
    });

    it('should reject access to another user message', async () => {
      prisma.message.findFirst.mockResolvedValue(null);

      await expect(
        service.getOne(10, student),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('send', () => {
    it('should reject a nonexistent recipient', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.send(messageDto as any, student),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it('should reject sending a message to oneself', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 3,
        role: 'STUDENT',
      });

      await expect(
        service.send(
          { ...messageDto, recipientId: 3 } as any,
          student,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should require course context for student-to-instructor messages', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });

      await expect(
        service.send(
          { ...messageDto, courseId: undefined } as any,
          student,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should reject students without approved enrollment', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'PENDING',
      });

      await expect(
        service.send(messageDto as any, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it('should reject a recipient who is not the course instructor', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'APPROVED',
      });
      prisma.course.findFirst.mockResolvedValue(null);

      await expect(
        service.send(messageDto as any, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it('should allow an enrolled student to message the course instructor', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'APPROVED',
      });
      prisma.course.findFirst.mockResolvedValue({
        id: 5,
        instructorId: 2,
      });
      prisma.message.create.mockResolvedValue({
        id: 11,
        senderId: 3,
        recipientId: 2,
      });

      const result = await service.send(
        messageDto as any,
        student,
      );

      expect(result).toEqual({
        id: 11,
        senderId: 3,
        recipientId: 2,
      });

      expect(prisma.message.create).toHaveBeenCalledWith({
        data: {
          senderId: 3,
          recipientId: 2,
          courseId: 5,
          subject: messageDto.subject,
          body: messageDto.body,
        },
      });
    });

    it('should allow an instructor to message an approved student in their course', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 3,
        role: 'STUDENT',
      });
      prisma.course.findFirst.mockResolvedValue({
        id: 5,
        instructorId: 2,
      });
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'APPROVED',
      });
      prisma.message.create.mockResolvedValue({
        id: 12,
        senderId: 2,
        recipientId: 3,
      });

      const result = await service.send(
        { ...messageDto, recipientId: 3 } as any,
        instructor,
      );

      expect(result).toEqual({
        id: 12,
        senderId: 2,
        recipientId: 3,
      });
      expect(prisma.message.create).toHaveBeenCalled();
    });

    it('should reject same-role messaging between non-admin users', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 4,
        role: 'STUDENT',
      });

      await expect(
        service.send(
          { ...messageDto, recipientId: 4 } as any,
          student,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it('should reject messaging between administrators', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 4,
        role: 'ADMIN',
      });

      await expect(
        service.send(
          { ...messageDto, recipientId: 4 } as any,
          admin,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('markAsRead', () => {
    it('should mark an unread message as read for its recipient', async () => {
      prisma.message.findFirst.mockResolvedValue(sampleMessage);
      prisma.message.update.mockResolvedValue({
        ...sampleMessage,
        isRead: true,
      });

      const result = await service.markAsRead(10, student);

      expect(result.isRead).toBe(true);
      expect(prisma.message.findFirst).toHaveBeenCalledWith({
        where: {
          id: 10,
          recipientId: 3,
        },
      });
      expect(prisma.message.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { isRead: true },
      });
    });

    it('should return an already-read message without updating it', async () => {
      prisma.message.findFirst.mockResolvedValue({
        ...sampleMessage,
        isRead: true,
      });

      const result = await service.markAsRead(10, student);

      expect(result.isRead).toBe(true);
      expect(prisma.message.update).not.toHaveBeenCalled();
    });

    it('should reject a sender who is not the recipient', async () => {
      prisma.message.findFirst.mockResolvedValue(null);

      await expect(
        service.markAsRead(10, instructor),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(prisma.message.update).not.toHaveBeenCalled();
    });
  });
});
