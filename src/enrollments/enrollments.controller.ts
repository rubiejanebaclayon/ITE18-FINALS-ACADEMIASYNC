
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

import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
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
  list(@CurrentUser() actor: any) {
    return this.service.list(actor);
  }

  @Post()
  @Roles('STUDENT')
  request(
    @Body() dto: RequestEnrollmentDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.request(dto, actor);
  }

  @Patch(':id/approve')
  @Roles('ADMIN', 'INSTRUCTOR')
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DecideEnrollmentDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.decide(id, dto, actor);
  }

  @Patch(':id/final-grade')
  @Roles('ADMIN', 'INSTRUCTOR')
  setFinalGrade(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetFinalGradeDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.setFinalGrade(id, dto, actor);
  }
}
