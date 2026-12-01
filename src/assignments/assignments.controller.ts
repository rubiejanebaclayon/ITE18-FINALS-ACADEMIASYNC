import { Body, Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AssignmentsService } from './assignments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateAssignmentDto } from './dto/create-assignment.dto';

@ApiTags('Assignments and Rubrics') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard)
@Controller('courses/:courseId/assignments')
export class AssignmentsController {
 constructor(private service:AssignmentsService){}
 @Get()
@Roles('ADMIN', 'INSTRUCTOR', 'STUDENT')
list(
  @Param('courseId', ParseIntPipe) id: number,
  @CurrentUser() actor: any,
) {
  return this.service.list(id, actor);
}
 @Post()
@Roles('ADMIN', 'INSTRUCTOR')
create(
  @Param('courseId', ParseIntPipe) id: number,
  @Body() dto: CreateAssignmentDto,
  @CurrentUser() actor: any,
) {
  return this.service.create(id, dto, actor);
}
}
