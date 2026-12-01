
import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
} from '@nestjs/swagger';

import { MessagesService } from './messages.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Messages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(private readonly service: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'Get sent and received messages' })
  list(@CurrentUser() actor: any) {
    return this.service.list(actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific message' })
  getOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.getOne(id, actor);
  }

  @Post()
  @ApiOperation({ summary: 'Send a message' })
  send(
    @Body() dto: CreateMessageDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.send(dto, actor);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a received message as read' })
  markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.markAsRead(id, actor);
  }
}
