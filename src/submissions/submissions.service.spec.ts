
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SubmissionsService } from './submissions.service';

describe('SubmissionsService', () => {
  let service: SubmissionsService;

  const tx = {
    submission: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    submissionAttachment: {
      createMany: jest.fn(),
    },
   submissionHistory: {
  count: jest.fn(),
  create: jest.fn(),
  findMany: jest.fn(),
  findFirst: jest.fn(),
},
  };

  const prisma = {
    assignment: {
      findUnique: jest.fn(),
    },
    enrollment: {
      findUnique: jest.fn(),
    },
    submission: {
      findUnique: jest.fn(),
    },
    course: {
      findUnique: jest.fn(),
    },
    courseOutcome: {
      findMany: jest.fn(),
    },
    submissionHistory: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const student = { sub: 10, role: 'STUDENT' };
  const instructor = { sub: 20, role: 'INSTRUCTOR' };
  const admin = { sub: 1, role: 'ADMIN' };

  const assignmentRow = (overrides = {}) => ({
    id: 50,
    courseId: 5,
    maxScore: 100,
    passingScore: 75,
    dueDate: new Date('2099-12-31T23:59:59.000Z'),
    ...overrides,
  });

  const submissionRow = (overrides = {}) => ({
    id: 100,
    assignmentId: 50,
    studentId: 10,
    contentUrl: 'https://example.com/submission.pdf',
    submissionStatus: 'SUBMITTED',
    rawScore: null,
    percentageScore: null,
    performanceStatus: 'PENDING',
    feedback: null,
    assignment: {
      id: 50,
      courseId: 5,
      maxScore: 100,
      passingScore: 75,
      course: {
        id: 5,
        instructorId: 20,
      },
    },
    ...overrides,
  });

  const setupApprovedEnrollment = () => {
    prisma.assignment.findUnique.mockResolvedValue(
      assignmentRow(),
    );

    prisma.enrollment.findUnique.mockResolvedValue({
      id: 200,
      studentId: 10,
      courseId: 5,
      enrollmentStatus: 'APPROVED',
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      async (callback: any) => callback(tx),
    );

    tx.submissionAttachment.createMany.mockResolvedValue({
      count: 1,
    });

    tx.submissionHistory.count.mockResolvedValue(0);
    tx.submissionHistory.findFirst.mockResolvedValue({
  revisionNumber: 1,
});
    tx.submissionHistory.create.mockResolvedValue({});
  });

  beforeEach(() => {
    service = new SubmissionsService(prisma as any);
  });

  describe('submit', () => {
  it('should allow an enrolled student to submit an assignment', async () => {
      setupApprovedEnrollment();

      tx.submission.create.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      const result = await service.submit(
        50,
        {
          contentUrl: 'https://example.com/submission.pdf',
        },
        student,
      );

      expect(tx.submission.create).toHaveBeenCalledWith({
        data: {
          assignmentId: 50,
          studentId: 10,
          contentUrl: 'https://example.com/submission.pdf',
          submissionStatus: 'SUBMITTED',
        },
      });

      expect(tx.submissionHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            submissionId: 100,
            actedById: 10,
            versionNumber: 1,
            statusSnapshot: 'SUBMITTED',
            remarks: 'Initial submission',
          }),
        }),
      );

      expect(result).toBeDefined();
    });

    it('should reject submission when the assignment does not exist', async () => {
      prisma.assignment.findUnique.mockResolvedValue(null);

      await expect(
        service.submit(
          50,
          { contentUrl: 'https://example.com/file.pdf' },
          student,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should reject submission from a non-student', async () => {
      prisma.assignment.findUnique.mockResolvedValue(
        assignmentRow(),
      );

      await expect(
        service.submit(
          50,
          { contentUrl: 'https://example.com/file.pdf' },
          instructor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should reject submission without approved enrollment', async () => {
      prisma.assignment.findUnique.mockResolvedValue(
        assignmentRow(),
      );

      prisma.enrollment.findUnique.mockResolvedValue({
        enrollmentStatus: 'PENDING',
      });

      await expect(
        service.submit(
          50,
          { contentUrl: 'https://example.com/file.pdf' },
          student,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should save optional attachments', async () => {
      setupApprovedEnrollment();

      tx.submission.create.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      await service.submit(
        50,
        {
          contentUrl: 'https://example.com/submission.pdf',
          attachments: [
            {
              fileName: 'supporting-file.pdf',
              fileUrl: 'https://example.com/supporting-file.pdf',
              fileType: 'application/pdf',
            },
          ],
        },
        student,
      );

      expect(
        tx.submissionAttachment.createMany,
      ).toHaveBeenCalledWith({
        data: [
          {
            submissionId: 100,
            fileName: 'supporting-file.pdf',
            fileUrl: 'https://example.com/supporting-file.pdf',
            fileType: 'application/pdf',
          },
        ],
      });
    });



it('should append new attachments when resubmitting a returned submission', async () => {
  setupApprovedEnrollment();

  tx.submission.findUnique
    .mockResolvedValueOnce({
      id: 100,
      submissionStatus: 'RETURNED',
    })
    .mockResolvedValueOnce(
      submissionRow({
        submissionStatus: 'SUBMITTED',
      }),
    );

  tx.submission.update.mockResolvedValue(
    submissionRow({
      submissionStatus: 'SUBMITTED',
    }),
  );

  tx.submissionHistory.count.mockResolvedValue(1);

  await service.submit(
    50,
    {
      contentUrl: 'https://example.com/revised.pdf',
      attachments: [
        {
          fileName: 'new-supporting-file.pdf',
          fileUrl: 'https://example.com/new-supporting-file.pdf',
          fileType: 'application/pdf',
        },
      ],
    },
    student,
    true,
  );

  expect(tx.submissionAttachment.createMany).toHaveBeenCalledWith({
    data: [
      {
        submissionId: 100,
        fileName: 'new-supporting-file.pdf',
        fileUrl: 'https://example.com/new-supporting-file.pdf',
        fileType: 'application/pdf',
      },
    ],
  });

  expect(tx.submissionAttachment.createMany).toHaveBeenCalledTimes(1);
});


    it('should resubmit a returned submission', async () => {
      setupApprovedEnrollment();

      tx.submission.findUnique
        .mockResolvedValueOnce({
          id: 100,
          submissionStatus: 'RETURNED',
        })
        .mockResolvedValueOnce(
          submissionRow({
            submissionStatus: 'SUBMITTED',
          }),
        );

      tx.submission.update.mockResolvedValue(
        submissionRow({
          submissionStatus: 'SUBMITTED',
        }),
      );

      tx.submissionHistory.count.mockResolvedValue(1);

      await service.submit(
        50,
        {
          contentUrl: 'https://example.com/revised.pdf',
        },
        student,
        true,
      );

      expect(tx.submission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 100 },
          data: expect.objectContaining({
            contentUrl: 'https://example.com/revised.pdf',
            submissionStatus: 'SUBMITTED',
            rawScore: null,
            percentageScore: null,
            performanceStatus: 'PENDING',
            feedback: null,
            gradedAt: null,
          }),
        }),
      );

      expect(tx.submissionHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            versionNumber: 2,
             revisionNumber: 2,
            remarks: 'Resubmission',
          }),
        }),
      );
    });
    it('should reject resubmission after the assignment deadline', async () => {
  setupApprovedEnrollment();

  prisma.assignment.findUnique.mockResolvedValue(
    assignmentRow({
      dueDate: new Date('2000-01-01T00:00:00.000Z'),
    }),
  );

  await expect(
    service.submit(
      50,
      { contentUrl: 'https://example.com/revised.pdf' },
      student,
      true,
    ),
  ).rejects.toBeInstanceOf(ConflictException);

  expect(prisma.$transaction).not.toHaveBeenCalled();
});

    it('should reject resubmission when no previous submission exists', async () => {
      setupApprovedEnrollment();

      tx.submission.findUnique.mockResolvedValue(null);

      await expect(
        service.submit(
          50,
          { contentUrl: 'https://example.com/revised.pdf' },
          student,
          true,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('should reject resubmission when the previous submission was not returned', async () => {
      setupApprovedEnrollment();

      tx.submission.findUnique.mockResolvedValue(
        submissionRow({
          submissionStatus: 'GRADED',
        }),
      );

      await expect(
        service.submit(
          50,
          { contentUrl: 'https://example.com/revised.pdf' },
          student,
          true,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('grade', () => {
    it('should grade a submission and calculate its percentage', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.update.mockResolvedValue({
        id: 100,
        submissionStatus: 'GRADED',
        rawScore: 85,
        percentageScore: 85,
        performanceStatus: 'PASSED',
      });


      const result = await service.grade(
        100,
        {
          status: 'GRADED',
          rawScore: 85,
          feedback: 'Good work.',
        },
        instructor,
      );

      expect(tx.submissionHistory.create).toHaveBeenCalledWith(
  expect.objectContaining({
    data: expect.objectContaining({
      revisionNumber: 1,
      statusSnapshot: 'GRADED',
    }),
  }),
);

      expect(tx.submission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 100 },
          data: expect.objectContaining({
            submissionStatus: 'GRADED',
            rawScore: 85,
            percentageScore: 85,
            performanceStatus: 'PASSED',
            gradedById: 20,
            feedback: 'Good work.',
          }),
        }),
      );

      expect(
        tx.submission.update.mock.calls[0][0].data.gradedAt,
      ).toBeInstanceOf(Date);

      expect(result.rawScore).toBe(85);
    });

    it('should mark a submission as NEEDS_IMPROVEMENT when below passing score', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.update.mockResolvedValue({
        id: 100,
        performanceStatus: 'NEEDS_IMPROVEMENT',
      });

      await service.grade(
        100,
        {
          status: 'GRADED',
          rawScore: 60,
        },
        instructor,
      );

      expect(tx.submission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            performanceStatus: 'NEEDS_IMPROVEMENT',
          }),
        }),
      );
    });

    it('should reject grading when the submission does not exist', async () => {
      prisma.submission.findUnique.mockResolvedValue(null);

      await expect(
        service.grade(
          100,
          { status: 'GRADED', rawScore: 85 },
          instructor,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should reject grading by an instructor not assigned to the course', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      await expect(
        service.grade(
          100,
          { status: 'GRADED', rawScore: 85 },
          { sub: 99, role: 'INSTRUCTOR' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should reject a score below zero', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      await expect(
        service.grade(
          100,
          { status: 'GRADED', rawScore: -1 },
          instructor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should reject a score above the maximum score', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      await expect(
        service.grade(
          100,
          { status: 'GRADED', rawScore: 101 },
          instructor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should allow an ADMIN to grade a submission', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.update.mockResolvedValue({ id: 100 });

      await service.grade(
        100,
        {
          status: 'GRADED',
          rawScore: 90,
        },
        admin,
      );

      expect(tx.submission.update).toHaveBeenCalled();
    });

    it('should return a submission for revision', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      tx.submission.update.mockResolvedValue({
        id: 100,
        submissionStatus: 'RETURNED',
      });


      const result = await service.grade(
        100,
        {
          status: 'RETURNED',
          remarks: 'Please revise your work.',
          feedback: 'Add more details.',
        },
        instructor,
      );

      expect(tx.submissionHistory.create).toHaveBeenCalledWith(
  expect.objectContaining({
    data: expect.objectContaining({
      revisionNumber: 1,
      statusSnapshot: 'RETURNED',
    }),
  }),
);

      expect(tx.submission.update).toHaveBeenCalledWith({
        where: { id: 100 },
        data: {
          submissionStatus: 'RETURNED',
          feedback: 'Add more details.',
          gradedById: 20,
        },
      });

      expect(result.submissionStatus).toBe('RETURNED');
    });
  });

  describe('histories', () => {
    it('should return submission histories', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      prisma.submissionHistory.findMany.mockResolvedValue([
        { versionNumber: 1 },
        { versionNumber: 2 },
      ]);

      const result = await service.histories(100, student);

      expect(
        prisma.submissionHistory.findMany,
      ).toHaveBeenCalledWith({
        where: { submissionId: 100 },
        orderBy: { versionNumber: 'asc' },
      });

      expect(result).toHaveLength(2);
    });

    it('should reject access when the submission does not exist', async () => {
      prisma.submission.findUnique.mockResolvedValue(null);

      await expect(
        service.histories(100, student),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should prevent a student from viewing another student submission history', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow({
          studentId: 99,
        }),
      );

      await expect(
        service.histories(100, student),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('should prevent an unassigned instructor from viewing histories', async () => {
      prisma.submission.findUnique.mockResolvedValue(
        submissionRow(),
      );

      await expect(
        service.histories(
          100,
          { sub: 99, role: 'INSTRUCTOR' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('attainment', () => {
    const outcomeRow = (targetPct = 60) => ({
      id: 1,
      coCode: 'CO1',
      description: 'Apply programming concepts.',
      targetPct,
      assignments: [
        {
          id: 50,
          maxScore: 100,
          submissions: [
            {
              assignmentId: 50,
              rawScore: 85,
            },
          ],
        },
      ],
    });

    it('should calculate course outcome attainment', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 5,
        instructorId: 20,
      });

      prisma.courseOutcome.findMany.mockResolvedValue([
        outcomeRow(60),
      ]);

      const result = await service.attainment(
        5,
        10,
        student,
      );

      expect(result.course_id).toBe(5);
      expect(result.student_id).toBe(10);
      expect(result.outcomes[0]).toEqual(
        expect.objectContaining({
          co_code: 'CO1',
          points_earned: 85,
          points_possible: 100,
          co_score_pct: 85,
          numerical_grade: 1.75,
          attained: true,
        }),
      );
    });

    it('should return not found when the course does not exist', async () => {
      prisma.course.findUnique.mockResolvedValue(null);

      await expect(
        service.attainment(5, 10, student),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should prevent a student from viewing another student attainment', async () => {
      await expect(
        service.attainment(5, 99, student),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.course.findUnique).not.toHaveBeenCalled();
    });

    it('should prevent an unassigned instructor from viewing attainment', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 5,
        instructorId: 20,
      });

      await expect(
        service.attainment(
          5,
          10,
          { sub: 99, role: 'INSTRUCTOR' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

   it('should report zero attainment when assignments have no graded submissions', async () => {
      prisma.course.findUnique.mockResolvedValue({
        id: 5,
        instructorId: 20,
      });

      prisma.courseOutcome.findMany.mockResolvedValue([
        {
          id: 1,
          coCode: 'CO1',
          description: 'Apply programming concepts.',
          targetPct: 60,
          assignments: [
            {
              id: 50,
              maxScore: 100,
              submissions: [],
            },
          ],
        },
      ]);

      const result = await service.attainment(
        5,
        10,
        student,
      );

            expect(result.outcomes[0].co_score_pct).toBe(0);
      expect(result.outcomes[0].numerical_grade).toBe(5);
      expect(result.outcomes[0].attained).toBe(false);
    });

    it.each([
      [97, 1.00],
      [93, 1.25],
      [89, 1.50],
      [85, 1.75],
      [80, 2.00],
      [75, 2.25],
      [70, 2.50],
      [65, 2.75],
      [60, 3.00],
      [59, 5.00],
    ])(
      'should convert percentage %i to numerical grade %f',
      async (percentage, expectedGrade) => {
        prisma.course.findUnique.mockResolvedValue({
          id: 5,
          instructorId: 20,
        });

        prisma.courseOutcome.findMany.mockResolvedValue([
          {
            id: 1,
            coCode: 'CO1',
            description: 'Apply programming concepts.',
            targetPct: 60,
            assignments: [
              {
                id: 50,
                maxScore: 100,
                submissions: [
                  {
                    assignmentId: 50,
                    rawScore: percentage,
                  },
                ],
              },
            ],
          },
        ]);

        const result = await service.attainment(
          5,
          10,
          student,
        );

        expect(
          result.outcomes[0].numerical_grade,
        ).toBe(expectedGrade);
      },
    );
  });
});
