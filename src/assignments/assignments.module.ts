import { Module } from '@nestjs/common';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
@Module({controllers:[AssignmentsController],providers:[AssignmentsService,JwtAuthGuard,RolesGuard]})
export class AssignmentsModule {}
