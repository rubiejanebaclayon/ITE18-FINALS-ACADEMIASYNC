import { Module } from '@nestjs/common';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
@Module({controllers:[MessagesController],providers:[MessagesService,JwtAuthGuard,RolesGuard]})
export class MessagesModule {}
