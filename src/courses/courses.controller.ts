import { Body, Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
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
@UseGuards(JwtAuthGuard,RolesGuard)
@Controller('courses')
export class CoursesController {
 constructor(private service:CoursesService){}
 @Get() list(@CurrentUser() actor:any){return this.service.list(actor);}
 @Post()
@Roles('ADMIN', 'INSTRUCTOR')
create(
  @Body() dto: CreateCourseDto,
  @CurrentUser() actor: any,
) {
  return this.service.create(dto, actor);
}
 @Get(':courseId/modules') modules(@Param('courseId',ParseIntPipe) id:number,@CurrentUser() actor:any){return this.service.modules(id,actor);}
 
 @Post(':courseId/modules')
@Roles('ADMIN', 'INSTRUCTOR')
createModule(
  @Param('courseId', ParseIntPipe) id: number,
  @Body() dto: CreateCourseModuleDto,
  @CurrentUser() actor: any,
) {
  return this.service.createModule(id, dto, actor);
}

 @Get(':courseId/announcements') announcements(@Param('courseId',ParseIntPipe) id:number,@CurrentUser() actor:any){return this.service.announcements(id,actor);}
 
 @Post(':courseId/announcements')
@Roles('ADMIN', 'INSTRUCTOR')
createAnnouncement(
  @Param('courseId', ParseIntPipe) id: number,
  @Body() dto: CreateCourseAnnouncementDto,
  @CurrentUser() actor: any,
) {
  return this.service.createAnnouncement(id, dto, actor);
}

 @Get(':courseId/outcomes') outcomes(@Param('courseId',ParseIntPipe) id:number,@CurrentUser() actor:any){return this.service.outcomes(id,actor);}
 @Post(':courseId/outcomes')
@Roles('ADMIN', 'INSTRUCTOR')
createOutcome(
  @Param('courseId', ParseIntPipe) id: number,
  @Body() dto: CreateCourseOutcomeDto,
  @CurrentUser() actor: any,
) {
  return this.service.createOutcome(id, dto, actor);
}
}
