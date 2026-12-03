
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { SubmissionsService } from './submissions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateSubmissionDto } from './dto/create-submission.dto';
import { GradeSubmissionDto } from './dto/grade-submission.dto';

@ApiTags('Submissions and CO Attainment')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class SubmissionsController {
  constructor(private service: SubmissionsService) {}

  @Post('assignments/:id/submissions')
  @Roles('STUDENT')
  @ApiOperation({
    summary: 'Submit an assignment',
    description:
      'Allows an authenticated student to submit work for an assignment in which they are authorized to participate.',
  })
  @ApiResponse({ status: 201, description: 'Assignment submitted successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid submission data or submission not allowed.' })
  @ApiResponse({ status: 403, description: 'Forbidden. Only students can submit assignments.' })
  @ApiResponse({ status: 404, description: 'Assignment not found.' })
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSubmissionDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.submit(id, dto, actor, false);
  }

  @Patch('assignments/:id/submissions')
  @Roles('STUDENT')
  @ApiOperation({
    summary: 'Resubmit an assignment',
    description:
      'Allows an authenticated student to submit a revised version of an assignment, subject to the assignment and submission rules.',
  })
  @ApiResponse({ status: 200, description: 'Assignment resubmitted successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid resubmission data or resubmission not allowed.' })
  @ApiResponse({ status: 403, description: 'Forbidden. Only students can resubmit assignments.' })
  @ApiResponse({ status: 404, description: 'Assignment or submission not found.' })
  resubmit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSubmissionDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.submit(id, dto, actor, true);
  }

  @Get('submissions/:id/histories')
  @ApiOperation({
    summary: 'Get submission history',
    description:
      'Retrieves the recorded history events for a submission, subject to the authenticated user’s access permissions.',
  })
  @ApiResponse({ status: 200, description: 'Submission history retrieved successfully.' })
  @ApiResponse({ status: 403, description: 'Forbidden. The user cannot access this submission history.' })
  @ApiResponse({ status: 404, description: 'Submission not found.' })
  histories(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.histories(id, actor);
  }

  @Patch('submissions/:id/grade')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Grade an assignment submission',
    description:
      'Allows administrators and authorized instructors to grade a student submission and record the grading information.',
  })
  @ApiResponse({ status: 200, description: 'Submission graded successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid grading data or grading not allowed.' })
  @ApiResponse({ status: 403, description: 'Forbidden. The user cannot grade this submission.' })
  @ApiResponse({ status: 404, description: 'Submission not found.' })
  grade(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.grade(id, dto, actor);
  }

  @Get('courses/:courseId/students/:id/co-attainment')
  @ApiOperation({
    summary: 'Get student course outcome attainment',
    description:
      'Retrieves the course outcome attainment information for a specified student in a course, subject to the authenticated user’s access permissions.',
  })
  @ApiResponse({ status: 200, description: 'Course outcome attainment retrieved successfully.' })
  @ApiResponse({ status: 403, description: 'Forbidden. The user cannot access this attainment information.' })
  @ApiResponse({ status: 404, description: 'Course or student not found.' })
  attainment(
    @Param('courseId', ParseIntPipe) courseId: number,
    @Param('id', ParseIntPipe) studentId: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.attainment(courseId, studentId, actor);
  }
}
