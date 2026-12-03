
import { CoursesService } from './courses.service';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EnrollmentStatus } from '@prisma/client';

describe('CoursesService', () => {
  let service: CoursesService;

  const prisma = {
    course: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    courseModule: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    courseAnnouncement: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    courseOutcome: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    enrollment: {
      findUnique: jest.fn(),
    },
  };

  const admin = { sub: 1, role: 'ADMIN' };
  const instructor = { sub: 2, role: 'INSTRUCTOR' };
  const student = { sub: 3, role: 'STUDENT' };

  const sampleCourse = {
    id: 10,
    courseCode: 'ITE18',
    title: 'Systems Integration and Architecture',
    instructorId: 2,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CoursesService(prisma as any);
  });

  describe('list', () => {
    it('should allow ADMIN to list all courses', async () => {
      prisma.course.findMany.mockResolvedValue([]);

      await service.list(admin);

      expect(prisma.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
    });

    it('should filter courses assigned to the instructor', async () => {
      prisma.course.findMany.mockResolvedValue([]);

      await service.list(instructor);

      expect(prisma.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { instructorId: 2 },
        }),
      );
    });

    it('should list only approved courses for a student', async () => {
      prisma.course.findMany.mockResolvedValue([]);

      await service.list(student);

      expect(prisma.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            enrollments: {
              some: {
                studentId: 3,
                enrollmentStatus: EnrollmentStatus.APPROVED,
              },
            },
          },
        }),
      );
    });
  });

  describe('create', () => {
    const courseDto = {
      courseCode: 'ITE18',
      title: 'Systems Integration and Architecture',
      description: 'Backend development course',
      instructorId: 2,
    };

    it('should create a course for an assigned instructor', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });

      prisma.course.create.mockResolvedValue(sampleCourse);

      const result = await service.create(courseDto, instructor);

      expect(result).toEqual(sampleCourse);
      expect(prisma.course.create).toHaveBeenCalledWith({
        data: {
          courseCode: courseDto.courseCode,
          title: courseDto.title,
          description: courseDto.description,
          instructorId: 2,
        },
      });
    });

    it('should allow ADMIN to assign a valid instructor', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'INSTRUCTOR',
      });

      prisma.course.create.mockResolvedValue(sampleCourse);

      await service.create(courseDto, admin);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 2 },
      });
    });

    it('should reject an invalid instructor account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.create(courseDto, admin),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.course.create).not.toHaveBeenCalled();
    });

    it('should reject an account that is not an instructor', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        role: 'STUDENT',
      });

      await expect(
        service.create(courseDto, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('assertManager', () => {
    it('should allow ADMIN to manage an existing course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      const result = await service.assertManager(10, admin);

      expect(result).toEqual(sampleCourse);
    });

    it('should allow the assigned instructor to manage a course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      const result = await service.assertManager(10, instructor);

      expect(result).toEqual(sampleCourse);
    });

    it('should reject an instructor not assigned to the course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      await expect(
        service.assertManager(10, {
          sub: 99,
          role: 'INSTRUCTOR',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should reject a course that does not exist', async () => {
      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.assertManager(999, admin),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('modules', () => {
    it('should return only published modules to students', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: EnrollmentStatus.APPROVED,
      });
      prisma.courseModule.findMany.mockResolvedValue([]);

      await service.modules(10, student);

      expect(prisma.courseModule.findMany).toHaveBeenCalledWith({
        where: {
          courseId: 10,
          isPublished: true,
        },
        orderBy: { sequenceOrder: 'asc' },
      });
    });

    it('should allow an assigned instructor to view all modules', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseModule.findMany.mockResolvedValue([]);

      await service.modules(10, instructor);

      expect(prisma.courseModule.findMany).toHaveBeenCalledWith({
        where: { courseId: 10 },
        orderBy: { sequenceOrder: 'asc' },
      });
    });

    it('should reject students without approved enrollment', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(
        service.modules(10, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.courseModule.findMany).not.toHaveBeenCalled();
    });

    it('should reject module access when the course does not exist', async () => {
      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.modules(999, student),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('createModule', () => {
    it('should create a module with the default published setting', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseModule.create.mockResolvedValue({
        id: 1,
        title: 'Introduction',
      });

      await service.createModule(
        10,
        {
          title: 'Introduction',
          sequenceOrder: 1,
        },
        instructor,
      );

      expect(prisma.courseModule.create).toHaveBeenCalledWith({
        data: {
          courseId: 10,
          title: 'Introduction',
          summary: undefined,
          sequenceOrder: 1,
          isPublished: true,
        },
      });
    });

    it('should reject a sequence order below 1', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      await expect(
        service.createModule(
          10,
          { title: 'Introduction', sequenceOrder: 0 },
          instructor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.courseModule.create).not.toHaveBeenCalled();
    });
  });

  describe('announcements', () => {
    it('should return announcements in pinned and date order', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseAnnouncement.findMany.mockResolvedValue([]);

      await service.announcements(10, instructor);

      expect(prisma.courseAnnouncement.findMany).toHaveBeenCalledWith({
        where: { courseId: 10 },
        orderBy: [
          { isPinned: 'desc' },
          { createdAt: 'desc' },
        ],
      });
    });

    it('should create an announcement with its author ID', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseAnnouncement.create.mockResolvedValue({
        id: 1,
        title: 'Welcome',
      });

      await service.createAnnouncement(
        10,
        {
          title: 'Welcome',
          content: 'Welcome to ITE18.',
          isPinned: true,
        },
        instructor,
      );

      expect(prisma.courseAnnouncement.create).toHaveBeenCalledWith({
        data: {
          courseId: 10,
          authorId: 2,
          title: 'Welcome',
          content: 'Welcome to ITE18.',
          isPinned: true,
          isPublished: true,
        },
      });
    });
        it('should return only published announcements to students', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: EnrollmentStatus.APPROVED,
      });
      prisma.courseAnnouncement.findMany.mockResolvedValue([]);

      await service.announcements(10, student);

      expect(prisma.courseAnnouncement.findMany).toHaveBeenCalledWith({
        where: {
          courseId: 10,
          isPublished: true,
        },
        orderBy: [
          { isPinned: 'desc' },
          { createdAt: 'desc' },
        ],
      });
    });

    it('should return all announcements to admins', async () => {
      prisma.courseAnnouncement.findMany.mockResolvedValue([]);

      await service.announcements(10, admin);

      expect(prisma.courseAnnouncement.findMany).toHaveBeenCalledWith({
        where: { courseId: 10 },
        orderBy: [
          { isPinned: 'desc' },
          { createdAt: 'desc' },
        ],
      });
    });
  });

  describe('outcomes', () => {
    it('should list course outcomes in ID order', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findMany.mockResolvedValue([]);

      await service.outcomes(10, instructor);

      expect(prisma.courseOutcome.findMany).toHaveBeenCalledWith({
        where: { courseId: 10 },
        orderBy: { id: 'asc' },
      });
    });

    it('should create a course outcome with the default target percentage', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.create.mockResolvedValue({
        id: 1,
        coCode: 'CLO1',
        targetPct: 60,
      });

      await service.createOutcome(
        10,
        {
          coCode: 'CLO1',
          description: 'Explain system integration concepts.',
        },
        instructor,
      );

      expect(prisma.courseOutcome.create).toHaveBeenCalledWith({
        data: {
          courseId: 10,
          coCode: 'CLO1',
          description: 'Explain system integration concepts.',
          targetPct: 60,
        },
      });
    });
  });
});
