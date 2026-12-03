import { AssignmentsService } from './assignments.service';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('AssignmentsService', () => {
  let service: AssignmentsService;

  const prisma = {
    course: {
      findUnique: jest.fn(),
    },
    enrollment: {
      findUnique: jest.fn(),
    },
    assignment: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    courseOutcome: {
      findFirst: jest.fn(),
    },
    courseModule: {
      findFirst: jest.fn(),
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

  const assignmentDto = {
    coId: 1,
    moduleId: 5,
    title: 'Introduction to System Integration',
    category: 'QUIZ',
    maxScore: 100,
    passingScore: 75,
    weightPercentage: 30,
    dueDate: '2026-12-15T23:59:00.000Z',
    rubrics: [
      {
        criterionTitle: 'Technical Accuracy',
        criterionDesc: 'Evaluates correctness.',
        maxPoints: 40,
        weightPct: 40,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AssignmentsService(prisma as any);
  });

  describe('list', () => {
    it('should list assignments for an administrator', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.assignment.findMany.mockResolvedValue([]);

      await service.list(10, admin);

      expect(prisma.assignment.findMany).toHaveBeenCalledWith({
        where: { courseId: 10 },
        include: {
          outcome: true,
          module: true,
          rubrics: true,
        },
      });
    });

    it('should reject an invalid user role', async () => {
      await expect(
        service.list(10, { sub: 4, role: 'INVALID' }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.course.findUnique).not.toHaveBeenCalled();
    });

    it('should reject a nonexistent course', async () => {
      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.list(999, admin),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should reject an instructor not assigned to the course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      await expect(
        service.list(10, { sub: 99, role: 'INSTRUCTOR' }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.assignment.findMany).not.toHaveBeenCalled();
    });

    it('should reject a student without approved enrollment', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'PENDING',
      });

      await expect(
        service.list(10, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.assignment.findMany).not.toHaveBeenCalled();
    });

    it('should allow a student with approved enrollment', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'APPROVED',
      });
      prisma.assignment.findMany.mockResolvedValue([]);

      await service.list(10, student);

      expect(prisma.enrollment.findUnique).toHaveBeenCalledWith({
        where: {
          studentId_courseId: {
            studentId: 3,
            courseId: 10,
          },
        },
      });

      expect(prisma.assignment.findMany).toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('should allow an administrator to create an assignment', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue({ id: 1 });
      prisma.courseModule.findFirst.mockResolvedValue({ id: 5 });
      prisma.assignment.create.mockResolvedValue({ id: 1 });

      const result = await service.create(
        10,
        assignmentDto as any,
        admin,
      );

      expect(result).toEqual({ id: 1 });
      expect(prisma.assignment.create).toHaveBeenCalled();
    });

    it('should allow the assigned instructor to create an assignment', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue({ id: 1 });
      prisma.courseModule.findFirst.mockResolvedValue({ id: 5 });
      prisma.assignment.create.mockResolvedValue({ id: 2 });

      const result = await service.create(
        10,
        assignmentDto as any,
        instructor,
      );

      expect(result).toEqual({ id: 2 });
    });

    it('should reject students from creating assignments', async () => {
      await expect(
        service.create(10, assignmentDto as any, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.course.findUnique).not.toHaveBeenCalled();
    });

    it('should reject a nonexistent course', async () => {
      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.create(999, assignmentDto as any, admin),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should reject an instructor not assigned to the course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);

      await expect(
        service.create(
          10,
          assignmentDto as any,
          { sub: 99, role: 'INSTRUCTOR' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.courseOutcome.findFirst).not.toHaveBeenCalled();
    });

    it('should reject a Course Outcome belonging to another course or not existing', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue(null);

      await expect(
        service.create(10, assignmentDto as any, instructor),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.assignment.create).not.toHaveBeenCalled();
    });

    it('should reject a module that does not belong to the course', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue({ id: 1 });
      prisma.courseModule.findFirst.mockResolvedValue(null);

      await expect(
        service.create(10, assignmentDto as any, instructor),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.assignment.create).not.toHaveBeenCalled();
    });

    it('should reject invalid score limits', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue({ id: 1 });
      prisma.courseModule.findFirst.mockResolvedValue({ id: 5 });

      const invalidDto = {
        ...assignmentDto,
        passingScore: 110,
      };

      await expect(
        service.create(10, invalidDto as any, instructor),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.assignment.create).not.toHaveBeenCalled();
    });

    it('should create an assignment with its rubrics', async () => {
      prisma.course.findUnique.mockResolvedValue(sampleCourse);
      prisma.courseOutcome.findFirst.mockResolvedValue({ id: 1 });
      prisma.courseModule.findFirst.mockResolvedValue({ id: 5 });
      prisma.assignment.create.mockResolvedValue({
        id: 1,
        title: assignmentDto.title,
      });

      const result = await service.create(
        10,
        assignmentDto as any,
        instructor,
      );

      expect(result).toEqual({
        id: 1,
        title: assignmentDto.title,
      });

      expect(prisma.assignment.create).toHaveBeenCalledWith({
        data: {
          courseId: 10,
          coId: 1,
          moduleId: 5,
          title: assignmentDto.title,
          category: assignmentDto.category,
          maxScore: 100,
          passingScore: 75,
          weightPercentage: 30,
          dueDate: new Date(assignmentDto.dueDate),
          rubrics: {
            create: [
              {
                criterionTitle: 'Technical Accuracy',
                criterionDesc: 'Evaluates correctness.',
                maxPoints: 40,
                weightPct: 40,
              },
            ],
          },
        },
        include: {
          rubrics: true,
          outcome: true,
          module: true,
        },
      });
    });
  });
});
