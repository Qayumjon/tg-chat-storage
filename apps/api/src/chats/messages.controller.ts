import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { ChatsService } from './chats.service';

@Controller('chats/:chatId/messages')
@UseGuards(AuthGuard)
export class MessagesController {
  constructor(private readonly chatsService: ChatsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('chatId', ParseUUIDPipe) chatId: string,
    @Query('limit') limit?: string,
    @Query('beforeSentAt') beforeSentAt?: string,
    @Query('beforeMsgId') beforeMsgId?: string,
    @Query('afterSentAt') afterSentAt?: string,
    @Query('afterMsgId') afterMsgId?: string,
    @Query('aroundMsgId') aroundMsgId?: string,
    @Query('aroundDate') aroundDate?: string,
  ) {
    return this.chatsService.getMessages(user.id, chatId, {
      limit: limit ? Number(limit) : undefined,
      beforeSentAt,
      beforeMsgId,
      afterSentAt,
      afterMsgId,
      aroundMsgId,
      aroundDate,
    });
  }
}
