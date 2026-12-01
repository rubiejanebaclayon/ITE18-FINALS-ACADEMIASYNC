import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { EnrollmentsService } from "./enrollments.service";

describe("EnrollmentsService", () => {
  let service: EnrollmentsService;

  const prisma = {
    enrollment: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    course: {
      findUnique: jest.fn(),
    },
  };

  const student = { sub: 10, role: "STUDENT" };
  const instructor = { sub: 20, role: "INSTRUCTOR" };
  const admin = { sub: 1, role: "ADMIN" };

  const enrollmentRow = (overrides = {}) => ({
    id: 100,
    studentId: 10,
    courseId: 5,
    enrollmentStatus: "PENDING",
    finalGradeStatus: null,
    course: {
      id: 5,
      instructorId: 20,
    },
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();

    service = new EnrollmentsService(prisma as any);
  });

  describe("list", () => {
    it("should list all enrollments for ADMIN", async () => {
      prisma.enrollment.findMany.mockResolvedValue([]);

      await service.list(admin);

      expect(prisma.enrollment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
    });

    it("should only list the current student enrollments", async () => {
      prisma.enrollment.findMany.mockResolvedValue([]);

      await service.list(student);

      expect(prisma.enrollment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { studentId: student.sub },
        }),
      );
    });

    it("should only list courses assigned to the instructor", async () => {
      prisma.enrollment.findMany.mockResolvedValue([]);

      await service.list(instructor);

      expect(prisma.enrollment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            course: {
              is: {
                instructorId: instructor.sub,
              },
            },
          },
        }),
      );
    });
  });

  describe("request", () => {
    it("should allow a student to request enrollment", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 10,
        role: "STUDENT",
      });

      prisma.course.findUnique.mockResolvedValue({
        id: 5,
      });

      prisma.enrollment.create.mockResolvedValue({
        id: 100,
        enrollmentStatus: "PENDING",
      });

      const result = await service.request({ courseId: 5 }, student);

      expect(prisma.enrollment.create).toHaveBeenCalledWith({
        data: {
          studentId: 10,
          courseId: 5,
          enrollmentStatus: "PENDING",
        },
      });

      expect(result.enrollmentStatus).toBe("PENDING");
    });

    it("should reject enrollment requests from non-students", async () => {
      await expect(
        service.request({ courseId: 5 }, instructor),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("should reject when the student does not exist", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.course.findUnique.mockResolvedValue({ id: 5 });

      await expect(
        service.request({ courseId: 5 }, student),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject when the account is not a student", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 10,
        role: "INSTRUCTOR",
      });

      prisma.course.findUnique.mockResolvedValue({ id: 5 });

      await expect(
        service.request({ courseId: 5 }, student),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject when the course does not exist", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 10,
        role: "STUDENT",
      });

      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.request({ courseId: 5 }, student),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject duplicate enrollment records", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 10,
        role: "STUDENT",
      });

      prisma.course.findUnique.mockResolvedValue({ id: 5 });

      prisma.enrollment.create.mockRejectedValue({
        code: "P2002",
      });

      await expect(
        service.request({ courseId: 5 }, student),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it("should rethrow unexpected database errors", async () => {
      const databaseError = new Error("Database unavailable");

      prisma.user.findUnique.mockResolvedValue({
        id: 10,
        role: "STUDENT",
      });

      prisma.course.findUnique.mockResolvedValue({ id: 5 });
      prisma.enrollment.create.mockRejectedValue(databaseError);

      await expect(service.request({ courseId: 5 }, student)).rejects.toThrow(
        "Database unavailable",
      );
    });
  });

  describe("decide", () => {
    it("should allow the assigned instructor to approve a pending enrollment", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "PENDING",
            finalGradeStatus: null,
          }),
        )
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
          }),
        );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.decide(100, { status: "APPROVED" }, instructor);

      expect(prisma.enrollment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 100,
          enrollmentStatus: "PENDING",
          finalGradeStatus: null,
        },
        data: {
          enrollmentStatus: "APPROVED",
          facultyInChargeId: 20,
        },
      });
    });

    it("should reject a concurrent status update when the enrollment has changed", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
          finalGradeStatus: null,
        }),
      );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        service.decide(100, { status: "DROPPED" }, admin),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.enrollment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 100,
            enrollmentStatus: "APPROVED",
            finalGradeStatus: null,
          },
        }),
      );
    });

    it("should allow an ADMIN to manage an enrollment", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "PENDING",
            finalGradeStatus: null,
          }),
        )
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
          }),
        );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.decide(100, { status: "APPROVED" }, admin);

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should reject an instructor who is not assigned to the course", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(enrollmentRow());

      await expect(
        service.decide(
          100,
          { status: "APPROVED" },
          { sub: 99, role: "INSTRUCTOR" },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("should reject a student attempting to decide an enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(enrollmentRow());

      await expect(
        service.decide(100, { status: "APPROVED" }, student),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("should return not found for a missing enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(
        service.decide(100, { status: "APPROVED" }, admin),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("should reject an invalid enrollment status", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(enrollmentRow());

      await expect(
        service.decide(100, { status: "INVALID" }, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject DROPPED for a pending enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(enrollmentRow());

      await expect(
        service.decide(100, { status: "DROPPED" }, admin),
      ).rejects.toThrow(
        "Pending enrollments can only be approved or rejected.",
      );
    });

    it("should allow a pending enrollment to be rejected", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "PENDING",
            finalGradeStatus: null,
          }),
        )
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "REJECTED",
          }),
        );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.decide(100, { status: "REJECTED" }, admin);

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should allow an approved enrollment to be dropped", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
            finalGradeStatus: null,
          }),
        )
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "DROPPED",
          }),
        );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.decide(100, { status: "DROPPED" }, admin);

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should allow an approved enrollment to be withdrawn", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
            finalGradeStatus: null,
          }),
        )
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "WITHDRAWN",
          }),
        );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.decide(100, { status: "WITHDRAWN" }, admin);

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should prevent changing a rejected enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "REJECTED",
        }),
      );

      await expect(
        service.decide(100, { status: "APPROVED" }, admin),
      ).rejects.toThrow(
        "Rejected, dropped, and withdrawn enrollments cannot be changed.",
      );
    });

    it("should prevent changing a dropped enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "DROPPED",
        }),
      );

      await expect(
        service.decide(100, { status: "APPROVED" }, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should prevent changing a withdrawn enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "WITHDRAWN",
        }),
      );

      await expect(
        service.decide(100, { status: "APPROVED" }, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should prevent changing status after a final grade is recorded", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
          finalGradeStatus: "GRADED",
        }),
      );

      await expect(
        service.decide(100, { status: "DROPPED" }, admin),
      ).rejects.toThrow(
        "Enrollment status cannot be changed after a final grade has been recorded.",
      );
    });
  });

  describe("setFinalGrade", () => {
    it("should reject a concurrent final-grade update when no row is updated", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
          finalGradeStatus: null,
        }),
      );

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 2.0,
          },
          instructor,
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should record a valid numerical final grade", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
          }),
        )
        .mockResolvedValueOnce({
          id: 100,
          finalGrade: 1.75,
          finalGradeStatus: "GRADED",
        });

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      const result = await service.setFinalGrade(
        100,
        {
          status: "GRADED",
          finalGrade: 1.75,
          gradeRemarks: "Completed all requirements.",
        },
        instructor,
      );

      expect(prisma.enrollment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 100,
            enrollmentStatus: "APPROVED",
            finalGradeStatus: null,
          },
          data: expect.objectContaining({
            finalGrade: 1.75,
            finalGradeStatus: "GRADED",
            gradeRemarks: "Completed all requirements.",
            gradedById: instructor.sub,
          }),
        }),
      );

      const savedData = prisma.enrollment.updateMany.mock.calls[0][0].data;

      expect(savedData.gradedAt).toBeInstanceOf(Date);
      expect(result.finalGrade).toBe(1.75);
    });

    it("should allow an ADMIN to record a final grade", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
          }),
        )
        .mockResolvedValueOnce({
          id: 100,
          finalGrade: 2.0,
          finalGradeStatus: "GRADED",
        });

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      await service.setFinalGrade(
        100,
        {
          status: "GRADED",
          finalGrade: 2.0,
        },
        admin,
      );

      expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    });

    it("should reject an instructor who is not assigned to the course", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 1.5,
          },
          { sub: 99, role: "INSTRUCTOR" },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("should reject final grades for non-approved enrollments", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "PENDING",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 1.5,
          },
          admin,
        ),
      ).rejects.toThrow(
        "Final grades can only be recorded for approved enrollments.",
      );
    });

    it("should reject a numerical grade below 1.00", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 0.75,
          },
          admin,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject a numerical grade above 5.00", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 5.5,
          },
          admin,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject GRADED status without a numerical grade", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
        }),
      );

      await expect(
        service.setFinalGrade(100, { status: "GRADED" }, admin),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("should reject a second final-grade attempt", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
          finalGradeStatus: "GRADED",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 2.0,
          },
          instructor,
        ),
      ).rejects.toThrow(
        "A final grade has already been recorded for this enrollment.",
      );

      expect(prisma.enrollment.updateMany).not.toHaveBeenCalled();
    });
    it("should reject INC when a numerical grade is provided", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(
        enrollmentRow({
          enrollmentStatus: "APPROVED",
        }),
      );

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "INC",
            finalGrade: 2.0,
          },
          admin,
        ),
      ).rejects.toThrow("INC status must not have a numerical final grade.");

      expect(prisma.enrollment.updateMany).not.toHaveBeenCalled();
    });

    it("should record INC without a numerical grade", async () => {
      prisma.enrollment.findUnique
        .mockResolvedValueOnce(
          enrollmentRow({
            enrollmentStatus: "APPROVED",
          }),
        )
        .mockResolvedValueOnce({
          id: 100,
          finalGrade: null,
          finalGradeStatus: "INC",
        });

      prisma.enrollment.updateMany.mockResolvedValue({
        count: 1,
      });

      const result = await service.setFinalGrade(
        100,
        {
          status: "INC",
          gradeRemarks: "Incomplete requirements.",
        },
        instructor,
      );

      expect(prisma.enrollment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            finalGrade: null,
            finalGradeStatus: "INC",
            gradeRemarks: "Incomplete requirements.",
            gradedById: instructor.sub,
          }),
        }),
      );

      expect(result.finalGradeStatus).toBe("INC");
    });

    it("should return not found for a missing enrollment", async () => {
      prisma.enrollment.findUnique.mockResolvedValue(null);

      await expect(
        service.setFinalGrade(
          100,
          {
            status: "GRADED",
            finalGrade: 1.5,
          },
          admin,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
