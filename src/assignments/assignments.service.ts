
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';

@Injectable()
export class AssignmentsService {
  constructor(private prisma: PrismaService) {}

  async list(courseId: number, actor: any) {
    // Allow only recognized account roles.
    if (!actor || !['ADMIN', 'INSTRUCTOR', 'STUDENT'].includes(actor.role)) {
      throw new ForbiddenException('Invalid user role.');
    }

    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    // Instructors can only view assignments in their assigned courses.
    if (
      actor.role === 'INSTRUCTOR' &&
      course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException(
        'You are not assigned to this course.',
      );
    }

    // Students must have an approved enrollment.
    if (actor.role === 'STUDENT') {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: actor.sub,
            courseId,
          },
        },
      });

      if (enrollment?.enrollmentStatus !== 'APPROVED') {
        throw new ForbiddenException(
          'Approved enrollment required.',
        );
      }
    }

    return this.prisma.assignment.findMany({
      where: { courseId },
      include: {
        outcome: true,
        module: true,
        rubrics: true,
      },
    });
  }

  async create(
    courseId: number,
    dto: CreateAssignmentDto,
    actor: any,
  ) {
    // Only administrators and instructors can create assignments.
    if (!actor || !['ADMIN', 'INSTRUCTOR'].includes(actor.role)) {
      throw new ForbiddenException(
        'Only administrators and instructors can create assignments.',
      );
    }

    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    // Instructors can only create assignments for their own courses.
    // Administrators are allowed to manage all courses.
    if (
      actor.role === 'INSTRUCTOR' &&
      course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException(
        'You are not assigned to this course.',
      );
    }

    // Verify that the Course Outcome belongs to this course.
    const outcome = await this.prisma.courseOutcome.findFirst({
      where: {
        id: dto.coId,
        courseId,
      },
    });

    if (!outcome) {
      throw new BadRequestException(
        'coId must identify a Course Outcome belonging to this course.',
      );
    }

    // If a module is provided, verify that it belongs to this course.
    if (dto.moduleId !== undefined) {
      const module = await this.prisma.courseModule.findFirst({
        where: {
          id: dto.moduleId,
          courseId,
        },
      });

      if (!module) {
        throw new BadRequestException(
          'moduleId must belong to this course.',
        );
      }
    }

    // Validate score limits.
    if (
      dto.maxScore <= 0 ||
      dto.passingScore < 0 ||
      dto.passingScore > dto.maxScore
    ) {
      throw new BadRequestException('Invalid score limits.');
    }

    return this.prisma.assignment.create({
      data: {
        courseId,
        coId: dto.coId,
        moduleId: dto.moduleId ?? null,
        title: dto.title,
        category: dto.category,
        maxScore: dto.maxScore,
        passingScore: dto.passingScore,
        weightPercentage: dto.weightPercentage,
        dueDate: new Date(dto.dueDate),

        rubrics: {
          create: (dto.rubrics ?? []).map((rubric) => ({
            criterionTitle: rubric.criterionTitle,
            criterionDesc: rubric.criterionDesc,
            maxPoints: rubric.maxPoints,
            weightPct: rubric.weightPct,
          })),
        },
      },
      include: {
        rubrics: true,
        outcome: true,
        module: true,
      },
    });
  }
}
