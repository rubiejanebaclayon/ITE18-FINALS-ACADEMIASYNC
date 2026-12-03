
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async issueTokens(user: any) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as JwtSignOptions['expiresIn'],
      },
    );

    const refreshToken = randomBytes(48).toString('hex');
    const days = Number(process.env.REFRESH_TOKEN_DAYS || 7);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + days * 86400000),
      },
    });

    return { accessToken, refreshToken, tokenType: 'Bearer' };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();

    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email is already registered.');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    let user;

try {
  user = await this.prisma.user.create({
    data: {
      email,
      passwordHash,
      role: 'STUDENT',
      profile: {
        create: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          institutionalId: dto.institutionalId,
          department: dto.department,
          programOrTitle: dto.programOrTitle,
          contactNumber: dto.contactNumber,
        },
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      profile: true,
    },
  });
} catch (error) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException(
      'Email or institutional ID already exists.',
    );
  }

  throw error;
}

    return { message: 'Student account created.', user };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
      include: { profile: true },
    });

    if (
      !user ||
      !user.isActive ||
      !(await argon2.verify(user.passwordHash, dto.password))
    ) {
      throw new UnauthorizedException(
        'Invalid email or password, or account is inactive.',
      );
    }

    const tokens = await this.issueTokens(user);
    const { passwordHash, ...safeUser } = user;

    return { user: safeUser, ...tokens };
  }

  async refresh(token: string) {
    if (!token) {
      throw new BadRequestException('refreshToken is required.');
    }

    const tokenHash = this.hashToken(token);

    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.revokedAt ||
      record.expiresAt <= new Date() ||
      !record.user.isActive
    ) {
      throw new UnauthorizedException(
        'Refresh token is invalid, expired, or revoked.',
      );
    }

    const replacement = await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date() },
      });

      const accessToken = await this.jwt.signAsync(
        {
          sub: record.user.id,
          email: record.user.email,
          role: record.user.role,
        },
        {
          secret: process.env.JWT_ACCESS_SECRET,
          expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as JwtSignOptions['expiresIn'],
        },
      );

      const refreshToken = randomBytes(48).toString('hex');

      await tx.refreshToken.create({
        data: {
          userId: record.user.id,
          tokenHash: this.hashToken(refreshToken),
          expiresAt: new Date(
            Date.now() +
              Number(process.env.REFRESH_TOKEN_DAYS || 7) * 86400000,
          ),
        },
      });

      return { accessToken, refreshToken, tokenType: 'Bearer' };
    });

    return replacement;
  }

  async logout(token: string) {
    if (!token) {
      throw new BadRequestException('refreshToken is required.');
    }

    const tokenHash = this.hashToken(token);

    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (record && !record.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date() },
      });
    }

    return { message: 'Session revoked.' };
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });

    if (!user) {
      throw new UnauthorizedException();
    }

    const { passwordHash, ...safe } = user;
    return safe;
  }
}
