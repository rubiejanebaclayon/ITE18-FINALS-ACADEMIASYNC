
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { EnrollmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  async assertManager(courseId: number, actor: any) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    if (
      actor.role !== 'ADMIN' &&
      course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException(
        'You are not assigned to this course.',
      );
    }

    return course;
  }

  list(actor: any) {
    const where =
      actor.role === 'ADMIN'
        ? {}
        : actor.role === 'INSTRUCTOR'
          ? { instructorId: actor.sub }
          : {
              enrollments: {
                some: {
                  studentId: actor.sub,
                  enrollmentStatus: EnrollmentStatus.APPROVED,
                },
              },
            };

    return this.prisma.course.findMany({
      where,
      include: {
        instructor: {
          select: {
            id: true,
            email: true,
            profile: true,
          },
        },
      },
    });
  }

  async create(dto: any, actor: any) {
    const instructorId =
      actor.role === 'INSTRUCTOR'
        ? actor.sub
        : Number(dto.instructorId);

    const instructor = await this.prisma.user.findUnique({
      where: { id: instructorId },
    });

    if (!instructor || instructor.role !== 'INSTRUCTOR') {
      throw new BadRequestException(
        'A valid instructor account is required.',
      );
    }

    return this.prisma.course.create({
      data: {
        courseCode: dto.courseCode,
        title: dto.title,
        description: dto.description,
        instructorId,
      },
    });
  }

  async modules(courseId: number, actor: any) {
    await this.assertReadable(courseId, actor);

    return this.prisma.courseModule.findMany({
      where: {
        courseId,
        ...(actor.role === 'STUDENT' ? { isPublished: true } : {}),
      },
      orderBy: { sequenceOrder: 'asc' },
    });
  }

  async createModule(courseId: number, dto: any, actor: any) {
    await this.assertManager(courseId, actor);

    if (dto.sequenceOrder < 1) {
      throw new BadRequestException(
        'sequenceOrder must be at least 1.',
      );
    }

    return this.prisma.courseModule.create({
      data: {
        courseId,
        title: dto.title,
        summary: dto.summary,
        sequenceOrder: dto.sequenceOrder,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  async announcements(courseId: number, actor: any) {
    await this.assertReadable(courseId, actor);

    return this.prisma.courseAnnouncement.findMany({
      where: {
        courseId,
        ...(actor.role === 'STUDENT' ? { isPublished: true } : {}),
      },
      orderBy: [
        { isPinned: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async createAnnouncement(courseId: number, dto: any, actor: any) {
    await this.assertManager(courseId, actor);

    return this.prisma.courseAnnouncement.create({
      data: {
        courseId,
        authorId: actor.sub,
        title: dto.title,
        content: dto.content,
        isPinned: !!dto.isPinned,
         isPublished: dto.isPublished ?? true,
      },
    });
  }

  async outcomes(courseId: number, actor: any) {
    await this.assertReadable(courseId, actor);

    return this.prisma.courseOutcome.findMany({
      where: { courseId },
      orderBy: { id: 'asc' },
    });
  }

  async createOutcome(courseId: number, dto: any, actor: any) {
    await this.assertManager(courseId, actor);

    return this.prisma.courseOutcome.create({
      data: {
        courseId,
        coCode: dto.coCode,
        description: dto.description,
        targetPct: dto.targetPct ?? 60,
      },
    });
  }

  async assertReadable(courseId: number, actor: any) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
    });

    if (!course) {
      throw new NotFoundException('Course not found.');
    }

    if (
      actor.role === 'INSTRUCTOR' &&
      course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException();
    }

    if (actor.role === 'STUDENT') {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: actor.sub,
            courseId,
          },
        },
      });

      if (
        !enrollment ||
        enrollment.enrollmentStatus !== EnrollmentStatus.APPROVED
      ) {
        throw new ForbiddenException(
          'Approved enrollment required.',
        );
      }
    }
  }
}
