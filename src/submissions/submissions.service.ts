
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SubmissionsService {
  constructor(private prisma: PrismaService) {}

  // ==========================================
  // STUDENT SUBMISSION
  // ==========================================
  async submit(
    assignmentId: number,
    dto: any,
    actor: any,
    resubmit = false,
  ) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
    });

    if (!assignment) {
      throw new NotFoundException('Assignment not found.');
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: actor.sub,
          courseId: assignment.courseId,
        },
      },
    });

    if (
      actor.role !== 'STUDENT' ||
      enrollment?.enrollmentStatus !== 'APPROVED'
    ) {
      throw new ForbiddenException(
        'Approved course enrollment is required.',
      );
    }
    if (resubmit && new Date() > assignment.dueDate) {
  throw new ConflictException(
    'The assignment deadline has passed. Resubmission is no longer allowed.',
  );
}

    const status =
      new Date() <= assignment.dueDate ? 'SUBMITTED' : 'LATE';

    return this.prisma.$transaction(async (tx) => {
      let submission: any;

      // RESUBMISSION
      if (resubmit) {
        submission = await tx.submission.findUnique({
          where: {
            assignmentId_studentId: {
              assignmentId,
              studentId: actor.sub,
            },
          },
        });

        if (
          !submission ||
          submission.submissionStatus !== 'RETURNED'
        ) {
          throw new ConflictException(
            'Only a returned submission can be resubmitted.',
          );
        }

        submission = await tx.submission.update({
          where: { id: submission.id },
          data: {
            contentUrl: dto.contentUrl,
            submissionStatus: status,
            submittedAt: new Date(),
            rawScore: null,
            percentageScore: null,
            performanceStatus: 'PENDING',
            feedback: null,
            gradedAt: null,
          },
        });
      }

      // INITIAL SUBMISSION
      else {
        try {
          submission = await tx.submission.create({
            data: {
              assignmentId,
              studentId: actor.sub,
              contentUrl: dto.contentUrl,
              submissionStatus: status,
            },
          });
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          ) {
            throw new ConflictException(
              'A submission already exists for this assignment.',
            );
          }

          throw error;
        }
      }

      // ATTACHMENTS
      if (dto.attachments?.length) {
        await tx.submissionAttachment.createMany({
          data: dto.attachments.map((a: any) => ({
            submissionId: submission.id,
            fileName: a.fileName,
            fileUrl: a.fileUrl,
            fileType: a.fileType,
          })),
        });
      }

      /// SUBMISSION HISTORY
const previous = await tx.submissionHistory.count({
  where: { submissionId: submission.id },
});

let revisionNumber = 1;

if (resubmit) {
  const latestHistory = await tx.submissionHistory.findFirst({
    where: { submissionId: submission.id },
    orderBy: { versionNumber: 'desc' },
    select: { revisionNumber: true },
  });

  revisionNumber = (latestHistory?.revisionNumber ?? 1) + 1;
}

await tx.submissionHistory.create({
  data: {
    submissionId: submission.id,
    actedById: actor.sub,
    versionNumber: previous + 1,
    revisionNumber: revisionNumber,
    statusSnapshot: status,
    contentUrlSnapshot: dto.contentUrl,
    remarks: resubmit
      ? 'Resubmission'
      : 'Initial submission',
  },
});

return tx.submission.findUnique({
  where: { id: submission.id },
  include: {
    attachments: true,
    histories: true,
  },
});
});
}

  // ==========================================
  // INSTRUCTOR GRADING
  // ==========================================
  async grade(id: number, dto: any, actor: any) {
    const sub = await this.prisma.submission.findUnique({
      where: { id },
      include: {
        assignment: {
          include: { course: true },
        },
      },
    });

    if (!sub) {
      throw new NotFoundException('Submission not found.');
    }

    if (
      actor.role === 'INSTRUCTOR' &&
      sub.assignment.course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException(
        'You are not assigned to this course.',
      );
    }

    // RETURN SUBMISSION FOR REVISION
    if (dto.status === 'RETURNED') {
      return this.recordAction(
        sub,
        actor,
        'RETURNED',
        null,
        dto.remarks || 'Returned for revision',
        dto.feedback,
      );
    }

    // VALIDATE SCORE
    const score = Number(dto.rawScore);

    if (
      !Number.isFinite(score) ||
      score < 0 ||
      score > sub.assignment.maxScore
    ) {
      throw new BadRequestException(
        'rawScore must be between 0 and maxScore.',
      );
    }

    const percentage =
      (score / sub.assignment.maxScore) * 100;

    const performance =
      score >= sub.assignment.passingScore
        ? 'PASSED'
        : 'NEEDS_IMPROVEMENT';

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.submission.update({
        where: { id },
        data: {
          submissionStatus: 'GRADED',
          rawScore: score,
          percentageScore: percentage,
          performanceStatus: performance,
          gradedById: actor.sub,
          gradedAt: new Date(),
          feedback: dto.feedback,
        },
      });

      const count = await tx.submissionHistory.count({
        where: { submissionId: id },
      });
      const latestHistory = await tx.submissionHistory.findFirst({
  where: { submissionId: id },
  orderBy: { versionNumber: 'desc' },
  select: { revisionNumber: true },
});

      await tx.submissionHistory.create({
  data: {
    submissionId: id,
    actedById: actor.sub,
    versionNumber: count + 1,
    revisionNumber: latestHistory?.revisionNumber ?? 1,
    statusSnapshot: 'GRADED',
    contentUrlSnapshot: sub.contentUrl,
    scoreSnapshot: score,
    remarks: dto.remarks || dto.feedback,
  },
});

      return updated;
    });
  }

  // ==========================================
  // RECORD SUBMISSION ACTION
  // ==========================================
  async recordAction(
    sub: any,
    actor: any,
    status: any,
    score: any,
    remarks: string,
    feedback?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.submission.update({
        where: { id: sub.id },
        data: {
          submissionStatus: status,
          feedback,
          gradedById: actor.sub,
        },
      });

      const count = await tx.submissionHistory.count({
        where: { submissionId: sub.id },
      });
      const latestHistory = await tx.submissionHistory.findFirst({
  where: { submissionId: sub.id },
  orderBy: { versionNumber: 'desc' },
  select: { revisionNumber: true },
});

      await tx.submissionHistory.create({
        data: {
          submissionId: sub.id,
          actedById: actor.sub,
          versionNumber: count + 1,
          revisionNumber: latestHistory?.revisionNumber ?? 1,
          statusSnapshot: status,
          contentUrlSnapshot: sub.contentUrl,
          scoreSnapshot: score,
          remarks,
        },
      });

      return updated;
    });
  }

  // ==========================================
  // VIEW SUBMISSION HISTORY
  // ==========================================
  async histories(id: number, actor: any) {
    const sub = await this.prisma.submission.findUnique({
      where: { id },
      include: {
        assignment: {
          include: { course: true },
        },
      },
    });

    if (!sub) {
      throw new NotFoundException('Submission not found.');
    }

    if (
      actor.role === 'STUDENT' &&
      sub.studentId !== actor.sub
    ) {
      throw new ForbiddenException();
    }

    if (
      actor.role === 'INSTRUCTOR' &&
      sub.assignment.course.instructorId !== actor.sub
    ) {
      throw new ForbiddenException();
    }

    return this.prisma.submissionHistory.findMany({
      where: { submissionId: id },
      orderBy: { versionNumber: 'asc' },
    });
  }

  // ==========================================
  // CONVERT PERCENTAGE TO NUMERICAL GRADE
  // ==========================================
  private getNumericalGrade(
    pct: number | null,
  ): number | null {
    if (pct === null) return null;

    if (pct >= 97) return 1.0;
    if (pct >= 93) return 1.25;
    if (pct >= 89) return 1.5;
    if (pct >= 85) return 1.75;
    if (pct >= 80) return 2.0;
    if (pct >= 75) return 2.25;
    if (pct >= 70) return 2.5;
    if (pct >= 65) return 2.75;
    if (pct >= 60) return 3.0;

    return 5.0;
  }

  // ==========================================
  // COURSE OUTCOME ATTAINMENT
  // ==========================================
  async attainment(
    courseId: number,
    studentId: number,
    actor: any,
  ) {
    if (
      actor.role === 'STUDENT' &&
      actor.sub !== studentId
    ) {
      throw new ForbiddenException();
    }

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

    const outcomes = await this.prisma.courseOutcome.findMany({
      where: { courseId },
      include: {
        assignments: {
          include: {
            submissions: {
              where: {
                studentId,
                submissionStatus: 'GRADED',
              },
            },
          },
        },
      },
    });

    return {
      course_id: courseId,
      student_id: studentId,

      outcomes: outcomes.map((co) => {
        // Only graded submissions contribute earned points.
        const graded = co.assignments.flatMap(
          (assignment) => assignment.submissions,
        );

        const earned = graded.reduce(
          (sum, submission) =>
            sum + (submission.rawScore ?? 0),
          0,
        );

        // All assignments contribute possible points,
        // including assignments without graded submissions.
        const max = co.assignments.reduce(
          (sum, assignment) =>
            sum + assignment.maxScore,
          0,
        );

        const pct = max > 0
  ? Number(((earned / max) * 100).toFixed(2))
  : null;

        return {
          co_code: co.coCode,
          description: co.description,
          points_earned: earned,
          points_possible: max,
          co_score_pct: pct,
          numerical_grade: this.getNumericalGrade(pct),
          target_pct: Number(co.targetPct),
          attained:
            pct === null
              ? null
              : pct >= Number(co.targetPct),
        };
      }),
    };
  }
}
