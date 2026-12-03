
import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private service: AuthService) {}

  @Post('register')
  @ApiOperation({
    summary: 'Register a new user',
    description: 'Creates a user account using the supplied registration details.',
  })
  register(@Body() dto: RegisterDto) {
    return this.service.register(dto);
  }

  @Post('login')
  @ApiOperation({
    summary: 'Authenticate a user',
    description: 'Validates user credentials and returns authentication tokens.',
  })
  login(@Body() dto: LoginDto) {
    return this.service.login(dto);
  }

  @Post('refresh')
  @ApiOperation({
    summary: 'Refresh authentication tokens',
    description: 'Uses a refresh token to obtain a new authentication token pair.',
  })
  refresh(@Body('refreshToken') token: string) {
    return this.service.refresh(token);
  }

  @Post('logout')
  @ApiOperation({
    summary: 'Log out a user',
    description: 'Revokes the supplied refresh token to end the session.',
  })
  logout(@Body('refreshToken') token: string) {
    return this.service.logout(token);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiOperation({
    summary: 'Get the authenticated user',
    description: 'Returns the account information associated with the current access token.',
  })
  me(@CurrentUser() user: any) {
    return this.service.me(user.sub);
  }
}
