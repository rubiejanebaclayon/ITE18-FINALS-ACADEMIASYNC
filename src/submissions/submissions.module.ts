import { Module } from '@nestjs/common';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
@Module({controllers:[SubmissionsController],providers:[SubmissionsService,JwtAuthGuard,RolesGuard]})
export class SubmissionsModule {}
