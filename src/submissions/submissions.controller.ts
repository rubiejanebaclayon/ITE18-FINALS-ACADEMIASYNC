import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SubmissionsService } from './submissions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateSubmissionDto } from './dto/create-submission.dto';
import { GradeSubmissionDto } from './dto/grade-submission.dto';

@ApiTags('Submissions and CO Attainment') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard)
@Controller()
export class SubmissionsController {
 constructor(private service:SubmissionsService){}
 @Post('assignments/:id/submissions')
@Roles('STUDENT')
submit(
  @Param('id', ParseIntPipe) id: number,
  @Body() dto: CreateSubmissionDto,
  @CurrentUser() actor: any,
) {
  return this.service.submit(id, dto, actor, false);
}
 @Patch('assignments/:id/submissions')
@Roles('STUDENT')
resubmit(
  @Param('id', ParseIntPipe) id: number,
  @Body() dto: CreateSubmissionDto,
  @CurrentUser() actor: any,
) {
  return this.service.submit(id, dto, actor, true);
}
 @Get('submissions/:id/histories') histories(@Param('id',ParseIntPipe) id:number,@CurrentUser() actor:any){return this.service.histories(id,actor);}
 @Patch('submissions/:id/grade')
@Roles('ADMIN', 'INSTRUCTOR')
grade(
  @Param('id', ParseIntPipe) id: number,
  @Body() dto: GradeSubmissionDto,
  @CurrentUser() actor: any,
) {
  return this.service.grade(id, dto, actor);
}
 @Get('courses/:courseId/students/:id/co-attainment') attainment(@Param('courseId',ParseIntPipe) courseId:number,@Param('id',ParseIntPipe) studentId:number,@CurrentUser() actor:any){return this.service.attainment(courseId,studentId,actor);}
}
