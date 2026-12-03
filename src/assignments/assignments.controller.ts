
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

import { AssignmentsService } from './assignments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateAssignmentDto } from './dto/create-assignment.dto';

@ApiTags('Assignments and Rubrics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('courses/:courseId/assignments')
export class AssignmentsController {
  constructor(private service: AssignmentsService) {}

  @Get()
  @Roles('ADMIN', 'INSTRUCTOR', 'STUDENT')
  @ApiOperation({
    summary: 'List course assignments',
    description:
      'Retrieves assignments associated with a course that the authenticated user is authorized to access.',
  })
  @ApiResponse({
    status: 200,
    description: 'Assignments retrieved successfully.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. A valid access token is required.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. The user cannot access these assignments.',
  })
  list(
    @Param('courseId', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.list(id, actor);
  }

  @Post()
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Create a course assignment',
    description:
      'Allows administrators and authorized course instructors to create an assignment for a course.',
  })
  @ApiResponse({
    status: 201,
    description: 'Assignment created successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid assignment data.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. A valid access token is required.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. The user cannot create assignments for this course.',
  })
  create(
    @Param('courseId', ParseIntPipe) id: number,
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.create(id, dto, actor);
  }
}
