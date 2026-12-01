import { Module } from '@nestjs/common';
import { EnrollmentsController } from './enrollments.controller';
import { EnrollmentsService } from './enrollments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
@Module({controllers:[EnrollmentsController],providers:[EnrollmentsService,JwtAuthGuard,RolesGuard]})
export class EnrollmentsModule {}
