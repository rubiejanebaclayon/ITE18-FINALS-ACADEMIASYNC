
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
  ApiOperation,
  ApiResponse,
  ApiTags,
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
  @ApiOperation({
    summary: 'Get sent and received messages',
    description:
      'Retrieves messages associated with the authenticated user, including messages they sent and received.',
  })
  @ApiResponse({ status: 200, description: 'Messages retrieved successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized. A valid access token is required.' })
  list(@CurrentUser() actor: any) {
    return this.service.list(actor);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a specific message',
    description:
      'Retrieves an individual message accessible to the authenticated user.',
  })
  @ApiResponse({ status: 200, description: 'Message retrieved successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized. A valid access token is required.' })
  @ApiResponse({ status: 404, description: 'Message not found or not accessible to the user.' })
  getOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.getOne(id, actor);
  }

  @Post()
  @ApiOperation({
    summary: 'Send a message',
    description:
      'Allows an authenticated user to send a message to another authorized user.',
  })
  @ApiResponse({ status: 201, description: 'Message sent successfully.' })
  @ApiResponse({ status: 400, description: 'Invalid message data.' })
  @ApiResponse({ status: 401, description: 'Unauthorized. A valid access token is required.' })
  @ApiResponse({ status: 404, description: 'Recipient or related resource not found.' })
  send(
    @Body() dto: CreateMessageDto,
    @CurrentUser() actor: any,
  ) {
    return this.service.send(dto, actor);
  }

  @Patch(':id/read')
  @ApiOperation({
    summary: 'Mark a received message as read',
    description:
      'Allows the authenticated recipient to mark a received message as read.',
  })
  @ApiResponse({ status: 200, description: 'Message marked as read successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized. A valid access token is required.' })
  @ApiResponse({ status: 404, description: 'Message not found or the user is not its recipient.' })
  markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: any,
  ) {
    return this.service.markAsRead(id, actor);
  }
}
