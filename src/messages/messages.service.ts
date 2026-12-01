
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateMessageDto } from './dto/create-message.dto';

@Injectable()
export class MessagesService {
  constructor(private prisma: PrismaService) {}

  async list(actor: any) {
    return this.prisma.message.findMany({
      where: {
        OR: [
          { senderId: actor.sub },
          { recipientId: actor.sub },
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
  }

  async getOne(id: number, actor: any) {
    const message = await this.prisma.message.findFirst({
      where: {
        id,
        OR: [
          { senderId: actor.sub },
          { recipientId: actor.sub },
        ],
      },
      include: {
        sender: {
          select: { id: true, email: true, role: true },
        },
        recipient: {
          select: { id: true, email: true, role: true },
        },
      },
    });

    if (!message) {
      throw new NotFoundException('Message not found.');
    }

    return message;
  }

  async send(dto: CreateMessageDto, actor: any) {
    const recipient = await this.prisma.user.findUnique({
      where: { id: dto.recipientId },
    });

    if (!recipient) {
      throw new BadRequestException('Recipient does not exist.');
    }

    if (recipient.id === actor.sub) {
      throw new BadRequestException(
        'You cannot message yourself.',
      );
    }

    if (
      actor.role === 'STUDENT' &&
      recipient.role === 'INSTRUCTOR'
    ) {
      if (!dto.courseId) {
        throw new ForbiddenException(
          'Course context is required.',
        );
      }

      const enrolled = await this.prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: actor.sub,
            courseId: dto.courseId,
          },
        },
      });

      if (enrolled?.enrollmentStatus !== 'APPROVED') {
        throw new ForbiddenException(
          'Messages to instructors require approved enrollment.',
        );
      }

      const course = await this.prisma.course.findFirst({
        where: {
          id: dto.courseId,
          instructorId: recipient.id,
        },
      });

      if (!course) {
        throw new ForbiddenException(
          'Recipient is not the instructor of this course.',
        );
      }
    } else if (
      actor.role === 'INSTRUCTOR' &&
      recipient.role === 'STUDENT'
    ) {
      if (!dto.courseId) {
        throw new ForbiddenException(
          'Course context is required.',
        );
      }

      const course = await this.prisma.course.findFirst({
        where: {
          id: dto.courseId,
          instructorId: actor.sub,
        },
      });

      const enrolled = await this.prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: recipient.id,
            courseId: dto.courseId,
          },
        },
      });

      if (
        !course ||
        enrolled?.enrollmentStatus !== 'APPROVED'
      ) {
        throw new ForbiddenException(
          'You can only message students enrolled in your course.',
        );
      }
    } else if (
      actor.role !== 'ADMIN' &&
      recipient.role !== 'ADMIN' &&
      actor.role === recipient.role
    ) {
      throw new ForbiddenException(
        'Messaging is limited to authorized academic contacts.',
      );
    } else if (
      actor.role === 'ADMIN' &&
      recipient.role === 'ADMIN'
    ) {
      throw new ForbiddenException(
        'Admin-to-admin messaging is not allowed.',
      );
    }

    return this.prisma.message.create({
      data: {
        senderId: actor.sub,
        recipientId: recipient.id,
        courseId: dto.courseId ?? null,
        subject: dto.subject,
        body: dto.body,
      },
    });
  }

  async markAsRead(id: number, actor: any) {
    const message = await this.prisma.message.findFirst({
      where: {
        id,
        recipientId: actor.sub,
      },
    });

    if (!message) {
      throw new NotFoundException(
        'Message not found or you are not the recipient.',
      );
    }

    if (message.isRead) {
      return message;
    }

    return this.prisma.message.update({
      where: { id },
      data: { isRead: true },
    });
  }
}
