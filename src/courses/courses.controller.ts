
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CoursesService } from './courses.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

import { CreateCourseDto } from './dto/create-course.dto';
import { CreateCourseModuleDto } from './dto/create-course-module.dto';
import { CreateCourseAnnouncementDto } from './dto/create-course-announcement.dto';
import { CreateCourseOutcomeDto } from './dto/create-course-outcome.dto';

@ApiTags('Courses, Modules, Announcements and Outcomes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('courses')
export class CoursesController {
  constructor(private service: CoursesService) {}

  @Get()
  @ApiOperation({
    summary: 'List accessible courses',
    description:
      'Retrieves courses accessible to the authenticated user according to their role and course permissions.',
  })
  list(@CurrentUser() actor: any) {
    return this.service.list(actor);
  }

  @Post()
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Create a course',
    description:
      'Allows administrators and instructors to create a course.',
  })
  create(
    @Body() dto: CreateCourseDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.create(dto, actor);
  }

  @Get(':courseId/modules')
  @ApiOperation({
    summary: 'Get course modules',
    description:
      'Retrieves the modules associated with a course accessible to the authenticated user.',
  })
  modules(
    @Param('courseId', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.modules(id, actor);
  }

  @Post(':courseId/modules')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Create a course module',
    description:
      'Allows administrators and authorized course instructors to add a module to a course.',
  })
  createModule(
    @Param('courseId', ParseIntPipe) id: number,
    @Body() dto: CreateCourseModuleDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.createModule(id, dto, actor);
  }

  @Get(':courseId/announcements')
  @ApiOperation({
    summary: 'Get course announcements',
    description:
      'Returns published announcements to students. Assigned instructors can view published and unpublished announcements for their courses. Administrators can view all announcements.',
  })
  @ApiResponse({
    status: 200,
    description: 'Announcements retrieved successfully.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. A valid access token is required.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. The user cannot access this course.',
  })
  announcements(
    @Param('courseId', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.announcements(id, actor);
  }

  @Post(':courseId/announcements')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Create a course announcement',
    description:
      'Allows administrators and instructors managing the course to create an announcement. Announcements are published by default unless isPublished is set to false.',
  })
  @ApiResponse({
    status: 201,
    description: 'Announcement created successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid announcement data.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. A valid access token is required.',
  })
  @ApiResponse({
    status: 403,
    description:
      'Forbidden. Only an administrator or authorized course instructor can create announcements.',
  })
  createAnnouncement(
    @Param('courseId', ParseIntPipe) id: number,
    @Body() dto: CreateCourseAnnouncementDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.createAnnouncement(id, dto, actor);
  }

  @Get(':courseId/outcomes')
  @ApiOperation({
    summary: 'Get course outcomes',
    description:
      'Retrieves the course outcomes and their associated information for an accessible course.',
  })
  outcomes(
    @Param('courseId', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.outcomes(id, actor);
  }

  @Post(':courseId/outcomes')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Create a course outcome',
    description:
      'Allows administrators and authorized course instructors to add a course outcome.',
  })
  createOutcome(
    @Param('courseId', ParseIntPipe) id: number,
    @Body() dto: CreateCourseOutcomeDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.createOutcome(id, dto, actor);
  }
}
