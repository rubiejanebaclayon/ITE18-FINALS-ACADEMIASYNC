import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class EnrollmentsService {
  constructor(private prisma: PrismaService) {}

  async list(actor: any) {
    const where =
      actor.role === "ADMIN"
        ? {}
        : actor.role === "STUDENT"
          ? { studentId: actor.sub }
          : {
              course: {
                is: {
                  instructorId: actor.sub,
                },
              },
            };

    return this.prisma.enrollment.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            email: true,
            profile: true,
          },
        },
        course: true,
        facultyInCharge: {
          select: {
            id: true,
            email: true,
          },
        },
      },
      orderBy: {
        enrolledAt: "desc",
      },
    });
  }

  async request(dto: any, actor: any) {
    if (actor.role !== "STUDENT") {
      throw new ForbiddenException(
        "Only students can request course enrollment.",
      );
    }

    const studentId = actor.sub;

    const student = await this.prisma.user.findUnique({
      where: {
        id: studentId,
      },
    });

    const course = await this.prisma.course.findUnique({
      where: {
        id: Number(dto.courseId),
      },
    });

    if (!student || student.role !== "STUDENT" || !course) {
      throw new BadRequestException("Valid student and course are required.");
    }

    try {
      return await this.prisma.enrollment.create({
        data: {
          studentId,
          courseId: course.id,
          enrollmentStatus: "PENDING",
        },
      });
    } catch (e: any) {
      if (e.code === "P2002") {
        throw new ConflictException(
          "Student already has an enrollment record for this course.",
        );
      }

      throw e;
    }
  }

  async decide(id: number, dto: any, actor: any) {
    const row = await this.prisma.enrollment.findUnique({
      where: { id },
      include: { course: true },
    });

    if (!row) {
      throw new NotFoundException("Enrollment not found.");
    }

    // Only the assigned instructor or an administrator can manage enrollment.
    if (actor.role !== "ADMIN" && row.course.instructorId !== actor.sub) {
      throw new ForbiddenException(
        "Only the assigned faculty-in-charge or an administrator can manage enrollments.",
      );
    }

    // Validate the requested enrollment status.
    const allowedStatuses = ["APPROVED", "REJECTED", "DROPPED", "WITHDRAWN"];

    if (!allowedStatuses.includes(dto.status)) {
      throw new BadRequestException(
        "status must be APPROVED, REJECTED, DROPPED, or WITHDRAWN.",
      );
    }

    // PENDING enrollments can only be approved or rejected.
    if (
      row.enrollmentStatus === "PENDING" &&
      !["APPROVED", "REJECTED"].includes(dto.status)
    ) {
      throw new BadRequestException(
        "Pending enrollments can only be approved or rejected.",
      );
    }

    // APPROVED enrollments can remain approved, be dropped, or be withdrawn.
    if (
      row.enrollmentStatus === "APPROVED" &&
      !["APPROVED", "DROPPED", "WITHDRAWN"].includes(dto.status)
    ) {
      throw new BadRequestException(
        "Approved enrollments can only remain approved, be dropped, or be withdrawn.",
      );
    }

    // REJECTED, DROPPED, and WITHDRAWN are terminal enrollment statuses.
    if (
      ["REJECTED", "DROPPED", "WITHDRAWN"].includes(row.enrollmentStatus) &&
      dto.status !== row.enrollmentStatus
    ) {
      throw new BadRequestException(
        "Rejected, dropped, and withdrawn enrollments cannot be changed.",
      );
    }

    // Do not change the enrollment status after a final grade is recorded.
    if (row.enrollmentStatus !== dto.status && row.finalGradeStatus !== null) {
      throw new BadRequestException(
        "Enrollment status cannot be changed after a final grade has been recorded.",
      );
    }

    const isStatusChanging = row.enrollmentStatus !== dto.status;

    const result = await this.prisma.enrollment.updateMany({
      where: {
        id,
        enrollmentStatus: row.enrollmentStatus,
        ...(isStatusChanging ? { finalGradeStatus: null } : {}),
      },
      data: {
        enrollmentStatus: dto.status,
        facultyInChargeId:
          actor.role === "INSTRUCTOR" ? actor.sub : row.course.instructorId,
      },
    });

    if (result.count !== 1) {
      throw new ConflictException(
        "Enrollment changed while processing your request. Please refresh and try again.",
      );
    }

    const updatedEnrollment = await this.prisma.enrollment.findUnique({
      where: { id },
    });

    if (!updatedEnrollment) {
      throw new NotFoundException("Enrollment not found.");
    }

    return updatedEnrollment;
  }

  async setFinalGrade(id: number, dto: any, actor: any) {
    const row = await this.prisma.enrollment.findUnique({
      where: { id },
      include: { course: true },
    });

    if (!row) {
      throw new NotFoundException("Enrollment not found.");
    }

    if (actor.role !== "ADMIN" && row.course.instructorId !== actor.sub) {
      throw new ForbiddenException(
        "Only the assigned instructor or an administrator can record final grades.",
      );
    }

    if (row.enrollmentStatus !== "APPROVED") {
      throw new BadRequestException(
        "Final grades can only be recorded for approved enrollments.",
      );
    }

    if (row.finalGradeStatus !== null) {
      throw new BadRequestException(
        "A final grade has already been recorded for this enrollment.",
      );
    }

    if (dto.status === "GRADED") {
      if (
        dto.finalGrade === undefined ||
        dto.finalGrade === null ||
        dto.finalGrade < 1 ||
        dto.finalGrade > 5
      ) {
        throw new BadRequestException(
          "A numerical final grade between 1.00 and 5.00 is required for GRADED status.",
        );
      }
    } else if (dto.status === "INC") {
      if (dto.finalGrade !== undefined && dto.finalGrade !== null) {
        throw new BadRequestException(
          "INC status must not have a numerical final grade.",
        );
      }
    }

    // Atomically record the grade only if the enrollment
    // is still approved and has no existing final grade.
    const result = await this.prisma.enrollment.updateMany({
      where: {
        id,
        enrollmentStatus: "APPROVED",
        finalGradeStatus: null,
      },
      data: {
        finalGrade: dto.status === "GRADED" ? dto.finalGrade : null,
        finalGradeStatus: dto.status,
        gradeRemarks: dto.gradeRemarks ?? null,
        gradedById: actor.sub,
        gradedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      throw new ConflictException(
        "Enrollment changed or a final grade has already been recorded. Please refresh and try again.",
      );
    }

    const updatedEnrollment = await this.prisma.enrollment.findUnique({
      where: { id },
      include: {
        student: {
          select: {
            id: true,
            email: true,
            profile: true,
          },
        },
        course: true,
        gradedBy: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    });

    if (!updatedEnrollment) {
      throw new NotFoundException("Enrollment not found.");
    }

    return updatedEnrollment;
  }
}
