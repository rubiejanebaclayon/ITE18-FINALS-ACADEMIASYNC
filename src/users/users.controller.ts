
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateUserDto } from './dto/create-user.dto';

@ApiTags('Users and Profiles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private service: UsersService) {}

  @Get()
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'List users',
    description: 'Allows administrators to retrieve users, optionally filtered by role.',
  })
  list(@Query('role') role?: string) {
    return this.service.list(role);
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Create a user',
    description: 'Allows administrators to create a user account.',
  })
  create(@Body() dto: CreateUserDto) {
    return this.service.create(dto);
  }
}

@ApiTags('Users and Profiles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('profiles')
export class ProfilesController {
  constructor(private service: UsersService) {}

  @Get(':userId')
  @ApiOperation({
    summary: 'Get a user profile',
    description: 'Retrieves a profile by user ID. Students can only access their own profiles.',
  })
  get(
    @Param('userId', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    // Students can only access their own profiles.
    if (actor.role === 'STUDENT' && actor.sub !== id) {
      throw new ForbiddenException(
        'You can only access your own profile.',
      );
    }

    return this.service.getProfile(id);
  }

  @Patch(':userId')
  @ApiOperation({
    summary: 'Update a user profile',
    description: 'Updates a profile. Non-administrator users can only update their own profiles.',
  })
  update(
    @Param('userId', ParseIntPipe) id: number,
    @Body() dto: any,
    @CurrentUser() actor: any,
  ) {
    // Non-admin users can only update their own profiles.
    if (actor.role !== 'ADMIN' && actor.sub !== id) {
      throw new ForbiddenException(
        'You can only update your own profile.',
      );
    }

    return this.service.updateProfile(id, dto);
  }
}
