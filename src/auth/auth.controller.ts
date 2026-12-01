import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private service: AuthService) {}
  @Post('register') register(@Body() dto: RegisterDto) { return this.service.register(dto); }
  @Post('login') login(@Body() dto: LoginDto) { return this.service.login(dto); }
  @Post('refresh') refresh(@Body('refreshToken') token: string) { return this.service.refresh(token); }
  @Post('logout') logout(@Body('refreshToken') token: string) { return this.service.logout(token); }
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me') me(@CurrentUser() user: any) { return this.service.me(user.sub); }
}
