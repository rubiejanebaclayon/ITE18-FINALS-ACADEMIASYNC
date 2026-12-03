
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

import { EnrollmentsService } from './enrollments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestEnrollmentDto } from './dto/request-enrollment.dto';
import { DecideEnrollmentDto } from './dto/decide-enrollment.dto';
import { SetFinalGradeDto } from './dto/set-final-grade.dto';

@ApiTags('Enrollments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private service: EnrollmentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List accessible enrollments',
    description:
      'Retrieves enrollment records accessible to the authenticated user according to their role and permissions.',
  })
  @ApiResponse({
    status: 200,
    description: 'Enrollment records retrieved successfully.',
  })
  list(@CurrentUser() actor: any) {
    return this.service.list(actor);
  }

  @Post()
  @Roles('STUDENT')
  @ApiOperation({
    summary: 'Request course enrollment',
    description:
      'Allows an authenticated student to submit a request to enroll in a course.',
  })
  @ApiResponse({
    status: 201,
    description: 'Enrollment request submitted successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid enrollment request.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. Only students can request enrollment.',
  })
  request(
    @Body() dto: RequestEnrollmentDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.request(dto, actor);
  }

  @Patch(':id/approve')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Approve or reject an enrollment',
    description:
      'Allows administrators and authorized instructors to decide an enrollment request using the supplied decision.',
  })
  @ApiResponse({
    status: 200,
    description: 'Enrollment decision processed successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid enrollment decision.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. The user cannot manage this enrollment.',
  })
  @ApiResponse({
    status: 404,
    description: 'Enrollment not found.',
  })
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DecideEnrollmentDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.decide(id, dto, actor);
  }

  @Patch(':id/final-grade')
  @Roles('ADMIN', 'INSTRUCTOR')
  @ApiOperation({
    summary: 'Set an enrollment final grade',
    description:
      'Allows administrators and authorized instructors to assign or update an enrollment final grade. Supports numerical grades from 1.00 to 5.00 and INC status, together with grade remarks and grading information.',
  })
  @ApiResponse({
    status: 200,
    description: 'Final grade recorded successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid final grade or enrollment status.',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden. The user cannot grade this enrollment.',
  })
  @ApiResponse({
    status: 404,
    description: 'Enrollment not found.',
  })
  setFinalGrade(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetFinalGradeDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.setFinalGrade(id, dto, actor);
  }
}
