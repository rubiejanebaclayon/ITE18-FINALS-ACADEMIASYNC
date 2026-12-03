
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization as string | undefined;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Bearer access token is required.',
      );
    }

    // Step 1: Verify the JWT only.
    let payload: {
      sub: number | string;
      email?: string;
      role?: string;
    };

    try {
      payload = this.jwt.verify(header.slice(7), {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired access token.',
      );
    }

    // Step 2: Validate the token subject.
    const userId = Number(payload?.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('Invalid access token.');
    }

    // Step 3: Look up the current account.
    // Database errors are deliberately not caught here.
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        'Account is inactive or unavailable.',
      );
    }

    // Step 4: Attach current database user information.
    request.user = {
      ...payload,
      id: user.id,
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return true;
  }
}
