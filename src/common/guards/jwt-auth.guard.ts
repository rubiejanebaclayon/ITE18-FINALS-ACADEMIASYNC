import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwt: JwtService) {}
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization as string | undefined;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Bearer access token is required.');
    try {
      request.user = this.jwt.verify(header.slice(7), { secret: process.env.JWT_ACCESS_SECRET });
      return true;
    } catch { throw new UnauthorizedException('Invalid or expired access token.'); }
  }
}
